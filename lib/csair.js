/** Official China Southern flight-status fallback for scheduled times. */
import { FetchError, fetchText, sleep } from './http.js'
import { dateInBeijing, formatBeijing, parseInstant, toIso } from './time.js'

const API_URL = 'https://www.csair.com/portal/flight/flightDynamic'
const SOURCE = 'csair.com'
const TIMEOUT_MS = 10_000
const MAX_BYTES = 256_000
const DAY_MS = 24 * 60 * 60 * 1000
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

function pad2(value) {
  return String(value).padStart(2, '0')
}

function normalizeFlightNumber(value) {
  return String(value || '').toUpperCase().replace(/[\s-]+/gu, '')
}

function normalizeDesignatorNumber(value) {
  return String(value).replace(/^0+(?=\d)/u, '')
}

/**
 * Return the numeric flight number used by csair.com (at least four digits), or null.
 * Only CZ/CSN flights are eligible: querying the China Southern endpoint for another
 * carrier would silently reinterpret that flight number as a China Southern flight.
 * @param {string} flightNo
 */
export function csairFlightNumber(flightNo) {
  const match = /^(?:CZ|CSN)(\d{1,5})$/u.exec(normalizeFlightNumber(flightNo))
  return match ? match[1].padStart(4, '0') : null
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

function apiDate(date) {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}`
}

/** Prefer airport-local scheduled time + UTC offset; fall back to the explicit Beijing time. */
function scheduledInstant(localText, offsetText, beijingText) {
  const local = parseInstant(localText)
  const offset = Number(offsetText)
  if (local && Number.isFinite(offset)) return new Date(local.getTime() - offset * 60_000)
  const beijing = parseInstant(beijingText)
  if (beijing) return new Date(beijing.getTime() - BEIJING_OFFSET_MS)
  return null
}

async function fetchCandidate(number, localDate, signal) {
  const url = `${API_URL}?fltNr=${encodeURIComponent(number)}&date=${apiDate(localDate)}&lang=zh`
  const response = await fetchText(url, {
    signal,
    timeoutMs: TIMEOUT_MS,
    maxBytes: MAX_BYTES,
    retries: 1,
    headers: {
      accept: 'application/json',
      referer: 'https://www.csair.com/cn/status/',
    },
  })
  let payload
  try {
    payload = JSON.parse(response.text)
  } catch {
    throw new Error('南航官网计划时刻响应不是有效 JSON')
  }
  if (payload?.success !== true) {
    if (String(payload?.errorCode || '') === '60402') return null
    throw new Error(`南航官网计划时刻查询失败：${payload?.errorMsg || payload?.errorCode || '未知错误'}`)
  }
  const items = Array.isArray(payload.data) ? payload.data : []
  for (const item of items) {
    const departure = scheduledInstant(item.schDepDt, item.depTimeZone, item.schDepPekDt)
    const arrival = scheduledInstant(item.schArvDt, item.arvTimeZone, item.schArvPekDt)
    if (!departure || !arrival) continue
    return { item, departure, arrival, url, fetchedAt: response.fetchedAt }
  }
  return null
}

/**
 * Query the public China Southern flight-status endpoint by local departure date candidates
 * and select the flight whose departure date in Beijing equals the selected Beijing date.
 * @param {string} flightNo
 * @param {string} dateBeijing YYYY-MM-DD
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function lookupCsairSchedule(flightNo, dateBeijing, options = {}) {
  const number = csairFlightNumber(flightNo)
  if (!number) return { found: false, reason: 'not-eligible' }
  const flightDate = parseDateOnly(dateBeijing)
  if (!flightDate) return { found: false, reason: 'not-found' }

  const candidates = [flightDate, addDays(flightDate, -1), addDays(flightDate, 1)]
  let unavailable = null
  for (let index = 0; index < candidates.length; index += 1) {
    if (index > 0) await sleep(120, options.signal)
    let result
    try {
      result = await fetchCandidate(number, candidates[index], options.signal)
    } catch (error) {
      if (options.signal?.aborted) throw error
      if (error instanceof FetchError && error.status === 404) continue
      if (error instanceof FetchError && error.status === 403) {
        unavailable = error
        continue
      }
      throw error
    }
    if (!result) continue
    if (dateInBeijing(result.departure) !== dateBeijing) continue
    const value = {
      ok: true,
      found: true,
      flightNo: normalizeFlightNumber(flightNo),
      dateBeijing,
      localDepartureDate: dateValue(candidates[index]),
      carrier: 'CZ',
      number: normalizeDesignatorNumber(number),
      departureUtc: toIso(result.departure),
      arrivalUtc: toIso(result.arrival),
      departureBeijing: formatBeijing(result.departure),
      arrivalBeijing: formatBeijing(result.arrival),
      departureLocal: String(result.item.schDepDt || ''),
      arrivalLocal: String(result.item.schArvDt || ''),
      flightId: result.item.soflSeqNr ?? null,
      flightStatus: result.item.fltSts ?? '',
      source: SOURCE,
      sourceUrl: result.url,
      fetchedAt: result.fetchedAt,
    }
    return value
  }
  if (unavailable) throw unavailable
  return { found: false, reason: 'not-found' }
}
