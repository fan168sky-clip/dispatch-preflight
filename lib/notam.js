/** Public NOTAM retrieval (notams.online), normalization, scheduling, and severity classification. */
import { fetchText } from './http.js'
import {
  MAX_NOTAM_LOCATIONS,
  MAX_NOTAMS_PER_LOCATION,
  MAX_NOTAMS_TOTAL,
  NOTAM_PUBLIC_OBFUSCATION_KEY,
  NOTAM_BASE_URL,
  NOTAM_PROVIDER,
  NOTAM_SOURCE_LABEL,
  REQUEST_TIMEOUT_MS,
} from './constants.js'
import {
  hhmmToMinutes,
  monthIndex,
  parseInstant,
  parseNotamTimestamp,
  toIso,
} from './time.js'

const DAY_MS = 24 * 60 * 60 * 1000
const LOCATION_RE = /^[A-Z0-9]{4}$/u
const SEVERITY_RANK = { red: 0, yellow: 1, green: 2 }

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function decodeEntities(text) {
  const named = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
  }
  return String(text || '').replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/giu, (match, decimal, hex, name) => {
    if (decimal) {
      const code = Number(decimal)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    if (hex) {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : match
    }
    return named[String(name).toLowerCase()] ?? match
  })
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length)
  let next = 0
  async function worker() {
    for (;;) {
      const index = next
      next += 1
      if (index >= items.length) return
      results[index] = await mapper(items[index], index)
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker())
  await Promise.all(workers)
  return results
}

/**
 * Find `var NAME = {...}` without a regex that can stop at a `}` inside a JSON string.
 * @param {string} text
 * @param {string} marker e.g. "var INITIAL ="
 */
export function extractAssignedObject(text, marker = 'var INITIAL =') {
  const markerIndex = text.indexOf(marker)
  if (markerIndex < 0) return null
  let index = markerIndex + marker.length
  while (index < text.length && /\s/u.test(text[index])) index += 1
  if (text[index] !== '{') return null
  const start = index
  let depth = 0
  let inString = false
  let escaped = false
  for (; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      if (escaped) {
        escaped = false
        continue
      }
      if (char === '\\') {
        escaped = true
        continue
      }
      if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      continue
    }
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return text.slice(start, index + 1)
    }
  }
  return null
}

/** Decode notams.online's base64 + repeating-key XOR payload. */
export function decodeNotamApiText(text) {
  try {
    const binary = Buffer.from(String(text).trim(), 'base64').toString('latin1')
    const bytes = Buffer.from(binary, 'latin1')
    const key = Buffer.from(NOTAM_PUBLIC_OBFUSCATION_KEY, 'latin1')
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] ^= key[index % key.length]
    }
    return JSON.parse(bytes.toString('utf8'))
  } catch {
    return null
  }
}

async function fetchFromPage(icao, signal) {
  const url = `${NOTAM_BASE_URL}/icao/${encodeURIComponent(icao)}`
  const response = await fetchText(url, {
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
    maxBytes: 8_000_000,
    retries: 1,
    headers: {
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    },
  })
  const initialText = extractAssignedObject(response.text)
  if (!initialText) throw new Error('页面中未找到 NOTAM 数据（INITIAL）')
  const data = JSON.parse(initialText)
  if (!data || data.success === false) throw new Error(data?.message || 'NOTAM 页面返回失败')
  if (!Array.isArray(data.notams)) throw new Error('NOTAM 页面数据格式异常')
  return {
    notams: data.notams,
    sourceMode: 'page',
    sourceUrl: url,
    fetchedAt: response.fetchedAt,
  }
}

async function fetchFromApi(icao, signal) {
  const url = `${NOTAM_BASE_URL}/api/notams.php?location=${encodeURIComponent(icao)}`
  const response = await fetchText(url, {
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
    maxBytes: 8_000_000,
    retries: 1,
    headers: {
      accept: '*/*',
      referer: `${NOTAM_BASE_URL}/icao/${encodeURIComponent(icao)}`,
    },
  })
  const data = decodeNotamApiText(response.text)
  if (!data) throw new Error('NOTAM API 响应无法解码')
  if (data.error || data.success === false) throw new Error(data.message || 'NOTAM API 返回失败')
  if (!Array.isArray(data.notams)) throw new Error('NOTAM API 数据格式异常')
  return {
    notams: data.notams,
    sourceMode: 'api',
    sourceUrl: url,
    fetchedAt: response.fetchedAt,
  }
}

async function fetchNotamLocation(icao, signal) {
  try {
    return await fetchFromPage(icao, signal)
  } catch (pageError) {
    if (signal?.aborted) throw pageError
    try {
      return await fetchFromApi(icao, signal)
    } catch (apiError) {
      if (signal?.aborted) throw apiError
      throw new Error(`页面：${messageOf(pageError)}；API：${messageOf(apiError)}`)
    }
  }
}

/** Extract ICAO fields Q/A/B/C/D/E/F/G. The field order and marker position prevent E) text from being split. */
export function parseNotamFields(raw) {
  const text = String(raw || '').replace(/\r\n?/gu, '\n')
  if (text.trim() === '') return { q: '', a: '', b: '', c: '', d: '', e: '', f: '', g: '' }
  const positions = []
  let cursor = 0
  for (const letter of ['Q', 'A', 'B', 'C', 'D', 'E', 'F', 'G']) {
    const segment = text.slice(cursor)
    const match = new RegExp(`(?:^|\\s)${letter}\\)\\s*`, 'u').exec(segment)
    if (!match) continue
    const markerOffset = match[0].lastIndexOf(`${letter})`)
    const markerStart = cursor + match.index + markerOffset
    const valueStart = cursor + match.index + match[0].length
    positions.push({ letter, markerStart, valueStart })
    cursor = valueStart
  }
  const values = {}
  for (let index = 0; index < positions.length; index += 1) {
    const current = positions[index]
    const next = positions[index + 1]
    values[current.letter] = text.slice(current.valueStart, next ? next.markerStart : text.length).trim()
  }
  return {
    q: values.Q || '',
    a: values.A || '',
    b: values.B || '',
    c: values.C || '',
    d: values.D || '',
    e: values.E || '',
    f: values.F || '',
    g: values.G || '',
  }
}

function extractFir(qLine) {
  return String(qLine || '').split('/')[0]?.trim().toUpperCase() || ''
}

function extractTimeRanges(text) {
  const ranges = []
  const regex = /(\d{4})-(\d{4})/gu
  let match
  while ((match = regex.exec(text)) !== null) {
    const start = hhmmToMinutes(match[1])
    const end = hhmmToMinutes(match[2])
    if (start === null || end === null) return null
    ranges.push({ start, end, text: match[0] })
  }
  return ranges
}

/**
 * Understand common ICAO D) schedules such as `DAILY 1200-1900` and `21 22 23 28 1400-2359`.
 * Unknown syntax is retained and reported instead of guessing.
 */
export function analyzeSchedule(dText) {
  const text = String(dText || '').replace(/\s+/gu, ' ').trim()
  if (text === '') {
    return { present: false, status: 'none', daily: false, days: [], month: null, ranges: [], text: '' }
  }
  const dailyToken = /\b(?:DAILY|DLY)\b/iu.test(text)
  const ranges = extractTimeRanges(text)
  if (!ranges || ranges.length === 0) {
    return { present: true, status: 'unknown', daily: dailyToken, days: [], month: null, ranges: [], text }
  }
  const residual = text
    .replace(/\d{4}-\d{4}/gu, ' ')
    .replace(/\b(?:DAILY|DLY)\b/giu, ' ')
    .replace(/\bON\b/giu, ' ')
    .trim()
  const tokens = residual.split(/[\s,;]+/u).filter(Boolean)
  let month = null
  const days = []
  for (const token of tokens) {
    const monthValue = monthIndex(token)
    if (monthValue !== null) {
      if (month !== null && month !== monthValue) {
        return { present: true, status: 'unknown', daily: dailyToken, days: [], month: null, ranges, text }
      }
      month = monthValue
      continue
    }
    if (/^\d{1,2}$/u.test(token)) {
      const day = Number(token)
      if (day < 1 || day > 31) {
        return { present: true, status: 'unknown', daily: dailyToken, days: [], month: null, ranges, text }
      }
      if (!days.includes(day)) days.push(day)
      continue
    }
    return { present: true, status: 'unknown', daily: dailyToken, days: [], month: null, ranges, text }
  }
  if (dailyToken || (tokens.length === 0 && month === null && days.length === 0)) {
    return { present: true, status: 'daily', daily: true, days: [], month: null, ranges, text }
  }
  if (days.length === 0) {
    return { present: true, status: 'unknown', daily: false, days: [], month: null, ranges, text }
  }
  return { present: true, status: 'specific', daily: false, days, month, ranges, text }
}

/** Does a parsed D) schedule occur during [windowStart, windowEnd]? */
export function evaluateScheduleOverlap(schedule, windowStart, windowEnd, bounds = {}) {
  const windowStartDate = parseInstant(windowStart)
  const windowEndDate = parseInstant(windowEnd)
  if (!windowStartDate || !windowEndDate) return null
  if (!schedule || schedule.status === 'none' || schedule.status === 'unknown') return null
  const firstDay = Date.UTC(windowStartDate.getUTCFullYear(), windowStartDate.getUTCMonth(), windowStartDate.getUTCDate())
  const lastDay = Date.UTC(windowEndDate.getUTCFullYear(), windowEndDate.getUTCMonth(), windowEndDate.getUTCDate())
  if ((lastDay - firstDay) / DAY_MS > 400) return null
  const boundaryStart = parseInstant(bounds.start)
  const boundaryEnd = parseInstant(bounds.end)
  const windowStartMs = windowStartDate.getTime()
  const windowEndMs = windowEndDate.getTime()
  for (let dayMs = firstDay - DAY_MS; dayMs <= lastDay + DAY_MS; dayMs += DAY_MS) {
    const day = new Date(dayMs)
    if (schedule.month !== null && day.getUTCMonth() !== schedule.month) continue
    if (schedule.days.length > 0 && !schedule.days.includes(day.getUTCDate())) continue
    for (const range of schedule.ranges) {
      const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), Math.floor(range.start / 60), range.start % 60))
      let end = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), Math.floor(range.end / 60), range.end % 60))
      if (range.end <= range.start) end = new Date(end.getTime() + DAY_MS)
      if (boundaryStart && end.getTime() <= boundaryStart.getTime()) continue
      if (boundaryEnd && start.getTime() >= boundaryEnd.getTime()) continue
      if (start.getTime() < windowEndMs && end.getTime() > windowStartMs) return true
    }
  }
  return false
}

function overlapsWindow(start, end, windowStart, windowEnd) {
  const windowStartMs = windowStart.getTime()
  const windowEndMs = windowEnd.getTime()
  if (!start && !end) return true
  if (start && start.getTime() >= windowEndMs) return false
  if (end && end.getTime() <= windowStartMs) return false
  return true
}

const CLOSURE_RE = /\b(?:CLSD|CLOSED|U\/S|UNSERVICEABLE|UNAVAILABLE|OUT\s+OF\s+SERVICE|INOP|NOT\s+AVBL|NOT\s+AVAILABLE|NOT\s+AUTHORIZED|NOT\s+AUTH|NOT\s+TO\s+STD|NOT\s+TO\s+STANDARD|PROHIBITED)\b/iu
const WARNING_RE = /\b(?:UAS|DRONE|RESTRICTED|DANGER|MILITARY|MIL|TFR|AIRSPACE|SEARCHLIGHT|FIREWORKS|PARACHUT\w*|AIR\s+DISPLAY|AEROBATIC|OBST|CRANE|TOWER|MAST|CONSTRUCTION|WIP|WORK\s+IN\s+PROGRESS|MAINT\w*|LIMITED|LTD|TEMPORARY|TEMPO|CAT\s*II|CAT\s*III|PAPI|GLIDEPATH|GLIDE\s+PATH|DISPLACED|THRESHOLD|APPROACH|APCH|SID|STAR|RNAV|RNP|GNSS|GPS|BIRD|WILDLIFE)\b/iu

/** The qcode's prose is more reliable than raw E) text for "erected" vs. "closed". */
function severityFromQcode(qcode) {
  const text = String(qcode || '').toUpperCase()
  if (text === '') return null
  if (/\b(?:CLOSED|UNSERVICEABLE|WITHDRAWN|NOT\s+AVAILABLE|NOT\s+AUTHORIZED|PROHIBITED|OUT\s+OF\s+SERVICE|INOP|UNAVAILABLE)\b/u.test(text)) return 'red'
  if (/\b(?:LIMITED|RESTRICTED|WORK\s+IN\s+PROGRESS|WIP|ERECTED|WILL\s+TAKE\s+PLACE|CHANGED|AMENDED|REVISED|INCREASE[DS]?|DECREASE[DS]?|DOWNGRADED|CHANGE|MOVED|ESTABLISHED)\b/u.test(text)) return 'yellow'
  return null
}

const AMENDMENT_RE = /\b(?:AMENDMENT|AMENDED|CHG|CHANGE\s+OF\s+OPERATING|CHANGED|INCREASED\s+TO|DECREASED\s+TO)\b/iu

const CATEGORY_RULES = [
  ['runway', /\b(?:RWY|RUNWAY)\b/iu],
  ['taxiway', /\b(?:TWY|TAXIWAY)\b/iu],
  ['navaid', /\b(?:ILS|VOR|NDB|DME|LOC|LOCALIZER|GLIDEPATH|GLIDE\s+PATH|PAPI|RNAV|RNP|GNSS|GPS)\b/iu],
  ['lighting', /\b(?:LGT|LGTS|LIGHT|LIGHTS|LIGHTING|ALS|PAPI)\b/iu],
  ['approach', /\b(?:APPROACH|APCH|SID|STAR|CAT\s*II|CAT\s*III)\b/iu],
  ['services', /\b(?:FIRE|FUEL|DE-?ICE|DEICING|ATS|ATIS|CUSTOMS|IMMIGRATION|SECURITY)\b/iu],
  ['airspace', /\b(?:UAS|DRONE|RESTRICTED|DANGER|MILITARY|MIL|TFR|AIRSPACE|SEARCHLIGHT|FIREWORKS|PARACHUT\w*|AIR\s+DISPLAY|AEROBATIC)\b/iu],
  ['obstacle', /\b(?:OBST|CRANE|TOWER|MAST)\b/iu],
]

export function classifyNotam(raw, qcode = '') {
  const text = `${String(raw || '')}\n${String(qcode || '')}`
  const closure = CLOSURE_RE.test(text)
  const warning = WARNING_RE.test(text)
  const textSeverity = closure ? 'red' : warning ? 'yellow' : 'green'
  let severity = severityFromQcode(qcode) ?? textSeverity
  // Domestic-format approach amendments often mention conditional "INOP" notes;
  // those notes do not make the amended procedure itself unavailable.
  if (!qcode && AMENDMENT_RE.test(raw)) severity = 'yellow'
  const categories = []
  for (const [name, regex] of CATEGORY_RULES) {
    if (regex.test(text)) categories.push(name)
  }
  if (categories.length === 0) categories.push('other')
  return {
    severity,
    categories,
    driver: severity === 'red' ? 'closure' : severity === 'yellow' ? 'restriction' : 'information',
  }
}

function normalizeNotam(rawItem, location, meta, windowStart, windowEnd) {
  if (!rawItem || typeof rawItem !== 'object') return null
  const raw = decodeEntities(rawItem.text || rawItem.icaoMessage || rawItem.traditionalMessage || '')
  const fields = parseNotamFields(raw)
  const qcode = decodeEntities(String(rawItem.qcode || fields.q || ''))
  const fir = extractFir(fields.q)
  const parsedB = parseNotamTimestamp(fields.b)
  const parsedC = parseNotamTimestamp(fields.c)
  const startFromPayload = Number(rawItem.startTs)
  const endFromPayload = Number(rawItem.endTs)
  const start = Number.isFinite(startFromPayload) && startFromPayload > 0
    ? new Date(startFromPayload * 1000)
    : parsedB.date
  let end = Number.isFinite(endFromPayload) && endFromPayload > 0
    ? new Date(endFromPayload * 1000)
    : parsedC.date
  const permanent = rawItem.perm === true || parsedC.permanent
  if (permanent) end = null

  const schedule = analyzeSchedule(fields.d)
  const base = classifyNotam(raw, qcode)
  // qcode-less domestic amendments are restrictions, not full closures.
  const baseOverlap = overlapsWindow(start, end, windowStart, windowEnd)
  let scheduleOverlap = null
  let keep = baseOverlap
  let excludedReason = baseOverlap ? null : 'outside-window'
  if (keep && schedule.present) {
    if (schedule.status === 'unknown') {
      scheduleOverlap = null
    } else {
      scheduleOverlap = evaluateScheduleOverlap(schedule, windowStart, windowEnd, { start, end })
    }
    if (scheduleOverlap === false) {
      keep = false
      excludedReason = 'outside-schedule'
    }
  }
  let severity = base.severity
  let timeStatus = 'continuous'
  if (schedule.present) {
    timeStatus = 'time-limited'
    if (schedule.status === 'unknown' || scheduleOverlap === null) {
      if (severity === 'red') severity = 'yellow'
    }
  }
  const unknownSchedule = keep && schedule.present && (schedule.status === 'unknown' || scheduleOverlap === null)
  const issuedAt = toIso(parseInstant(rawItem.created))
  const label = String(rawItem.number || rawItem.id || `${location}-${start ? start.getTime() : 'unknown'}`).trim()
  const summary = fields.e || decodeEntities(rawItem.plain) || raw
  const item = {
    key: `${location}:${label}:${start ? start.getTime() : ''}`,
    id: label,
    location,
    fir,
    issuedAt,
    startUtc: toIso(start),
    endUtc: toIso(end),
    permanent,
    severity,
    baseSeverity: base.severity,
    driver: base.driver,
    categories: base.categories,
    summary,
    plain: typeof rawItem.plain === 'string' ? decodeEntities(rawItem.plain) : '',
    description: fields.e,
    qcode,
    raw,
    scheduleText: fields.d,
    scheduleStatus: schedule.status,
    scheduleDaily: schedule.daily,
    scheduleDays: schedule.days,
    scheduleMonth: schedule.month,
    scheduleOverlap,
    scheduleUnknown: unknownSchedule,
    timeStatus,
    source: NOTAM_PROVIDER,
    sourceLabel: NOTAM_SOURCE_LABEL,
    sourceMode: meta.sourceMode,
    sourceUrl: meta.sourceUrl,
    fetchedAt: meta.fetchedAt,
  }
  return { fir, keep, excludedReason, item }
}

function latestIso(values) {
  let best = null
  let bestTime = -Infinity
  for (const value of values) {
    const date = parseInstant(value)
    if (!date) continue
    if (date.getTime() > bestTime) {
      bestTime = date.getTime()
      best = date.toISOString()
    }
  }
  return best
}

/**
 * Fetch NOTAMs for each location and keep those that affect the flight window.
 * A missing flight window is supplied by the caller; this function never guesses one.
 */
export async function fetchNotams(locations, options = {}) {
  const uniqueLocations = []
  for (const raw of locations || []) {
    const location = String(raw || '').trim().toUpperCase()
    if (!LOCATION_RE.test(location)) throw new Error(`无效的 NOTAM 查询位置：${raw}`)
    if (!uniqueLocations.includes(location)) uniqueLocations.push(location)
  }
  if (uniqueLocations.length > MAX_NOTAM_LOCATIONS) {
    throw new Error(`NOTAM 查询位置最多 ${MAX_NOTAM_LOCATIONS} 个`)
  }
  if (uniqueLocations.length === 0) {
    return {
      provider: NOTAM_PROVIDER,
      sourceLabel: NOTAM_SOURCE_LABEL,
      locations: [],
      items: [],
      counts: { red: 0, yellow: 0, green: 0, total: 0 },
      displayed: 0,
      truncated: false,
      excludedOutsideWindow: 0,
      excludedBySchedule: 0,
      locationStatuses: [],
      errors: [],
      firs: [],
      hasChinese: false,
      fetchedAt: null,
    }
  }
  const windowStart = parseInstant(options.windowStart)
  const windowEnd = parseInstant(options.windowEnd)
  if (!windowStart || !windowEnd) throw new Error('NOTAM 查询需要有效的航班时段')

  const perLocation = await mapLimit(uniqueLocations, 2, async (location) => {
    try {
      const data = await fetchNotamLocation(location, options.signal)
      const kept = []
      let excludedOutsideWindow = 0
      let excludedBySchedule = 0
      let unknownScheduleCount = 0
      let hasChinese = false
      const firs = new Set()
      for (const rawItem of data.notams) {
        const normalized = normalizeNotam(rawItem, location, data, windowStart, windowEnd)
        if (!normalized) continue
        if (normalized.fir) firs.add(normalized.fir)
        if (!normalized.keep) {
          if (normalized.excludedReason === 'outside-schedule') excludedBySchedule += 1
          else excludedOutsideWindow += 1
          continue
        }
        if (normalized.item.scheduleUnknown) unknownScheduleCount += 1
        if (/[\u3400-\u9fff]/u.test(normalized.item.raw)) hasChinese = true
        kept.push(normalized.item)
      }
      kept.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
        || String(a.startUtc || '').localeCompare(String(b.startUtc || ''))
        || a.id.localeCompare(b.id))
      return {
        location,
        ok: true,
        data,
        kept,
        excludedOutsideWindow,
        excludedBySchedule,
        unknownScheduleCount,
        hasChinese,
        firs: [...firs].sort(),
      }
    } catch (error) {
      if (options.signal?.aborted) throw error
      return {
        location,
        ok: false,
        kept: [],
        error: messageOf(error),
        excludedOutsideWindow: 0,
        excludedBySchedule: 0,
        unknownScheduleCount: 0,
        hasChinese: false,
        firs: [],
      }
    }
  })

  const counts = { red: 0, yellow: 0, green: 0, total: 0 }
  const locationStatuses = []
  const errors = []
  const firs = new Set()
  let excludedOutsideWindow = 0
  let excludedBySchedule = 0
  let unknownScheduleCount = 0
  let hasChinese = false
  let displayedItems = []
  for (const entry of perLocation) {
    if (!entry.ok) {
      errors.push({ location: entry.location, message: entry.error })
      locationStatuses.push({
        location: entry.location,
        ok: false,
        fetched: null,
        kept: 0,
        error: entry.error,
      })
      continue
    }
    for (const fir of entry.firs) firs.add(fir)
    excludedOutsideWindow += entry.excludedOutsideWindow
    excludedBySchedule += entry.excludedBySchedule
    unknownScheduleCount += entry.unknownScheduleCount
    hasChinese = hasChinese || entry.hasChinese
    for (const item of entry.kept) {
      counts[item.severity] += 1
      counts.total += 1
    }
    const limited = entry.kept.slice(0, MAX_NOTAMS_PER_LOCATION)
    displayedItems.push(...limited)
    locationStatuses.push({
      location: entry.location,
      ok: true,
      fetched: entry.data.notams.length,
      kept: entry.kept.length,
      sourceMode: entry.data.sourceMode,
      sourceUrl: entry.data.sourceUrl,
      fetchedAt: entry.data.fetchedAt,
    })
  }
  const truncated = counts.total > displayedItems.length
  if (displayedItems.length > MAX_NOTAMS_TOTAL) {
    displayedItems = displayedItems.slice(0, MAX_NOTAMS_TOTAL)
  }
  return {
    provider: NOTAM_PROVIDER,
    sourceLabel: NOTAM_SOURCE_LABEL,
    locations: uniqueLocations,
    items: displayedItems,
    counts,
    displayed: displayedItems.length,
    truncated: truncated || counts.total > displayedItems.length,
    excludedOutsideWindow,
    excludedBySchedule,
    unknownScheduleCount,
    locationStatuses,
    errors,
    firs: [...firs].sort(),
    hasChinese,
    fetchedAt: latestIso(locationStatuses.filter(status => status.ok).map(status => status.fetchedAt)),
  }
}
