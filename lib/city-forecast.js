/**
 * City (ground) forecasts for flight plans more than 24 hours ahead.
 *
 * TAF/SIGMET usually do not look far enough ahead, so this module provides a clearly labelled
 * ground-reference outlook with only the user-requested key elements:
 * temperature, wind, visibility (when available), and precipitation.
 * Source: Open-Meteo forecast API; airport coordinates: aviationweather.gov stationinfo.
 */
import { WEATHER_BASE_URL } from './constants.js'
import { fetchText } from './http.js'
import { parseInstant, toIso } from './time.js'

export const CITY_FORECAST_PROVIDER = 'open-meteo.com'
export const CITY_FORECAST_SOURCE_LABEL = 'Open-Meteo 城市预报'
export const CITY_FORECAST_THRESHOLD_HOURS = 24
export const CITY_FORECAST_STATUS = { ok: 'ok', partial: 'partial', error: 'error', skipped: 'skipped' }
/** En-route alternate weather label thresholds: VMC visibility (m) and wind limit (m/s). */
export const ALTERNATE_VMC_VISIBILITY_M = 5000
export const ALTERNATE_WIND_LIMIT_MS = 7

const FORECAST_API = 'https://api.open-meteo.com/v1/forecast'
const FORECAST_TIMEOUT_MS = 20_000
const COORDINATE_TIMEOUT_MS = 20_000
const COORDINATE_CHUNK = 50
const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const MAX_FORECAST_DAYS = 16
const HOURLY_VARIABLES = [
  'temperature_2m',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'visibility',
  'precipitation',
  'precipitation_probability',
  'weather_code',
]
const COMPASS_KEYS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
const coordinateCache = new Map()

function round1(value) {
  return Math.round(value * 10) / 10
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}

function finiteNumber(value) {
  if (value == null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function normalizeIcao(value) {
  return String(value ?? '').trim().toUpperCase()
}

/** WMO weather codes that describe a precipitation type. */
export function precipitationTypeForCode(rawCode) {
  const code = finiteNumber(rawCode)
  if (code == null) return null
  if (code === 56 || code === 57) return 'freezing-drizzle'
  if (code === 66 || code === 67) return 'freezing-rain'
  if ((code >= 51 && code <= 55)) return 'drizzle'
  if ((code >= 61 && code <= 65)) return 'rain'
  if ((code >= 71 && code <= 77)) return 'snow'
  if (code >= 80 && code <= 82) return 'rain-showers'
  if (code === 85 || code === 86) return 'snow-showers'
  if (code >= 95) return 'thunderstorm'
  return null
}

function compassFromDegrees(degrees) {
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8
  return COMPASS_KEYS[index]
}

/**
 * Reduce hourly data to the planned flight window (rounded outward to UTC hours).
 * Returns only the four key elements; no humidity, pressure, cloud curve or other fields.
 */
export function summarizeCityForecast(payload, { windowStartMs, windowEndMs }) {
  const hourly = payload?.hourly
  if (!hourly || !Array.isArray(hourly.time)) throw new Error('城市预报响应缺少 hourly.time')
  const required = ['temperature_2m', 'wind_speed_10m', 'wind_direction_10m', 'precipitation', 'precipitation_probability']
  for (const key of required) {
    if (!Array.isArray(hourly[key])) throw new Error(`城市预报响应缺少 hourly.${key}`)
  }

  const points = []
  for (let index = 0; index < hourly.time.length; index += 1) {
    const instant = parseInstant(hourly.time[index])
    if (!instant) continue
    points.push({
      ms: instant.getTime(),
      temperature: finiteNumber(hourly.temperature_2m?.[index]),
      windSpeed: finiteNumber(hourly.wind_speed_10m?.[index]),
      windDirection: finiteNumber(hourly.wind_direction_10m?.[index]),
      windGust: finiteNumber(hourly.wind_gusts_10m?.[index]),
      visibility: finiteNumber(hourly.visibility?.[index]),
      precipitation: finiteNumber(hourly.precipitation?.[index]),
      precipitationProbability: finiteNumber(hourly.precipitation_probability?.[index]),
      weatherCode: finiteNumber(hourly.weather_code?.[index]),
    })
  }
  if (points.length === 0) {
    return {
      status: 'not-covered',
      error: '城市预报未返回有效时间序列',
      sampleCount: 0,
      coverageFrom: null,
      coverageTo: null,
      temperature: null,
      wind: null,
      visibilityKm: null,
      precipitation: null,
    }
  }
  points.sort((a, b) => a.ms - b.ms)
  // Use only hourly samples inside ETD–ETA (UTC). For a sub-hour window with no interior
  // hourly sample, fall back to the nearest sample to its midpoint.
  const startHour = Math.ceil(windowStartMs / HOUR_MS) * HOUR_MS
  const endHour = Math.floor(windowEndMs / HOUR_MS) * HOUR_MS
  let selected
  if (startHour <= endHour) {
    selected = points.filter(point => point.ms >= startHour && point.ms <= endHour)
  } else {
    const midpoint = (windowStartMs + windowEndMs) / 2
    let nearest = points[0]
    for (const point of points) {
      if (Math.abs(point.ms - midpoint) < Math.abs(nearest.ms - midpoint)) nearest = point
    }
    selected = [nearest]
  }
  if (selected.length === 0) {
    return {
      status: 'not-covered',
      error: '当前公开城市预报未覆盖该航班计划时段',
      sampleCount: 0,
      coverageFrom: null,
      coverageTo: null,
      temperature: null,
      wind: null,
      visibilityKm: null,
      precipitation: null,
    }
  }

  const apiFrom = points[0].ms
  const apiTo = points[points.length - 1].ms
  const fullyCovered = startHour <= endHour
    ? apiFrom <= startHour && apiTo >= endHour
    : apiFrom <= windowStartMs && apiTo >= windowEndMs

  const temperatures = selected.map(point => point.temperature).filter(value => value != null)
  const temperature = temperatures.length > 0
    ? { minC: round1(Math.min(...temperatures)), maxC: round1(Math.max(...temperatures)) }
    : null

  const windPoints = selected.filter(point => point.windSpeed != null)
  let wind = null
  if (windPoints.length > 0) {
    const speeds = windPoints.map(point => point.windSpeed)
    const gusts = windPoints.map(point => point.windGust).filter(value => value != null)
    let x = 0
    let y = 0
    let weightTotal = 0
    for (const point of windPoints) {
      if (point.windDirection == null) continue
      const weight = Math.max(0, point.windSpeed)
      const radians = point.windDirection * Math.PI / 180
      x += Math.sin(radians) * weight
      y += Math.cos(radians) * weight
      weightTotal += weight
    }
    let directionDeg = null
    let directionKey = null
    if (weightTotal > 0 && Math.hypot(x, y) / weightTotal >= 0.2) {
      directionDeg = Math.round(((Math.atan2(x, y) * 180 / Math.PI) + 360) % 360)
      directionKey = compassFromDegrees(directionDeg)
    } else if (weightTotal > 0) {
      directionKey = 'variable'
    }
    wind = {
      minMs: round1(Math.min(...speeds)),
      maxMs: round1(Math.max(...speeds)),
      maxGustMs: gusts.length > 0 ? round1(Math.max(...gusts)) : null,
      directionDeg,
      directionKey,
    }
  }

  const visibilityValues = selected.map(point => point.visibility).filter(value => value != null)
  const visibilityKm = visibilityValues.length > 0
    ? {
        minKm: round1(Math.max(0, Math.min(...visibilityValues)) / 1000),
        maxKm: round1(Math.max(0, Math.max(...visibilityValues)) / 1000),
      }
    : null

  const precipitationValues = selected.map(point => point.precipitation).filter(value => value != null)
  const probabilityValues = selected.map(point => point.precipitationProbability).filter(value => value != null)
  const types = []
  for (const point of selected) {
    const type = precipitationTypeForCode(point.weatherCode)
    if (type && !types.includes(type)) types.push(type)
  }
  const totalMm = precipitationValues.length > 0 ? round1(precipitationValues.reduce((sum, value) => sum + value, 0)) : null
  let precipitation = null
  if (totalMm != null || probabilityValues.length > 0 || types.length > 0) {
    if (totalMm != null && totalMm > 0 && types.length === 0) types.push('precipitation')
    precipitation = {
      totalMm: totalMm ?? 0,
      maxProbabilityPercent: probabilityValues.length > 0 ? Math.round(Math.max(...probabilityValues)) : null,
      maxHourlyMm: precipitationValues.length > 0 ? round1(Math.max(...precipitationValues)) : null,
      types,
    }
  }

  const partial = !fullyCovered
  const windSpeeds = selected.map(point => point.windSpeed).filter(value => value != null)
  const visibilities = selected.map(point => point.visibility).filter(value => value != null)
  const maxWind = windSpeeds.length > 0 ? Math.max(...windSpeeds) : null
  const imcHours = visibilities.filter(value => value < ALTERNATE_VMC_VISIBILITY_M).length
  let weatherStatus = null
  if (maxWind != null) {
    if (maxWind > ALTERNATE_WIND_LIMIT_MS) {
      weatherStatus = { status: 'red', maxWindMs: round1(maxWind), imcHours, visHours: visibilities.length }
    } else if (visibilities.length > 0 && imcHours === visibilities.length) {
      weatherStatus = { status: 'red', maxWindMs: round1(maxWind), imcHours, visHours: visibilities.length }
    } else if (imcHours === 0) {
      weatherStatus = { status: 'green', maxWindMs: round1(maxWind), imcHours, visHours: visibilities.length }
    } else {
      weatherStatus = { status: 'yellow', maxWindMs: round1(maxWind), imcHours, visHours: visibilities.length }
    }
  }
  return {
    status: partial ? 'partial' : 'ok',
    error: partial ? '公开城市预报仅覆盖该航班计划时段的一部分' : null,
    sampleCount: selected.length,
    coverageFrom: toIso(selected[0].ms),
    coverageTo: toIso(selected[selected.length - 1].ms),
    temperature,
    wind,
    visibilityKm,
    precipitation,
    weatherStatus,
  }
}

export async function fetchAirportCoordinates(airports, signal) {
  const requested = [...new Set(airports.map(airport => normalizeIcao(airport.icao)).filter(icao => icao && !coordinateCache.has(icao)))]
  for (let index = 0; index < requested.length; index += COORDINATE_CHUNK) {
    const chunk = requested.slice(index, index + COORDINATE_CHUNK)
    if (chunk.length === 0) break
    try {
      const url = `${WEATHER_BASE_URL}/stationinfo?ids=${chunk.join(',')}&format=json`
      const response = await fetchText(url, {
        signal,
        timeoutMs: COORDINATE_TIMEOUT_MS,
        maxBytes: 2_000_000,
        retries: 1,
        headers: { accept: 'application/json' },
      })
      let payload
      try {
        payload = JSON.parse(response.text)
      } catch {
        continue
      }
      if (!Array.isArray(payload)) continue
      for (const item of payload) {
        if (!item || typeof item !== 'object') continue
        const icao = normalizeIcao(item.icaoId || item.id)
        const lat = finiteNumber(item.lat)
        const lon = finiteNumber(item.lon)
        if (!/^[A-Z0-9]{4}$/u.test(icao) || lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue
        coordinateCache.set(icao, { lat, lon })
      }
    } catch {
      // Tolerate a chunk failure; other chunks and previously cached coordinates still apply.
    }
  }
  return new Map(airports.map(airport => {
    const icao = normalizeIcao(airport.icao)
    return [icao, coordinateCache.get(icao) || null]
  }))
}

function forecastDaysFor(now, eta) {
  const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const neededDays = Math.ceil((eta.getTime() - dayStart) / DAY_MS)
  return Math.max(3, Math.min(MAX_FORECAST_DAYS, neededDays + 1))
}

function buildForecastUrl(coordinate, forecastDays) {
  const params = new URLSearchParams({
    latitude: String(coordinate.lat),
    longitude: String(coordinate.lon),
    hourly: HOURLY_VARIABLES.join(','),
    timezone: 'UTC',
    wind_speed_unit: 'ms',
    forecast_days: String(forecastDays),
  })
  return `${FORECAST_API}?${params.toString()}`
}

/**
 * Fetch city forecasts only when ETD is more than 24 hours after `now`.
 * Never throws for provider failures; each airport records its own status.
 *
 * @param {{ airports: {icao:string, role?:string}[], etdUtc?: string|null, etaUtc?: string|null, now?: string|Date, signal?: AbortSignal }} options
 */
export async function fetchCityForecast(options) {
  const airports = Array.isArray(options?.airports) ? options.airports : []
  const now = parseInstant(options?.now) || new Date()
  const etd = parseInstant(options?.etdUtc)
  const eta = parseInstant(options?.etaUtc)
  const base = {
    triggered: false,
    provider: CITY_FORECAST_PROVIDER,
    sourceLabel: CITY_FORECAST_SOURCE_LABEL,
    thresholdHours: CITY_FORECAST_THRESHOLD_HOURS,
    windowStart: etd ? toIso(etd) : null,
    windowEnd: eta ? toIso(eta) : null,
    leadHours: null,
    status: 'skipped',
    fetchedAt: null,
    error: null,
    airports: [],
  }
  if (!etd || !eta) return { ...base, reason: 'no-flight-window' }
  const leadHours = (etd.getTime() - now.getTime()) / HOUR_MS
  if (!(leadHours > CITY_FORECAST_THRESHOLD_HOURS)) {
    return { ...base, reason: 'lead-not-over-24h', leadHours: round1(leadHours) }
  }
  const triggered = {
    ...base,
    triggered: true,
    reason: 'lead-over-24h',
    leadHours: round1(leadHours),
  }

  let coordinates
  try {
    coordinates = await fetchAirportCoordinates(airports, options.signal)
  } catch (error) {
    const message = `机场坐标获取失败：${errorText(error)}`
    return {
      ...triggered,
      status: 'error',
      fetchedAt: new Date().toISOString(),
      error: message.slice(0, 300),
      airports: airports.map(airport => ({
        icao: normalizeIcao(airport.icao),
        role: airport.role || '',
        status: 'error',
        error: message,
      })),
    }
  }

  const forecastDays = forecastDaysFor(now, eta)
  const startMs = etd.getTime()
  const endMs = eta.getTime()
  const results = await Promise.all(airports.map(async airport => {
    const icao = normalizeIcao(airport.icao)
    const role = airport.role || ''
    const coordinate = coordinates.get(icao)
    if (!coordinate) {
      return { icao, role, status: 'error', error: '未取得机场坐标，无法查询城市预报' }
    }
    const url = buildForecastUrl(coordinate, forecastDays)
    try {
      const response = await fetchText(url, {
        signal: options.signal,
        timeoutMs: FORECAST_TIMEOUT_MS,
        maxBytes: 2_000_000,
        retries: 1,
        headers: { accept: 'application/json' },
      })
      let payload
      try {
        payload = JSON.parse(response.text)
      } catch {
        throw new Error('城市预报响应不是有效 JSON')
      }
      const summary = summarizeCityForecast(payload, { windowStartMs: startMs, windowEndMs: endMs })
      return {
        icao,
        role,
        latitude: coordinate.lat,
        longitude: coordinate.lon,
        fetchedAt: response.fetchedAt,
        sourceUrl: response.url || url,
        ...summary,
      }
    } catch (error) {
      return {
        icao,
        role,
        latitude: coordinate.lat,
        longitude: coordinate.lon,
        status: 'error',
        fetchedAt: null,
        error: errorText(error).slice(0, 300),
      }
    }
  }))

  const good = results.filter(item => item.status === 'ok').length
  const usable = results.filter(item => item.status === 'ok' || item.status === 'partial').length
  const status = good === results.length && results.length > 0 ? 'ok' : usable > 0 ? 'partial' : 'error'
  const issues = results.filter(item => item.status !== 'ok')
  const issueText = issues.map(item => `${item.icao}: ${item.error || item.status}`).join('；')
  return {
    ...triggered,
    status,
    fetchedAt: new Date().toISOString(),
    available: usable,
    requested: results.length,
    error: issues.length > 0 ? `${issues.length} 个机场城市预报不完整或未取得（${issueText}）`.slice(0, 600) : null,
    airports: results,
  }
}
