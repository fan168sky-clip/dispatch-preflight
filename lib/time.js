/** UTC, Beijing, and aviation timestamp helpers. All conversions are deterministic and timezone-aware. */

const BEIJING = 'Asia/Shanghai'
const formatterCache = new Map()

function pad2(value) {
  return String(value).padStart(2, '0')
}

function formatterFor(timeZone, withSeconds) {
  const key = `${timeZone}|${withSeconds ? 's' : 'm'}`
  let formatter = formatterCache.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: withSeconds ? '2-digit' : undefined,
      hourCycle: 'h23',
    })
    formatterCache.set(key, formatter)
  }
  return formatter
}

function partsInZone(date, timeZone, withSeconds = false) {
  const parts = formatterFor(timeZone, withSeconds).formatToParts(date)
  const result = {}
  for (const part of parts) {
    if (part.type !== 'literal') result[part.type] = part.value
  }
  return result
}

/** Parse an ISO-like timestamp. Timestamps without an offset are treated as UTC, not machine-local time. */
export function parseInstant(value) {
  if (value == null || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value.getTime())
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  if (typeof value !== 'string') return null
  let text = value.trim()
  if (text === '') return null
  if (/^\d{4}-\d{2}-\d{2}$/u.test(text)) text += 'T00:00:00Z'
  else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/u.test(text)) text = `${text.replace(' ', 'T')}:00Z`
  else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/u.test(text)) text = `${text.replace(' ', 'T')}Z`
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

export function toIso(value) {
  const date = parseInstant(value)
  return date ? date.toISOString() : null
}

export function formatUtc(value, { seconds = false } = {}) {
  const date = parseInstant(value)
  if (!date) return ''
  const p = partsInZone(date, 'UTC', seconds)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}${seconds ? `:${p.second}` : ''}Z`
}

export function formatBeijing(value, { seconds = false } = {}) {
  const date = parseInstant(value)
  if (!date) return ''
  const p = partsInZone(date, BEIJING, seconds)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}${seconds ? `:${p.second}` : ''}`
}

export function dateInZone(value, timeZone = BEIJING) {
  const date = parseInstant(value)
  if (!date) return ''
  const p = partsInZone(date, timeZone, false)
  return `${p.year}-${p.month}-${p.day}`
}

export function dateInBeijing(value) {
  return dateInZone(value, BEIJING)
}

/** Format with UTC first (for most notices) plus an explicit zone name in Chinese reports. */
export function formatUtcLabel(value) {
  const text = formatUtc(value)
  return text ? `${text}` : ''
}

/** 4-digit HHMM -> minutes since midnight; invalid values return null. */
export function hhmmToMinutes(value) {
  if (!/^\d{4}$/u.test(String(value))) return null
  const hh = Number(String(value).slice(0, 2))
  const mm = Number(String(value).slice(2, 4))
  if ((hh === 24 && mm === 0) || (hh >= 0 && hh <= 23 && mm <= 59)) return hh * 60 + mm
  return null
}

const MONTHS = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
}

export function monthIndex(name) {
  return MONTHS[String(name).toUpperCase()] ?? null
}

/** Parse a NOTAM B/C field value (YYMMDDHHMM, or PERM for C). */
export function parseNotamTimestamp(value) {
  const text = String(value ?? '').trim().toUpperCase()
  if (text === 'PERM') return { permanent: true, date: null }
  const match = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/u.exec(text)
  if (!match) return { permanent: false, date: null }
  const [, yy, mm, dd, hh, mi] = match
  const date = new Date(Date.UTC(2000 + Number(yy), Number(mm) - 1, Number(dd), Number(hh), Number(mi)))
  return Number.isNaN(date.getTime()) ? { permanent: false, date: null } : { permanent: false, date }
}

/**
 * Resolve a day-of-month + UTC clock time to the occurrence nearest `reference`.
 * METAR/TAF stamps omit the month; this keeps a report near its fetch time.
 */
export function resolveDayTime(day, hh, mm, reference = new Date()) {
  const ref = parseInstant(reference) || new Date()
  const dd = Number(day)
  const h = Number(hh)
  const m = Number(mm)
  if (!Number.isInteger(dd) || dd < 1 || dd > 31 || h < 0 || h > 23 || m < 0 || m > 59) return null
  let best = null
  for (const monthDelta of [-1, 0, 1]) {
    const candidate = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + monthDelta, dd, h, m))
    if (candidate.getUTCDate() !== dd) continue
    if (best === null || Math.abs(candidate.getTime() - ref.getTime()) < Math.abs(best.getTime() - ref.getTime())) {
      best = candidate
    }
  }
  return best
}

/** Parse DDMM/DDMM-style TAF validity into UTC dates. */
export function parseTafValidity(period, reference) {
  const match = /^(\d{2})(\d{2})\/(\d{2})(\d{2})$/u.exec(String(period || '').trim())
  if (!match) return { from: null, to: null }
  const [, sd, sh, ed, eh] = match
  const ref = parseInstant(reference) || new Date()
  const from = resolveDayTime(Number(sd), Number(sh), 0, ref)
  if (!from) return { from: null, to: null }
  let to = resolveDayTime(Number(ed), Number(eh), 0, from)
  if (to && to.getTime() <= from.getTime()) {
    to = resolveDayTime(Number(ed), Number(eh), 0, new Date(from.getTime() + 24 * 60 * 60 * 1000))
  }
  if (to && to.getTime() <= from.getTime()) to = new Date(to.getTime() + 24 * 60 * 60 * 1000)
  return { from, to }
}

export function formatFileStamp(value = new Date()) {
  const date = parseInstant(value) || new Date()
  const p = partsInZone(date, BEIJING, true)
  return `${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}`
}

export { BEIJING, pad2 }
