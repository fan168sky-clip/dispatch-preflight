/** Public flight-number to origin/destination lookup via the ADS-B DB callsign API. */
import { FetchError, fetchText } from './http.js'
import { PreflightError } from './input.js'

const LOOKUP_BASE = 'https://api.adsbdb.com/v0/callsign'
const LOOKUP_TIMEOUT_MS = 8_000
const CACHE_TTL_MS = 30 * 60 * 1000
const CACHE_MAX_ENTRIES = 100
const SOURCE = 'adsbdb.com'
const lookupCache = new Map()

/** Normalize user-entered flight numbers without imposing an airline-specific format. */
export function normalizeFlightNumber(value) {
  return String(value ?? '').toUpperCase().replace(/[\s-]+/gu, '').slice(0, 16)
}

function airport(value) {
  if (!value || typeof value !== 'object') return null
  const icao = String(value.icao_code || '').trim().toUpperCase()
  if (!/^[A-Z0-9]{4}$/u.test(icao)) return null
  return {
    icao,
    iata: String(value.iata_code || '').trim().toUpperCase(),
    name: String(value.name || '').trim(),
    city: String(value.municipality || '').trim(),
    country: String(value.country_name || '').trim(),
    latitude: Number.isFinite(Number(value.latitude)) ? Number(value.latitude) : null,
    longitude: Number.isFinite(Number(value.longitude)) ? Number(value.longitude) : null,
  }
}

function cacheStore(flightNo, value) {
  if (lookupCache.size >= CACHE_MAX_ENTRIES) {
    const oldest = lookupCache.keys().next().value
    if (oldest !== undefined) lookupCache.delete(oldest)
  }
  lookupCache.set(flightNo, { at: Date.now(), value })
}

function cached(flightNo) {
  const entry = lookupCache.get(flightNo)
  if (!entry) return undefined
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    lookupCache.delete(flightNo)
    return undefined
  }
  return { ...entry.value, cached: true }
}

/**
 * Look up one flight number and return its ICAO origin/destination when available.
 * Unknown callsigns are a normal `found: false` result; upstream failures throw.
 * @param {string} rawFlightNo
 * @param {{ signal?: AbortSignal }} [options]
 */
export async function lookupFlightRoute(rawFlightNo, options = {}) {
  const flightNo = normalizeFlightNumber(rawFlightNo)
  if (flightNo === '') throw new PreflightError('missing-flight-no', '请输入航班号', 400)
  const hit = cached(flightNo)
  if (hit) return hit

  const url = `${LOOKUP_BASE}/${encodeURIComponent(flightNo)}`
  try {
    const response = await fetchText(url, {
      signal: options.signal,
      timeoutMs: LOOKUP_TIMEOUT_MS,
      maxBytes: 512_000,
      retries: 1,
      headers: { accept: 'application/json' },
    })
    let payload
    try {
      payload = JSON.parse(response.text)
    } catch {
      throw new Error('航线查询响应不是有效 JSON')
    }
    const route = payload?.response?.flightroute
    const origin = airport(route?.origin)
    const destination = airport(route?.destination)
    const airline = route?.airline && typeof route.airline === 'object'
      ? {
          name: String(route.airline.name || '').trim(),
          icao: String(route.airline.icao || '').trim().toUpperCase(),
          iata: String(route.airline.iata || '').trim().toUpperCase(),
        }
      : null
    const value = route && origin && destination
      ? {
          ok: true,
          found: true,
          flightNo,
          callsign: {
            iata: String(route.callsign_iata || '').trim().toUpperCase(),
            icao: String(route.callsign_icao || '').trim().toUpperCase(),
          },
          airline,
          origin,
          destination,
          source: SOURCE,
          sourceUrl: url,
          fetchedAt: response.fetchedAt,
        }
      : {
          ok: true,
          found: false,
          flightNo,
          source: SOURCE,
          sourceUrl: url,
          fetchedAt: response.fetchedAt,
          reason: 'not-found',
        }
    cacheStore(flightNo, value)
    return value
  } catch (error) {
    if (options.signal?.aborted) throw error
    if (error instanceof FetchError && error.status === 404) {
      const value = {
        ok: true,
        found: false,
        flightNo,
        source: SOURCE,
        sourceUrl: url,
        fetchedAt: new Date().toISOString(),
        reason: 'not-found',
      }
      cacheStore(flightNo, value)
      return value
    }
    throw error
  }
}
