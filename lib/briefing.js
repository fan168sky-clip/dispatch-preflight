/** Orchestrates the data providers and returns one normalized preflight result. */
import {
  PLUGIN_NAME,
  VERSION,
  WEATHER_PROVIDER,
} from './constants.js'
import { ALTERNATE_VMC_VISIBILITY_M, ALTERNATE_WIND_LIMIT_MS, CITY_FORECAST_PROVIDER, fetchCityForecast } from './city-forecast.js'
import { selectEnrouteAlternates } from './alternates.js'
import { fetchNotams } from './notam.js'
import { PreflightError, normalizeInput } from './input.js'
import { buildCompactMarkdown, buildMarkdown, buildSummary } from './markdown.js'
import { ROUTE_SOURCE_LABEL, formatRoutePlanText, resolveRoutePlan } from './routes.js'
import { parseInstant } from './time.js'
import { fetchSigmets, fetchWeatherReports } from './weather.js'
import { WINDY_PROVIDER, fetchWindyMaps } from './windy.js'

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}

function notamStatusSource(notam) {
  const total = notam.locationStatuses.length
  const ok = notam.locationStatuses.filter(status => status.ok).length
  const status = total === 0 ? 'error' : ok === 0 ? 'error' : ok === total ? 'ok' : 'partial'
  return {
    id: 'notam',
    provider: 'notams.online',
    status,
    fetchedAt: notam.fetchedAt,
    error: notam.errors.length ? `${notam.errors.length} 个位置获取失败` : null,
    errors: notam.errors,
    counts: {
      locationsRequested: total,
      locationsOk: ok,
      items: notam.counts.total,
      red: notam.counts.red,
      yellow: notam.counts.yellow,
      green: notam.counts.green,
    },
  }
}

function weatherSourceSource(status) {
  return {
    id: status.id,
    provider: WEATHER_PROVIDER,
    status: status.status,
    fetchedAt: status.fetchedAt,
    error: status.error,
    counts: {
      requested: status.requested,
      received: status.received,
    },
  }
}

function metarWindMs(raw) {
  const match = /^(?:\d{3}|VRB)(\d{2,3})(?:G\d{2,3})?(KT|MPS|KMH)$/u.exec(String(raw ?? '').toUpperCase())
  if (!match) return null
  const speed = Number(match[1])
  const unit = match[2]
  if (unit === 'MPS') return speed
  if (unit === 'KT') return speed * 0.5144
  return speed / 3.6
}

function metarVisibilityM(raw) {
  const text = String(raw ?? '').toUpperCase().trim()
  if (!text || text === 'CAVOK') return text === 'CAVOK' ? 10000 : null
  if (/^\d{4}$/u.test(text)) return Number(text)
  const sm = /^P?(\d{1,2})SM$/u.exec(text)
  if (sm) return Number(sm[1]) * 1609.34
  const frac = /^M?(\d)\/(\d)SM$/u.exec(text)
  if (frac) return (Number(frac[1]) / Number(frac[2])) * 1609.34
  return null
}

function metarCeilingFt(clouds) {
  let ceiling = null
  for (const cloud of Array.isArray(clouds) ? clouds : []) {
    const match = /^(BKN|OVC|VV)(\d{3})$/u.exec(String(cloud).toUpperCase())
    if (!match) continue
    const base = Number(match[2]) * 100
    if (ceiling === null || base < ceiling) ceiling = base
  }
  return ceiling
}

function metarWeatherStatus(airport) {
  const decoded = airport?.metar?.decoded
  if (!decoded) return null
  const windMs = metarWindMs(decoded.wind)
  const visM = metarVisibilityM(decoded.visibility)
  const ceilingFt = metarCeilingFt(decoded.clouds)
  let imc = false
  if (visM != null && visM < ALTERNATE_VMC_VISIBILITY_M) imc = true
  if (ceilingFt != null && ceilingFt < 1500) imc = true
  const windBad = windMs != null && windMs > ALTERNATE_WIND_LIMIT_MS
  return {
    status: imc || windBad ? 'red' : 'green',
    maxWindMs: windMs != null ? Math.round(windMs * 10) / 10 : null,
    imcHours: imc ? 1 : 0,
    visHours: visM != null ? 1 : 0,
  }
}

function routeSourceInfo(routePlan) {
  if (!routePlan || routePlan.status === 'skipped') return null
  if (routePlan.status === 'online') {
    return {
      id: 'route',
      provider: ROUTE_SOURCE_LABEL,
      status: routePlan.memoryError ? 'partial' : 'ok',
      fetchedAt: routePlan.fetchedAt,
      error: routePlan.memoryError || null,
      counts: {
        routes: routePlan.routes?.length || 0,
        filedRecords: routePlan.online?.matchedRecords || 0,
        newRoutes: routePlan.added || 0,
        memory: false,
      },
    }
  }
  const memory = routePlan.status === 'memory'
  return {
    id: 'route',
    provider: memory ? '本地航路记忆 memory/routes.json' : '本地航路记忆',
    status: memory ? 'partial' : 'error',
    fetchedAt: routePlan.fetchedAt,
    error: routePlan.online?.error || routePlan.memoryError || null,
    counts: {
      routes: routePlan.routes?.length || 0,
      filedRecords: 0,
      newRoutes: 0,
      memory: true,
    },
  }
}

function cityForecastSourceInfo(cityForecast) {
  if (!cityForecast?.triggered) return null
  const airports = Array.isArray(cityForecast.airports) ? cityForecast.airports : []
  const received = airports.filter(item => item.status === 'ok' || item.status === 'partial').length
  return {
    id: 'city',
    provider: CITY_FORECAST_PROVIDER,
    status: cityForecast.status,
    fetchedAt: cityForecast.fetchedAt,
    error: cityForecast.error,
    counts: {
      requested: cityForecast.requested ?? airports.length,
      received,
    },
  }
}

function windySourceInfo(windy) {
  if (!windy?.triggered) return null
  const images = Array.isArray(windy.images) ? windy.images : []
  return {
    id: 'windy',
    provider: WINDY_PROVIDER,
    status: windy.status,
    fetchedAt: windy.fetchedAt,
    error: windy.error,
    counts: { images: images.length },
  }
}

function buildAdvisories({ input, weather, notam, sources, sigmetScope, now, routePlan, cityForecast, windy, alternates }) {
  const advisories = [
    { code: 'company-systems', scope: 'limitation' },
    { code: 'notam-public-only', scope: 'limitation' },
  ]
  if (input.windowSource === 'now') advisories.push({ code: 'no-flight-window', scope: 'dynamic' })
  if (input.etdUtc && input.etaUtc) {
    const etd = parseInstant(input.etdUtc)
    const eta = parseInstant(input.etaUtc)
    const nowDate = parseInstant(now)
    if (etd && eta && nowDate) {
      const leadHours = (etd.getTime() - nowDate.getTime()) / 3_600_000
      if (leadHours > 24) advisories.push({ code: 'lead-over-24h', scope: 'dynamic', params: { hours: Math.round(leadHours) } })
      if (eta.getTime() < nowDate.getTime()) advisories.push({ code: 'past-flight-window', scope: 'dynamic' })
    }
  }
  const weatherErrors = (weather.status.metar.status === 'error' ? 1 : 0) + (weather.status.taf.status === 'error' ? 1 : 0)
  if (weatherErrors > 0) advisories.push({ code: 'weather-errors', scope: 'dynamic', params: { count: weatherErrors } })
  if (notam.errors.length > 0) advisories.push({ code: 'notam-errors', scope: 'dynamic', params: { count: notam.errors.length } })
  if (notam.unknownScheduleCount > 0) {
    advisories.push({ code: 'notam-d-unknown', scope: 'dynamic', params: { count: notam.unknownScheduleCount } })
  }
  if (notam.hasChinese) advisories.push({ code: 'chinese-notam-time', scope: 'dynamic' })
  if (notam.truncated) {
    advisories.push({
      code: 'notam-truncated',
      scope: 'dynamic',
      params: { displayed: notam.displayed, total: notam.counts.total },
    })
  }
  if (sigmetScope.firs.length === 0) advisories.push({ code: 'sigmet-not-included', scope: 'dynamic' })
  else if (input.firCodes.length === 0) advisories.push({ code: 'sigmet-scope-notam-only', scope: 'dynamic' })
  const sigmetSource = sources.find(source => source.id === 'sigmet')
  if (sigmetSource?.status === 'error') advisories.push({ code: 'sigmet-errors', scope: 'dynamic' })
  if (routePlan?.status === 'memory') {
    advisories.push({
      code: 'route-memory-fallback',
      scope: 'dynamic',
      params: { count: routePlan.routes?.length || 0, error: routePlan.online?.error || '未知错误' },
    })
  }
  if (routePlan?.status === 'unavailable') {
    advisories.push({
      code: 'route-unavailable',
      scope: 'dynamic',
      params: { error: routePlan.online?.error || routePlan.memoryError || '未知错误' },
    })
  }
  if (routePlan?.memoryError) {
    advisories.push({
      code: 'route-memory-error',
      scope: 'dynamic',
      params: { error: String(routePlan.memoryError).slice(0, 200) },
    })
  }
  if (cityForecast?.triggered && cityForecast.status !== 'ok') {
    const affected = (cityForecast.airports || []).filter(item => item.status !== 'ok').length
    advisories.push({
      code: 'city-forecast-incomplete',
      scope: 'dynamic',
      params: { count: affected, error: cityForecast.error || '部分机场城市预报不完整' },
    })
  }
  if (windy?.triggered && windy.status !== 'ok') {
    advisories.push({
      code: 'windy-incomplete',
      scope: 'dynamic',
      params: { error: windy.error || 'Windy 天气图未完整生成' },
    })
  }
  if (alternates?.autoFilled) {
    advisories.push({
      code: 'enroute-alternates-auto',
      scope: 'dynamic',
      params: { count: alternates.selectedIcaos?.length || 0 },
    })
  }
  return advisories
}

/**
 * Fetch and analyze everything needed for one preflight briefing.
 * @param {object} rawInput
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function prepareBriefing(rawInput, options = {}) {
  let input = normalizeInput(rawInput)
  const signal = options.signal
  const windowStart = parseInstant(input.windowStart)
  const windowEnd = parseInstant(input.windowEnd)
  if (!windowStart || !windowEnd) throw new PreflightError('invalid-window', '无法构造有效的筛选时段', 400)

  // Route memory is keyed by the city pair, so a flight number is helpful for statistics
  // but is not required to resolve or remember ZGGG/YMML routes.
  const routePlan = await resolveRoutePlan({
    flightNo: input.flightNo,
    depIcao: input.depIcao,
    arrIcao: input.arrIcao,
  }, { signal }).catch(error => ({
    status: 'unavailable',
    source: 'none',
    sourceLabel: '本地航路记忆',
    fetchedAt: new Date().toISOString(),
    routes: [],
    online: { attempted: true, ok: false, error: error instanceof Error ? error.message : String(error), matchedRecords: 0 },
    memoryError: null,
    threshold: 0.1,
  }))
  const routeWaypoints = Array.isArray(routePlan?.routes) && routePlan.routes.length > 0
    ? routePlan.routes[0].waypoints
    : []

  // Auto-select en-route alternates; when the user left the field empty, fill it so the
  // chosen alternates receive full weather / NOTAM treatment below.
  const alternates = await selectEnrouteAlternates({
    aircraft: input.aircraft,
    depIcao: input.depIcao,
    arrIcao: input.arrIcao,
    routeWaypoints,
    signal,
  })
  let alternatesAutoFilled = false
  if (input.altnEnroute.length === 0 && Array.isArray(alternates?.selectedIcaos) && alternates.selectedIcaos.length > 0) {
    input = normalizeInput({ ...rawInput, altnEnroute: alternates.selectedIcaos.join(',') })
    alternatesAutoFilled = true
  }
  if (alternates && typeof alternates === 'object') alternates.autoFilled = alternatesAutoFilled

  const weatherPromise = fetchWeatherReports(input.airports, { signal })
  const notamPromise = fetchNotams(input.airports.map(airport => airport.icao), {
    signal,
    windowStart,
    windowEnd,
  })
  const cityPromise = fetchCityForecast({
    airports: input.airports,
    etdUtc: input.etdUtc,
    etaUtc: input.etaUtc,
    now: input.generatedAt,
    signal,
  })
  const windyPromise = fetchWindyMaps({
    flightNo: input.flightNo,
    date: input.date,
    depIcao: input.depIcao,
    arrIcao: input.arrIcao,
    etdUtc: input.etdUtc,
    etaUtc: input.etaUtc,
    routeWaypoints,
    signal,
  })
  const [weather, notam, cityForecast, windy] = await Promise.all([
    weatherPromise,
    notamPromise,
    cityPromise,
    windyPromise,
  ])
  if (signal?.aborted) throw new Error('请求已取消')

  // Attach a weather status (red / yellow / green) to each auto-selected en-route alternate.
  if (alternates && Array.isArray(alternates.selected)) {
    const cityAirports = Array.isArray(cityForecast?.airports) ? cityForecast.airports : []
    const weatherAirports = Array.isArray(weather?.airports) ? weather.airports : []
    for (const item of alternates.selected) {
      const city = cityAirports.find(airport => airport.icao === item.icao)
      if (city?.weatherStatus) {
        item.weather = city.weatherStatus
      } else {
        item.weather = metarWeatherStatus(weatherAirports.find(airport => airport.icao === item.icao))
      }
    }
  }

  const notamSource = notamStatusSource(notam)
  const weatherErrors = [weather.status.metar, weather.status.taf].filter(status => status.status === 'error')
  if (notamSource.status === 'error' && weatherErrors.length === 2) {
    const weatherError = weatherErrors.map(status => status.error).filter(Boolean).join('；')
    const notamError = notam.errors.map(error => error.message).filter(Boolean).join('；')
    throw new PreflightError(
      'all-sources-unavailable',
      `天气与 NOTAM 数据均获取失败。${weatherError ? `天气：${weatherError}。` : ''}${notamError ? `NOTAM：${notamError}。` : ''}`,
      502,
    )
  }

  const userFirs = input.firCodes
  const notamFirs = notam.firs
  const effectiveFirs = unique([...userFirs, ...notamFirs])
  const firSource = userFirs.length && notamFirs.length
    ? 'user+notam'
    : userFirs.length
      ? 'user'
      : notamFirs.length
        ? 'notam'
        : 'none'

  let sigmetResult
  if (effectiveFirs.length === 0) {
    sigmetResult = {
      items: [],
      status: { status: 'skipped', url: null, fetchedAt: null, scanned: 0, matched: 0, error: null },
    }
  } else {
    sigmetResult = await fetchSigmets({
      firs: effectiveFirs,
      windowStart,
      windowEnd,
      signal,
    })
  }

  const airports = input.airports.map(airport => ({
    icao: airport.icao,
    role: airport.role,
    metar: weather.metars.get(airport.icao) || null,
    taf: weather.tafs.get(airport.icao) || null,
  }))

  const sources = [
    weatherSourceSource({ id: 'metar', ...weather.status.metar }),
    weatherSourceSource({ id: 'taf', ...weather.status.taf }),
    notamSource,
    {
      id: 'sigmet',
      provider: WEATHER_PROVIDER,
      status: sigmetResult.status.status,
      fetchedAt: sigmetResult.status.fetchedAt,
      error: sigmetResult.status.error,
      counts: {
        scanned: sigmetResult.status.scanned,
        matched: sigmetResult.status.matched,
      },
    },
  ]
  const routeSource = routeSourceInfo(routePlan)
  if (routeSource) sources.push(routeSource)
  const citySource = cityForecastSourceInfo(cityForecast)
  if (citySource) sources.push(citySource)
  const windySource = windySourceInfo(windy)
  if (windySource) sources.push(windySource)

  const now = input.generatedAt
  const sigmetScope = {
    firs: effectiveFirs,
    source: firSource,
    fetchedAt: sigmetResult.status.fetchedAt,
  }
  const result = {
    ok: true,
    plugin: { name: PLUGIN_NAME, version: VERSION },
    generatedAt: now,
    input,
    flightWindow: {
      start: input.windowStart,
      end: input.windowEnd,
      source: input.windowSource,
    },
    weather: {
      airports,
      sigmets: sigmetResult.items,
      sigmetScope,
    },
    cityForecast,
    windy,
    alternates,
    notams: notam,
    route: {
      text: formatRoutePlanText(routePlan, input.route),
      manual: input.route,
      plan: routePlan,
      description: input.routeDesc,
      firs: effectiveFirs,
      altnDest: input.altnDest,
      altnEnroute: input.altnEnroute,
    },
    sources,
  }
  result.advisories = buildAdvisories({ input, weather, notam, sources, sigmetScope, now, routePlan, cityForecast, windy, alternates })
  result.summary = buildSummary(result)
  result.markdown = buildMarkdown(result)
  return result
}

export { buildCompactMarkdown }
