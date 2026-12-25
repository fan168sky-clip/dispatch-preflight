/** Public aviation weather: METAR, TAF, and international SIGMET via aviationweather.gov. */
import { fetchText } from './http.js'
import {
  MAX_SIGMETS,
  REQUEST_TIMEOUT_MS,
  WEATHER_BASE_URL,
  WEATHER_PROVIDER,
} from './constants.js'
import {
  parseInstant,
  parseTafValidity,
  resolveDayTime,
  toIso,
} from './time.js'

const METAR_PREFIX = /^(?:METAR|SPECI)\s+/u
const TAF_PREFIX = /^TAF(?:\s+(?:AMD|COR))?\s+/u

function splitRawReports(text, kind) {
  const lines = String(text || '').split(/\r?\n/u)
  const prefix = kind === 'metar' ? /^(?:METAR|SPECI)\b/u : /^TAF\b/u
  const reports = []
  let current = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed === '') continue
    if (prefix.test(trimmed)) {
      if (current.length > 0) reports.push(current.join('\n').trim())
      current = [line.trimEnd()]
    } else if (current.length > 0) {
      current.push(line.trimEnd())
    }
  }
  if (current.length > 0) reports.push(current.join('\n').trim())
  return reports.filter(Boolean)
}

function metarStationAndTime(raw) {
  const station = /\b(?:METAR|SPECI)\s+([A-Z0-9]{4})\b/u.exec(raw)?.[1] || ''
  const time = /\b(?:METAR|SPECI)\s+[A-Z0-9]{4}\s+(\d{2})(\d{2})(\d{2})Z\b/u.exec(raw)
  return { station, time }
}

function tafStationAndTime(raw) {
  const station = /\bTAF(?:\s+(?:AMD|COR))?\s+([A-Z0-9]{4})\b/u.exec(raw)?.[1] || ''
  const time = /\bTAF(?:\s+(?:AMD|COR))?\s+[A-Z0-9]{4}\s+(\d{2})(\d{2})(\d{2})Z\b/u.exec(raw)
  return { station, time }
}

function makeReportTime(match, fetchedAt) {
  if (!match) return null
  return toIso(resolveDayTime(Number(match[1]), Number(match[2]), Number(match[3]), fetchedAt))
}

/** Lightweight token decoding for a compact METAR summary. Raw text stays authoritative. */
export function decodeMetar(raw) {
  const allTokens = String(raw || '').split(/\s+/u).filter(Boolean)
  // A trend group (TEMPO/BECMG/RMK/PROB) describes a possible change, not the observation.
  const tokens = []
  for (const token of allTokens) {
    if (/^(?:TEMPO|BECMG|RMK|NOSIG|PROB\d{2}|INTER)$/iu.test(token)) break
    tokens.push(token)
  }
  const decoded = {
    wind: '',
    visibility: '',
    weather: [],
    clouds: [],
    temperature: '',
    qnh: '',
    cavok: false,
  }
  for (const token of tokens) {
    const upper = token.toUpperCase()
    if (upper === 'CAVOK') {
      decoded.cavok = true
      decoded.visibility = 'CAVOK'
      continue
    }
    if (/^(?:\d{3}|VRB)\d{2,3}(?:G\d{2,3})?(?:KT|MPS)$/u.test(upper)) {
      decoded.wind = upper
      continue
    }
    if (/^\d{4}$/u.test(upper) || /^(?:M?\d{1,2}(?:\/\d{1,2})?SM|P\d{1,2}SM)$/u.test(upper)) {
      decoded.visibility = upper
      continue
    }
    if (/^(?:FEW|SCT|BKN|OVC|VV)[0-9/]{3}/u.test(upper) || /^(?:NSC|NCD|SKC|CLR)$/u.test(upper)) {
      decoded.clouds.push(upper)
      continue
    }
    if (/^[+-]?(?:VC)?(?:MI|PR|BC|DR|BL|SH|TS|FZ)?(?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)+$/u.test(upper)) {
      decoded.weather.push(upper)
      continue
    }
    if (/^M?\d{2}\/M?\d{2}$/u.test(upper)) {
      decoded.temperature = upper
      continue
    }
    if (/^(?:Q|A)\d{4}$/u.test(upper)) {
      decoded.qnh = upper
    }
  }
  return decoded
}

export function parseMetarReport(raw, fetchedAt = new Date()) {
  const { station, time } = metarStationAndTime(raw)
  if (!station) return null
  return {
    station,
    raw,
    observedAt: makeReportTime(time, fetchedAt),
    fetchedAt: toIso(fetchedAt),
    source: WEATHER_PROVIDER,
    decoded: decodeMetar(raw),
  }
}

export function parseTafReport(raw, fetchedAt = new Date()) {
  const { station, time } = tafStationAndTime(raw)
  if (!station) return null
  const issuedAt = makeReportTime(time, fetchedAt)
  const validity = /\b(\d{2})(\d{2})\/(\d{2})(\d{2})\b/u.exec(raw)
  const period = validity ? `${validity[1]}${validity[2]}/${validity[3]}${validity[4]}` : ''
  const resolved = period ? parseTafValidity(period, issuedAt || fetchedAt) : { from: null, to: null }
  return {
    station,
    raw,
    issuedAt,
    validityRaw: period,
    validFrom: toIso(resolved.from),
    validTo: toIso(resolved.to),
    fetchedAt: toIso(fetchedAt),
    source: WEATHER_PROVIDER,
  }
}

function later(a, b, field) {
  if (!a) return b
  if (!b) return a
  const at = parseInstant(a[field])?.getTime() ?? 0
  const bt = parseInstant(b[field])?.getTime() ?? 0
  return bt >= at ? b : a
}

async function loadReports(kind, ids, signal) {
  const url = `${WEATHER_BASE_URL}/${kind}?ids=${ids}&format=raw`
  const response = await fetchText(url, {
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
    maxBytes: 3_000_000,
    retries: 1,
    headers: { accept: 'text/plain, text/*;q=0.9, */*;q=0.1' },
  })
  const reports = new Map()
  for (const raw of splitRawReports(response.text, kind)) {
    const report = kind === 'metar'
      ? parseMetarReport(raw, response.fetchedAt)
      : parseTafReport(raw, response.fetchedAt)
    if (!report) continue
    const previous = reports.get(report.station)
    reports.set(report.station, later(previous, report, kind === 'metar' ? 'observedAt' : 'issuedAt'))
  }
  return { reports, fetchedAt: response.fetchedAt, url }
}

/**
 * Fetch METAR and TAF for the requested airports. Individual endpoint failures stay in `status`.
 * @param {{ icao: string }[]} airports
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function fetchWeatherReports(airports, options = {}) {
  const ids = airports.map(airport => airport.icao).join(',')
  const [metarResult, tafResult] = await Promise.allSettled([
    loadReports('metar', ids, options.signal),
    loadReports('taf', ids, options.signal),
  ])

  if (options.signal?.aborted) {
    throw (metarResult.status === 'rejected' && metarResult.reason) || (tafResult.status === 'rejected' && tafResult.reason) || new Error('请求已取消')
  }

  const status = {}
  const metars = new Map()
  const tafs = new Map()
  for (const [kind, result, map] of [
    ['metar', metarResult, metars],
    ['taf', tafResult, tafs],
  ]) {
    if (result.status === 'fulfilled') {
      for (const [station, report] of result.value.reports) map.set(station, report)
      const received = result.value.reports.size
      const sourceStatus = received === 0 ? 'error' : received < airports.length ? 'partial' : 'ok'
      status[kind] = {
        status: sourceStatus,
        url: result.value.url,
        fetchedAt: result.value.fetchedAt,
        requested: airports.length,
        received,
        error: received === 0 ? '上游返回成功但未返回任何报文' : null,
      }
    } else {
      status[kind] = {
        status: 'error',
        url: `${WEATHER_BASE_URL}/${kind}`,
        fetchedAt: null,
        requested: airports.length,
        received: 0,
        error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      }
    }
  }
  return { metars, tafs, status }
}

/**
 * Fetch international SIGMETs and keep those in the relevant FIRs and overlapping the flight window.
 * @param {{ firs: string[], windowStart: string|Date, windowEnd: string|Date, signal?: AbortSignal }} options
 */
export async function fetchSigmets(options) {
  const firs = [...new Set((options.firs || []).map(value => String(value).toUpperCase()).filter(Boolean))]
  if (firs.length === 0) {
    return {
      items: [],
      status: { status: 'skipped', url: `${WEATHER_BASE_URL}/isigmet?format=json`, fetchedAt: null, scanned: 0, matched: 0, error: null },
    }
  }
  const windowStart = parseInstant(options.windowStart)
  const windowEnd = parseInstant(options.windowEnd)
  const startMs = windowStart?.getTime() ?? 0
  const endMs = windowEnd?.getTime() ?? Number.MAX_SAFE_INTEGER
  try {
    const response = await fetchText(`${WEATHER_BASE_URL}/isigmet?format=json`, {
      signal: options.signal,
      timeoutMs: REQUEST_TIMEOUT_MS,
      maxBytes: 4_000_000,
      retries: 1,
      headers: { accept: 'application/json, */*;q=0.1' },
    })
    const payload = JSON.parse(response.text)
    if (!Array.isArray(payload)) throw new Error('SIGMET 响应不是数组')
    const firSet = new Set(firs)
    const items = []
    for (const item of payload) {
      if (!item || typeof item !== 'object') continue
      const fir = String(item.firId || '').toUpperCase()
      const icao = String(item.icaoId || '').toUpperCase()
      if (!firSet.has(fir) && !firSet.has(icao)) continue
      const fromMs = Number(item.validTimeFrom) * 1000
      const toMs = Number(item.validTimeTo) * 1000
      if (Number.isFinite(fromMs) && Number.isFinite(toMs)) {
        if (fromMs >= endMs || toMs <= startMs) continue
      }
      items.push({
        id: `${fir || icao}-${item.seriesId || ''}-${item.validTimeFrom || ''}-${item.hazard || ''}`,
        fir: fir || icao,
        firName: String(item.firName || ''),
        icaoId: icao,
        hazard: String(item.hazard || ''),
        qualifier: String(item.qualifier || ''),
        validFrom: toIso(fromMs),
        validTo: toIso(toMs),
        base: item.base ?? null,
        top: item.top ?? null,
        change: String(item.chng || ''),
        raw: String(item.rawSigmet || ''),
        source: WEATHER_PROVIDER,
      })
    }
    items.sort((a, b) => a.fir.localeCompare(b.fir) || a.hazard.localeCompare(b.hazard) || String(a.validFrom).localeCompare(String(b.validFrom)))
    const limited = items.slice(0, MAX_SIGMETS)
    return {
      items: limited,
      status: {
        status: 'ok',
        url: `${WEATHER_BASE_URL}/isigmet?format=json`,
        fetchedAt: response.fetchedAt,
        scanned: payload.length,
        matched: items.length,
        error: null,
      },
    }
  } catch (error) {
    if (options.signal?.aborted) throw error
    return {
      items: [],
      status: {
        status: 'error',
        url: `${WEATHER_BASE_URL}/isigmet?format=json`,
        fetchedAt: null,
        scanned: 0,
        matched: 0,
        error: error instanceof Error ? error.message : String(error),
      },
    }
  }
}

export { METAR_PREFIX, TAF_PREFIX }
