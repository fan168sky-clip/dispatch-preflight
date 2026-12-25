/**
 * Public filed-route lookup plus a persistent, waypoint-based route memory.
 *
 * The public source is FlightAware's IFR Route Analyzer. Every successful lookup is merged
 * into memory/routes.json. When the online lookup fails, the same flight's remembered routes
 * are returned instead. Routes are compared by waypoint sequence (speed/altitude groups,
 * DCT and airway designators ignored): Levenshtein distance / longer sequence length.
 * A ratio at or above 10% is treated as a different (new) route.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { FetchError, fetchText } from './http.js'
import { formatBeijing, formatUtc } from './time.js'

export const ROUTE_DIFF_THRESHOLD = 0.1
export const ROUTE_METRIC = 'waypoint-levenshtein-distance / longer-waypoint-sequence-length'
export const ROUTE_SOURCE_ID = 'flightaware-ifr-route-analyzer'
export const ROUTE_SOURCE_LABEL = 'FlightAware IFR Route Analyzer'

const ROUTE_ANALYZER_BASE = 'https://www.flightaware.com/analysis/route.rvt'
const ROUTE_TIMEOUT_MS = 15_000
const ROUTE_MAX_BYTES = 1_500_000
const ROUTE_MEMORY_VERSION = 2
const ROUTE_MEMORY_SCOPE = 'departure-arrival-pair'
const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url))

/** The memory file lives with the plugin so it survives reloads and plugin restarts. */
export const DEFAULT_ROUTE_MEMORY_FILE = path.resolve(MODULE_DIR, '..', 'memory', 'routes.json')

export function routeMemoryFile() {
  return process.env.DISPATCH_PREFLIGHT_ROUTE_MEMORY || DEFAULT_ROUTE_MEMORY_FILE
}

/** FlightAware lists ICAO callsigns. CSN321 and CZ321 are the same flight. */
export function normalizeRouteFlightNo(value) {
  const flightNo = String(value ?? '').toUpperCase().replace(/[\s-]+/gu, '')
  if (/^CSN\d/u.test(flightNo)) return `CZ${flightNo.slice(3)}`
  return flightNo
}

function candidateIdentifiers(flightNo) {
  const normalized = String(flightNo ?? '').toUpperCase().replace(/[\s-]+/gu, '')
  const identifiers = new Set([normalized])
  if (/^CZ\d/u.test(normalized)) identifiers.add(`CSN${normalized.slice(2)}`)
  if (/^CSN\d/u.test(normalized)) identifiers.add(`CZ${normalized.slice(3)}`)
  return identifiers
}

function routePlanKey(depIcao, arrIcao) {
  return `${depIcao}|${arrIcao}`
}

export function routeAnalyzerUrl(depIcao, arrIcao) {
  return `${ROUTE_ANALYZER_BASE}?origin=${encodeURIComponent(depIcao)};destination=${encodeURIComponent(arrIcao)}`
}

function hashWaypoints(waypoints) {
  return createHash('sha256').update(waypoints.join('>')).digest('hex').slice(0, 12)
}

const AIRWAY_RE = /^[A-Z]{1,2}\d{1,4}[A-Z]?$/u
const SPEED_ALT_RE = /^[KNM]\d{2,4}[FSAM]\d{2,4}$/u

/**
 * Extract the ordered en-route waypoints from an ICAO-style route string.
 * Speed/altitude groups (e.g. K0761S0630, SIERA/N0478F330), DCT, and airway designators
 * (R473, A461, J251, T25 …) are not waypoints. Normalizing to upper case makes the
 * comparison stable across formatting differences.
 */
export function routeWaypoints(rawRoute) {
  const waypoints = []
  for (const rawToken of String(rawRoute ?? '').trim().split(/\s+/u)) {
    const token = rawToken.replace(/[.,;]+$/u, '').toUpperCase()
    if (!token) continue
    const base = token.split('/')[0]
    if (!base || base === 'DCT') continue
    if (SPEED_ALT_RE.test(base)) continue
    if (AIRWAY_RE.test(base)) continue
    if (!/^[A-Z0-9]{2,7}$/u.test(base)) continue
    waypoints.push(base)
  }
  return waypoints
}

function levenshtein(a, b) {
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, substitution)
    }
    previous = current
  }
  return previous[b.length]
}

/** Compare two waypoint sequences; ratio = edit distance / length of the longer sequence. */
export function waypointDifference(a, b) {
  const left = Array.isArray(a) ? a : routeWaypoints(a)
  const right = Array.isArray(b) ? b : routeWaypoints(b)
  const longest = Math.max(left.length, right.length)
  if (longest === 0) return { distance: 0, ratio: 0, longest: 0, isNew: false }
  const distance = levenshtein(left, right)
  const ratio = distance / longest
  return {
    distance,
    ratio,
    longest,
    // Use integer arithmetic for the inclusive ">= 10%" boundary.
    isNew: distance * 10 >= longest,
  }
}

export function compareRoutes(rawA, rawB) {
  const a = Array.isArray(rawA) ? rawA : routeWaypoints(rawA)
  const b = Array.isArray(rawB) ? rawB : routeWaypoints(rawB)
  return { a, b, ...waypointDifference(a, b) }
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/giu, ' ')
    .replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'")
    .replace(/&lt;/giu, '<')
    .replace(/&gt;/giu, '>')
    .replace(/&amp;/giu, '&')
    .replace(/&#x([0-9a-f]+);/giu, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/gu, (_, decimal) => String.fromCodePoint(Number(decimal)))
}

function cellText(html) {
  return decodeEntities(String(html).replace(/<[^>]+>/gu, ' ')).replace(/\s+/gu, ' ').trim()
}

function airportFromCell(text) {
  const match = /\b([A-Z0-9]{4})\s*$/u.exec(text)
  return match ? match[1] : ''
}

/** FlightAware alternates between 24h and 12h labels depending on the response locale. */
function normalizeFiledTimeLabel(value) {
  const match = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2}):(\d{2})(AM|PM)?\s+(\S+)$/iu.exec(value)
  if (!match) return ''
  const [, dayRaw, hourRaw, minute, meridiem, zone] = match
  let hour = Number(hourRaw)
  if (meridiem?.toUpperCase() === 'AM') hour = hour === 12 ? 0 : hour
  else if (meridiem?.toUpperCase() === 'PM') hour = hour === 12 ? 12 : hour + 12
  if (hour < 0 || hour > 23 || Number(minute) < 0 || Number(minute) > 59) return ''
  const day = `${dayRaw[0].toUpperCase()}${dayRaw.slice(1).toLowerCase()}`
  return `${day} ${String(hour).padStart(2, '0')}:${minute} ${zone.toUpperCase()}`
}

/**
 * Parse the "Route Analysis Itemized List" table from a FlightAware ZGGG→YMML route analyzer page.
 * Returns null when the page does not contain that table (for example a challenge page).
 */
export function parseFlightAwareAnalyzer(html) {
  const text = String(html ?? '')
  const marker = text.indexOf('Route Analysis Itemized List')
  if (marker < 0) return null
  const rows = []
  for (const rowMatch of text.slice(marker).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/giu)) {
    const cells = [...rowMatch[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/giu)].map(match => cellText(match[1]))
    if (cells.length < 7) continue
    const [filedTimeCell, ident, originCell, destinationCell, aircraft, altitude, route] = cells
    const filedTime = normalizeFiledTimeLabel(filedTimeCell)
    if (!filedTime) continue
    const origin = airportFromCell(originCell)
    const destination = airportFromCell(destinationCell)
    if (!origin || !destination || !route || route === '—') continue
    rows.push({ filedTime, ident: ident.toUpperCase(), origin, destination, aircraft, altitude, route })
  }
  return rows
}

function cleanError(error) {
  if (error instanceof FetchError) {
    if (error.status) return `HTTP ${error.status}`
    return error.message || '网络请求失败'
  }
  return error instanceof Error ? error.message : String(error)
}

async function fetchOnlineRecords({ flightNo, depIcao, arrIcao, signal }) {
  const url = routeAnalyzerUrl(depIcao, arrIcao)
  const response = await fetchText(url, {
    signal,
    timeoutMs: ROUTE_TIMEOUT_MS,
    maxBytes: ROUTE_MAX_BYTES,
    retries: 1,
    headers: {
      'user-agent': BROWSER_USER_AGENT,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
      referer: ROUTE_ANALYZER_BASE,
    },
  })
  const parsed = parseFlightAwareAnalyzer(response.text)
  if (parsed === null) throw new Error('FlightAware 航路页面结构无法识别（可能被风控或页面已改版）')
  // Match this flight's recent filings (CZ321 ↔ CSN321), then store the result in the
  // city-pair memory ZGGG/YMML so other flight numbers on the same route can share it.
  const identifiers = candidateIdentifiers(flightNo)
  const records = parsed.filter(row => (
    identifiers.has(row.ident)
    && row.origin === depIcao
    && row.destination === arrIcao
    && routeWaypoints(row.route).length > 0
  ))
  const requestedFlightRecords = records.filter(row => identifiers.has(row.ident)).length
  return { url: response.url || url, fetchedAt: response.fetchedAt, records, requestedFlightRecords }
}

function emptyMemory(nowIso = null) {
  return {
    version: ROUTE_MEMORY_VERSION,
    scope: ROUTE_MEMORY_SCOPE,
    threshold: ROUTE_DIFF_THRESHOLD,
    metric: ROUTE_METRIC,
    updatedAt: nowIso,
    flights: {},
  }
}

function uniqueStrings(values) {
  return [...new Set(values.filter(value => typeof value === 'string' && value !== ''))]
}

function validateMemoryShape(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('航路记忆文件不是有效对象')
  if (!parsed.flights || typeof parsed.flights !== 'object' || Array.isArray(parsed.flights)) {
    throw new Error('航路记忆文件缺少 flights 字段')
  }
  if (!Number.isInteger(parsed.version) || parsed.version < 1) parsed.version = ROUTE_MEMORY_VERSION
  if (parsed.version < 2 || parsed.scope !== ROUTE_MEMORY_SCOPE) migrateToCityPairScope(parsed)
  return parsed
}

/**
 * v1 stored routes under `flightNo|dep|arr`. The user subsequently confirmed that route
 * memory belongs to the city pair (e.g. ZGGG/YMML) and is shared by all flight numbers.
 * Migrate v1 entries in place, merging route families that are within the same 10% threshold.
 */
function migrateToCityPairScope(memory) {
  const nextFlights = {}
  for (const [oldKey, entry] of Object.entries(memory.flights || {})) {
    if (!entry || typeof entry !== 'object') continue
    const parts = String(oldKey).split('|')
    const depIcao = String(entry.depIcao || parts[parts.length - 2] || '').toUpperCase()
    const arrIcao = String(entry.arrIcao || parts[parts.length - 1] || '').toUpperCase()
    if (!/^[A-Z0-9]{4}$/u.test(depIcao) || !/^[A-Z0-9]{4}$/u.test(arrIcao)) continue
    const key = routePlanKey(depIcao, arrIcao)
    let target = nextFlights[key]
    const legacyFlights = uniqueStrings([
      ...(Array.isArray(entry.flightNos) ? entry.flightNos : []),
      ...(entry.flightNo ? [normalizeRouteFlightNo(entry.flightNo)] : []),
    ])
    if (!target) {
      target = {
        depIcao,
        arrIcao,
        createdAt: entry.createdAt || memory.updatedAt || null,
        updatedAt: entry.updatedAt || memory.updatedAt || null,
        lastOnlineQueryAt: entry.lastOnlineQueryAt || null,
        flightNos: [],
        routes: [],
      }
      nextFlights[key] = target
    }
    target.flightNos = uniqueStrings([...(target.flightNos || []), ...legacyFlights])
    if (String(entry.updatedAt || '') > String(target.updatedAt || '')) target.updatedAt = entry.updatedAt
    if (String(entry.lastOnlineQueryAt || '') > String(target.lastOnlineQueryAt || '')) {
      target.lastOnlineQueryAt = entry.lastOnlineQueryAt
    }
    for (const oldRoute of Array.isArray(entry.routes) ? entry.routes : []) {
      if (!oldRoute || typeof oldRoute !== 'object') continue
      const waypoints = Array.isArray(oldRoute.waypoints) ? oldRoute.waypoints : routeWaypoints(oldRoute.raw || '')
      if (!waypoints.length) continue
      const observedFlightNos = uniqueStrings([
        ...(Array.isArray(oldRoute.observedFlightNos) ? oldRoute.observedFlightNos : []),
        ...legacyFlights,
      ])
      let best = null
      for (const candidate of target.routes) {
        const difference = waypointDifference(waypoints, candidate.waypoints)
        if (best === null || difference.ratio < best.difference.ratio) best = { candidate, difference }
      }
      if (best && best.difference.ratio < ROUTE_DIFF_THRESHOLD) {
        const existing = best.candidate
        existing.observedFlightNos = uniqueStrings([...(existing.observedFlightNos || []), ...observedFlightNos])
        if (String(oldRoute.lastSeenAt || '') > String(existing.lastSeenAt || '')) {
          existing.raw = oldRoute.raw
          existing.waypoints = waypoints
          existing.aircraft = oldRoute.aircraft || existing.aircraft || ''
          existing.lastFiledTimeLabel = oldRoute.lastFiledTimeLabel || existing.lastFiledTimeLabel
          existing.lastSeenAt = oldRoute.lastSeenAt
          existing.lastSeenRank = oldRoute.lastSeenRank
          existing.source = oldRoute.source || existing.source
          existing.sourceUrl = oldRoute.sourceUrl || existing.sourceUrl
        }
      } else {
        target.routes.push({
          ...oldRoute,
          waypoints,
          firstSeenRank: oldRoute.firstSeenRank ?? oldRoute.lastSeenRank ?? 0,
          lastSeenRank: oldRoute.lastSeenRank ?? oldRoute.firstSeenRank ?? 0,
          observedFlightNos,
        })
      }
    }
    target.routes = sortedRoutes(target.routes)
  }
  memory.flights = nextFlights
  memory.version = ROUTE_MEMORY_VERSION
  memory.scope = ROUTE_MEMORY_SCOPE
  memory.threshold = ROUTE_DIFF_THRESHOLD
  memory.metric = ROUTE_METRIC
}

async function readMemory() {
  const file = routeMemoryFile()
  try {
    const text = await readFile(file, 'utf8')
    return validateMemoryShape(JSON.parse(text))
  } catch (error) {
    if (error?.code === 'ENOENT') return emptyMemory()
    throw new Error(`航路记忆文件读取失败：${error instanceof Error ? error.message : String(error)}`)
  }
}

// Serialize read-merge-write cycles in this host process so concurrent requests do not lose routes.
let memoryChain = Promise.resolve()
function withMemoryLock(task) {
  const next = memoryChain.then(task, task)
  memoryChain = next.then(() => undefined, () => undefined)
  return next
}

async function writeMemory(memory) {
  const file = routeMemoryFile()
  await mkdir(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporary, `${JSON.stringify(memory, null, 2)}\n`, 'utf8')
  await rename(temporary, file)
}

function routeForOutput(route) {
  return {
    id: route.id,
    raw: route.raw,
    waypoints: [...route.waypoints],
    aircraft: route.aircraft || '',
    firstFiledTimeLabel: route.firstFiledTimeLabel || '',
    lastFiledTimeLabel: route.lastFiledTimeLabel || '',
    firstSeenAt: route.firstSeenAt || null,
    lastSeenAt: route.lastSeenAt || null,
    firstSeenRank: route.firstSeenRank,
    lastSeenRank: route.lastSeenRank,
    observedFlightNos: uniqueStrings(route.observedFlightNos || []),
    source: route.source || ROUTE_SOURCE_ID,
    sourceUrl: route.sourceUrl || '',
  }
}

function sortedRoutes(routes) {
  return [...routes].sort((a, b) => {
    const seen = String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || ''))
    if (seen !== 0) return seen
    const rankA = Number.isFinite(a.lastSeenRank) ? a.lastSeenRank : Number.MAX_SAFE_INTEGER
    const rankB = Number.isFinite(b.lastSeenRank) ? b.lastSeenRank : Number.MAX_SAFE_INTEGER
    if (rankA !== rankB) return rankA - rankB
    return String(a.firstSeenAt || '').localeCompare(String(b.firstSeenAt || ''))
  })
}

/**
 * Merge one online filing list into memory. Rows arrive newest-first; within one query the
 * first (newest) member of a route family is the displayed representative. Older filings of
 * the same family only contribute their flight number. A route at >=10% waypoint difference
 * from every remembered route is appended as a new route.
 */
function mergeRecords(memory, meta, records, nowIso) {
  const key = routePlanKey(meta.depIcao, meta.arrIcao)
  let entry = memory.flights[key]
  if (!entry || typeof entry !== 'object') {
    entry = {
      depIcao: meta.depIcao,
      arrIcao: meta.arrIcao,
      createdAt: nowIso,
      updatedAt: nowIso,
      flightNos: [],
      routes: [],
    }
    memory.flights[key] = entry
  }
  if (!Array.isArray(entry.routes)) entry.routes = []
  entry.depIcao = meta.depIcao
  entry.arrIcao = meta.arrIcao
  entry.flightNos = uniqueStrings([...(Array.isArray(entry.flightNos) ? entry.flightNos : [])])

  // Repair/minimally normalize memory that was edited by hand.
  for (const route of entry.routes) {
    if (!Array.isArray(route.waypoints)) route.waypoints = routeWaypoints(route.raw || '')
  }

  let added = 0
  let matched = 0
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index]
    const waypoints = routeWaypoints(record.route)
    if (waypoints.length === 0) continue
    const recordFlightNo = normalizeRouteFlightNo(record.ident || meta.flightNo)
    entry.flightNos = uniqueStrings([...entry.flightNos, recordFlightNo])

    let best = null
    for (const candidate of entry.routes) {
      if (!Array.isArray(candidate.waypoints) || candidate.waypoints.length === 0) continue
      const difference = waypointDifference(waypoints, candidate.waypoints)
      if (best === null || difference.ratio < best.difference.ratio
        || (difference.ratio === best.difference.ratio && difference.distance < best.difference.distance)) {
        best = { candidate, difference }
      }
    }

    if (best && best.difference.ratio < ROUTE_DIFF_THRESHOLD) {
      const route = best.candidate
      matched += 1
      route.observedFlightNos = uniqueStrings([...(route.observedFlightNos || []), recordFlightNo])
      // Only the newest record of this route family in this batch becomes its representative.
      if (route.lastSeenAt !== nowIso) {
        route.raw = record.route
        route.waypoints = waypoints
        route.aircraft = record.aircraft || route.aircraft || ''
        route.lastFiledTimeLabel = record.filedTime
        route.lastSeenAt = nowIso
        route.lastSeenRank = index
        route.source = ROUTE_SOURCE_ID
        route.sourceUrl = routeAnalyzerUrl(meta.depIcao, meta.arrIcao)
      }
    } else {
      entry.routes.push({
        id: `route-${hashWaypoints(waypoints)}`,
        raw: record.route,
        waypoints,
        aircraft: record.aircraft || '',
        firstFiledTimeLabel: record.filedTime,
        lastFiledTimeLabel: record.filedTime,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        firstSeenRank: index,
        lastSeenRank: index,
        observedFlightNos: [recordFlightNo],
        source: ROUTE_SOURCE_ID,
        sourceUrl: routeAnalyzerUrl(meta.depIcao, meta.arrIcao),
      })
      added += 1
    }
  }

  entry.routes = sortedRoutes(entry.routes)
  entry.updatedAt = nowIso
  entry.lastOnlineQueryAt = nowIso
  memory.updatedAt = nowIso
  memory.threshold = ROUTE_DIFF_THRESHOLD
  memory.metric = ROUTE_METRIC
  memory.version = ROUTE_MEMORY_VERSION
  memory.scope = ROUTE_MEMORY_SCOPE
  return { key, entry, added, matched }
}

function memorySummary(memory) {
  return {
    updatedAt: memory?.updatedAt || null,
    threshold: memory?.threshold || ROUTE_DIFF_THRESHOLD,
    metric: memory?.metric || ROUTE_METRIC,
    scope: memory?.scope || ROUTE_MEMORY_SCOPE,
  }
}

/**
 * Resolve the public route plan for one flight.
 * Online failure (network, HTTP, parser, anti-bot page, or no matching filing) falls back to
 * the same departure-arrival pair's remembered routes (shared by all flight numbers).
 * This function never throws for upstream/memory I/O failures — callers get a structured
 * status instead.
 *
 * @param {{ flightNo?: string, depIcao?: string, arrIcao?: string }} query
 * @param {{ signal?: AbortSignal, now?: Date }} [options]
 */
export async function resolveRoutePlan(query, options = {}) {
  const flightNoRaw = String(query?.flightNo ?? '').trim().toUpperCase().replace(/\s+/gu, '')
  const depIcao = String(query?.depIcao ?? '').trim().toUpperCase()
  const arrIcao = String(query?.arrIcao ?? '').trim().toUpperCase()
  const now = options.now instanceof Date && !Number.isNaN(options.now.getTime()) ? options.now : new Date()
  const nowIso = now.toISOString()
  const base = {
    ok: true,
    requested: { flightNo: flightNoRaw, depIcao, arrIcao },
    sourceLabel: ROUTE_SOURCE_LABEL,
    sourceUrl: depIcao && arrIcao ? routeAnalyzerUrl(depIcao, arrIcao) : '',
    fetchedAt: nowIso,
    threshold: ROUTE_DIFF_THRESHOLD,
    metric: ROUTE_METRIC,
    memoryKey: `${depIcao}/${arrIcao}`,
    memoryScope: ROUTE_MEMORY_SCOPE,
  }

  if (!/^[A-Z0-9]{4}$/u.test(depIcao) || !/^[A-Z0-9]{4}$/u.test(arrIcao)) {
    return {
      ...base,
      status: 'skipped',
      source: 'none',
      routes: [],
      online: { attempted: false, ok: false, error: null, matchedRecords: 0 },
      memory: memorySummary(null),
      reason: 'invalid-or-missing-airport-pair',
    }
  }

  const meta = { flightNo: flightNoRaw, depIcao, arrIcao }
  const key = routePlanKey(depIcao, arrIcao)
  let records = []
  let requestedFlightRecords = 0
  let onlineError = null
  let onlineFetchedAt = null
  let sourceUrl = base.sourceUrl
  try {
    const result = await fetchOnlineRecords({ ...meta, signal: options.signal })
    records = result.records
    requestedFlightRecords = result.requestedFlightRecords
    onlineFetchedAt = result.fetchedAt
    sourceUrl = result.url
    if (records.length === 0) {
      onlineError = '公开平台近期申报列表中没有匹配该起降机场对的航路记录'
    }
  } catch (error) {
    onlineError = cleanError(error)
  }

  const safeOnlineError = onlineError ? String(onlineError).slice(0, 300) : null
  const onlineInfo = {
    attempted: true,
    ok: records.length > 0,
    url: sourceUrl,
    fetchedAt: onlineFetchedAt,
    error: safeOnlineError,
    matchedRecords: records.length,
    requestedFlightRecords,
    scope: ROUTE_MEMORY_SCOPE,
  }

  if (records.length > 0) {
    let merged = null
    let memoryError = null
    try {
      merged = await withMemoryLock(async () => {
        const memory = await readMemory()
        const result = mergeRecords(memory, meta, records, nowIso)
        await writeMemory(memory)
        return { routes: result.entry.routes.map(routeForOutput), memory: memorySummary(memory), added: result.added, matched: result.matched }
      })
    } catch (error) {
      memoryError = error instanceof Error ? error.message : String(error)
      // Still show what we just retrieved even if the memory file could not be written.
      const transient = emptyMemory(nowIso)
      const result = mergeRecords(transient, meta, records, nowIso)
      merged = { routes: result.entry.routes.map(routeForOutput), memory: memorySummary(transient), added: result.added, matched: result.matched }
    }
    return {
      ...base,
      status: 'online',
      source: 'online',
      sourceLabel: ROUTE_SOURCE_LABEL,
      sourceUrl,
      fetchedAt: nowIso,
      routes: merged.routes,
      memory: merged.memory,
      online: onlineInfo,
      memoryError: memoryError ? String(memoryError).slice(0, 300) : null,
      added: merged.added,
      matched: merged.matched,
      reason: null,
    }
  }

  // Online was unsuccessful: use the remembered routes for this exact flight + city pair.
  let memory = null
  let memoryError = null
  try {
    memory = await withMemoryLock(() => readMemory())
  } catch (error) {
    memoryError = error instanceof Error ? error.message : String(error)
  }
  const entry = memory?.flights?.[key]
  const routes = entry && Array.isArray(entry.routes) ? sortedRoutes(entry.routes).map(routeForOutput) : []
  if (routes.length > 0) {
    return {
      ...base,
      status: 'memory',
      source: 'memory',
      sourceLabel: '本地航路记忆（memory/routes.json）',
      sourceUrl: entry.routes[0].sourceUrl || base.sourceUrl,
      fetchedAt: nowIso,
      routes,
      memory: memorySummary(memory),
      online: onlineInfo,
      memoryError: memoryError ? String(memoryError).slice(0, 300) : null,
      added: 0,
      matched: 0,
      reason: 'online-unavailable-using-memory',
    }
  }
  return {
    ...base,
    status: 'unavailable',
    source: 'none',
    sourceLabel: '本地航路记忆（memory/routes.json）',
    sourceUrl,
    fetchedAt: nowIso,
    routes: [],
    memory: memorySummary(memory),
    online: onlineInfo,
    memoryError: memoryError ? String(memoryError).slice(0, 300) : null,
    added: 0,
    matched: 0,
    reason: memoryError ? 'online-and-memory-unavailable' : 'online-unavailable-no-memory',
  }
}

function displayBeijing(value) {
  return value ? `${formatBeijing(value)} 北京时间` : '未知'
}

/**
 * Compose the human-readable route section shown in the UI and exported Markdown.
 * All remembered distinct routes are listed; the newest remembered route comes first.
 */
export function formatRoutePlanText(plan, manualRoute = '') {
  const lines = []
  const manual = String(manualRoute ?? '').trim()
  if (manual) lines.push('【人工填写航路／备注】', manual, '')
  if (!plan || plan.status === 'skipped') return lines.join('\n').trim()

  const routes = Array.isArray(plan.routes) ? plan.routes : []
  if (plan.status === 'online') {
    lines.push('【公开航路计划】在线查询成功，已写入本地航路记忆（按起降机场共享）')
  } else if (plan.status === 'memory') {
    lines.push('【记忆航路｜网络回退】公开航路在线查询未成功，已调取本地航路记忆（按起降机场共享）')
    lines.push(`在线失败原因：${plan.online?.error || '未知'}`)
  } else {
    lines.push('【公开航路计划】在线查询未成功，且本地航路记忆中该起降航线没有航路')
    lines.push(`在线失败原因：${plan.online?.error || '未知'}`)
  }
  if (plan.memoryError) lines.push(`航路记忆文件异常：${plan.memoryError}`)
  lines.push(`来源：${plan.sourceLabel || ROUTE_SOURCE_LABEL}｜查询时间：${displayBeijing(plan.fetchedAt)}（${formatUtc(plan.fetchedAt)}）`)
  if (plan.memoryKey) lines.push(`记忆键：${plan.memoryKey}（起降机场对共享，同一航线不同航班号共用）｜本次查询航班：${plan.requested?.flightNo || '未提供'}`)

  if (routes.length > 0) {
    lines.push(`该起降航线共记忆 ${routes.length} 条不同航路（按航路点序列差异达到 10% 认定为新航路，累计全部展示；最近出现的排前）`)
    lines.push('')
    routes.forEach((route, index) => {
      const flights = Array.isArray(route.observedFlightNos) && route.observedFlightNos.length ? route.observedFlightNos.join('、') : '未记录'
      lines.push(`航路 ${index + 1}／${routes.length}｜最近申报（Filed Time）：${route.lastFiledTimeLabel || '未知'}｜机型：${route.aircraft || '未知'}｜已见航班：${flights}`)
      lines.push(route.raw)
      lines.push(`航路点：${route.waypoints.join(' → ')}`)
      lines.push(`记忆：首次 ${displayBeijing(route.firstSeenAt)}，最近出现 ${displayBeijing(route.lastSeenAt)}`)
      if (index < routes.length - 1) lines.push('')
    })
    lines.push('', '说明：以上为公开平台近期申报计划，仅供航前参考，不代表本航班当日放行航路；实际以公司放行资料、最新有效 PIB 及 ATC 指令为准。')
  }
  return lines.join('\n').trim()
}

export const routeInternals = { readMemory, writeMemory, mergeRecords, emptyMemory, memorySummary }
