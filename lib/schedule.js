/** Scheduled departure/arrival lookup for a flight number and Beijing flight date. */
import { FetchError, fetchText, sleep } from './http.js'
import { lookupFlightRoute, normalizeFlightNumber } from './flight.js'
import { csairFlightNumber, lookupCsairSchedule } from './csair.js'
import { PreflightError } from './input.js'
import { dateInBeijing, formatBeijing, parseInstant, toIso } from './time.js'

const API_BASE = 'https://www.flightstats.com/v2/api-next'
const SOURCE = 'flightstats.com'
const CASAIR_SOURCE = 'csair.com'
const TIMEOUT_MS = 10_000
const MAX_BYTES = 256_000
const CACHE_TTL_MS = 30 * 60 * 1000
const CACHE_MAX_ENTRIES = 200
const DAY_MS = 24 * 60 * 60 * 1000
const scheduleCache = new Map()

function pad2(value) {
  return String(value).padStart(2, '0')
}

function normalizeDesignatorNumber(value) {
  return String(value).replace(/^0+(?=\d)/u, '')
}

function parseDateOnly(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(String(value ?? '').trim())
  if (!match) return null
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== `${match[1]}-${match[2]}-${match[3]}`
    ? null
    : date
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS)
}

function dateValue(date) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function cacheStore(key, value) {
  if (scheduleCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = scheduleCache.keys().next().value
    if (oldest !== undefined) scheduleCache.delete(oldest)
  }
  scheduleCache.set(key, { at: Date.now(), value })
}

function cached(key) {
  const entry = scheduleCache.get(key)
  if (!entry) return undefined
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    scheduleCache.delete(key)
    return undefined
  }
  return { ...entry.value, cached: true }
}

/** FlightStats uses the two-character IATA airline designator, not the three-letter ICAO callsign. */
function parseIataFlightNo(value) {
  const match = /^([A-Z0-9]{2})(\d{1,5}[A-Z]?)$/u.exec(normalizeFlightNumber(value))
  return match ? { carrier: match[1], number: normalizeDesignatorNumber(match[2]) } : null
}

async function resolveIdentity(flightNo, options) {
  // CZ/CSN can be mapped directly, so the official site fallback still works if adsbdb is unavailable.
  const csairNumber = csairFlightNumber(flightNo)
  if (csairNumber) return { carrier: 'CZ', number: normalizeDesignatorNumber(csairNumber) }
  const direct = parseIataFlightNo(flightNo)
  if (direct) return direct
  const route = await lookupFlightRoute(flightNo, options)
  if (!route?.found) return null
  return parseIataFlightNo(route.callsign?.iata || '')
}

function notFound(flightNo, dateBeijing, reason, sourcesTried = [SOURCE]) {
  return {
    ok: true,
    found: false,
    flightNo,
    dateBeijing,
    source: SOURCE,
    fetchedAt: new Date().toISOString(),
    reason,
    sourcesTried,
  }
}

async function fetchCandidate(identity, localDate, signal) {
  const year = localDate.getUTCFullYear()
  const month = pad2(localDate.getUTCMonth() + 1)
  const day = pad2(localDate.getUTCDate())
  const url = `${API_BASE}/flight-tracker/${encodeURIComponent(identity.carrier)}/${encodeURIComponent(identity.number)}/${year}/${month}/${day}`
  const response = await fetchText(url, {
    signal,
    timeoutMs: TIMEOUT_MS,
    maxBytes: MAX_BYTES,
    retries: 1,
    headers: {
      accept: 'application/json',
      referer: `https://www.flightstats.com/v2/flight-tracker/${encodeURIComponent(identity.carrier)}/${encodeURIComponent(identity.number)}`,
    },
  })
  let payload
  try {
    payload = JSON.parse(response.text)
  } catch {
    throw new Error('计划时刻查询响应不是有效 JSON')
  }
  const schedule = payload?.data?.schedule
  const departure = parseInstant(schedule?.scheduledDepartureUTC)
  const arrival = parseInstant(schedule?.scheduledArrivalUTC)
  if (!departure || !arrival) return null
  return { schedule, departure, arrival, url, fetchedAt: response.fetchedAt, payload }
}

async function lookupFlightStats(identity, flightDate, flightNo, dateBeijing, options) {
  const candidates = [flightDate, addDays(flightDate, -1), addDays(flightDate, 1)]
  let sawUnavailable = false
  for (let index = 0; index < candidates.length; index += 1) {
    if (index > 0) await sleep(120, options.signal)
    let result
    try {
      result = await fetchCandidate(identity, candidates[index], options.signal)
    } catch (error) {
      if (options.signal?.aborted) throw error
      if (error instanceof FetchError && error.status === 404) continue
      if (error instanceof FetchError && error.status === 403) {
        sawUnavailable = true
        continue
      }
      throw error
    }
    if (!result) continue
    if (dateInBeijing(result.departure) !== dateBeijing) continue
    return {
      found: true,
      value: {
        ok: true,
        found: true,
        flightNo,
        dateBeijing,
        localDepartureDate: dateValue(candidates[index]),
        carrier: identity.carrier,
        number: identity.number,
        departureUtc: toIso(result.departure),
        arrivalUtc: toIso(result.arrival),
        departureBeijing: formatBeijing(result.departure),
        arrivalBeijing: formatBeijing(result.arrival),
        departureLocal: String(result.schedule.scheduledDeparture || ''),
        arrivalLocal: String(result.schedule.scheduledArrival || ''),
        flightId: result.payload?.data?.flightId ?? null,
        source: SOURCE,
        sourceUrl: result.url,
        fetchedAt: result.fetchedAt,
      },
    }
  }
  return { found: false, reason: sawUnavailable ? 'upstream-unavailable' : 'not-found' }
}

/**
 * Find the scheduled flight whose departure date in Beijing equals the selected flight date.
 * FlightStats is queried first. For CZ/CSN flights with no usable FlightStats result, the public
 * China Southern flight-status endpoint is queried as a fallback. Both sources index by local
 * departure date, so nearby local dates are checked and verified against Beijing departure time.
 * @param {string} rawFlightNo
 * @param {string} rawDate YYYY-MM-DD (Beijing flight date)
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function lookupFlightSchedule(rawFlightNo, rawDate, options = {}) {
  const flightNo = normalizeFlightNumber(rawFlightNo)
  if (flightNo === '') throw new PreflightError('missing-flight-no', '请输入航班号', 400)
  const dateBeijing = String(rawDate ?? '').trim()
  const flightDate = parseDateOnly(dateBeijing)
  if (!flightDate) throw new PreflightError('invalid-flight-date', '请填写有效的航班日期（YYYY-MM-DD）', 400)
  const cacheKey = `${flightNo}|${dateBeijing}`
  const hit = cached(cacheKey)
  if (hit) return hit

  const csairNumber = csairFlightNumber(flightNo)
  let identity = null
  let flightStatsError = null
  let flightStatsReason = null
  try {
    identity = await resolveIdentity(flightNo, options)
  } catch (error) {
    if (options.signal?.aborted) throw error
    flightStatsError = error
  }

  if (identity) {
    try {
      const result = await lookupFlightStats(identity, flightDate, flightNo, dateBeijing, options)
      if (result.found) {
        cacheStore(cacheKey, result.value)
        return result.value
      }
      flightStatsReason = result.reason
    } catch (error) {
      if (options.signal?.aborted) throw error
      flightStatsError = flightStatsError || error
    }
  } else if (!flightStatsError) {
    flightStatsReason = 'flight-not-found'
  }

  let csairError = null
  if (csairNumber) {
    try {
      const result = await lookupCsairSchedule(flightNo, dateBeijing, options)
      if (result?.found) {
        cacheStore(cacheKey, result)
        return result
      }
    } catch (error) {
      if (options.signal?.aborted) throw error
      csairError = error
    }
  }

  const sourcesTried = csairNumber ? [SOURCE, CASAIR_SOURCE] : [SOURCE]
  if (csairNumber) {
    // The official schedule responded (even if it had no matching date). If it failed, report
    // an upstream failure rather than presenting FlightStats' negative/403 result as final.
    if (!csairError) return notFound(flightNo, dateBeijing, 'not-found', sourcesTried)
    return notFound(flightNo, dateBeijing, 'upstream-unavailable', sourcesTried)
  }
  if (flightStatsError) return notFound(flightNo, dateBeijing, 'upstream-unavailable', sourcesTried)
  if (flightStatsReason === 'flight-not-found') return notFound(flightNo, dateBeijing, 'flight-not-found', sourcesTried)
  if (flightStatsReason === 'upstream-unavailable') return notFound(flightNo, dateBeijing, 'upstream-unavailable', sourcesTried)
  return notFound(flightNo, dateBeijing, 'not-found', sourcesTried)
}
