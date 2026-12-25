/** Validation and normalization for the single flight input shared by the UI and agent tool. */
import { DEFAULT_AIRCRAFT, MAX_AIRPORTS, MAX_FIR_CODES, MAX_NOTAM_LOCATIONS } from './constants.js'
import { dateInBeijing, parseInstant, toIso } from './time.js'

export class PreflightError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {number} [status]
   */
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'PreflightError'
    this.code = code
    this.status = status
  }
}

const ICAO_RE = /^[A-Z0-9]{4}$/u
const FIR_RE = /^[A-Z0-9]{4}$/u

function cleanText(value, maxLength) {
  if (value == null) return ''
  return String(value).replace(/\u0000/gu, '').trim().slice(0, maxLength)
}

function cleanIcao(value, field) {
  const code = cleanText(value, 16).toUpperCase()
  if (code === '') return ''
  if (!ICAO_RE.test(code)) {
    throw new PreflightError('invalid-icao', `${field} 必须是 4 位 ICAO 代码，收到：${code}`)
  }
  return code
}

function listFrom(value) {
  if (Array.isArray(value)) return value.flatMap(item => listFrom(item))
  if (value == null) return []
  return String(value).split(/[\s,;，；/]+/u).map(item => item.trim()).filter(Boolean)
}

function uniqueCodes(values, validator, field, max) {
  const result = []
  const seen = new Set()
  for (const raw of values) {
    const value = cleanText(raw, 16).toUpperCase()
    if (value === '') continue
    if (!validator.test(value)) {
      throw new PreflightError('invalid-code', `${field} 包含无效代码：${value}`)
    }
    if (seen.has(value)) continue
    seen.add(value)
    result.push(value)
    if (result.length > max) throw new PreflightError('too-many-codes', `${field} 最多允许 ${max} 个代码`)
  }
  return result
}

function normalizeDate(value) {
  const text = cleanText(value, 16)
  if (text === '') return ''
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(text)) {
    throw new PreflightError('invalid-date', `航班日期必须为 YYYY-MM-DD，收到：${text}`)
  }
  const date = parseInstant(`${text}T00:00:00Z`)
  if (!date) throw new PreflightError('invalid-date', `航班日期无效：${text}`)
  return text
}

/**
 * Normalize the public flight input. Missing ETD/ETA are allowed together and mean "current time";
 * supplying only one of them is rejected because a partial window silently changes NOTAM filtering.
 */
export function normalizeInput(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const depIcao = cleanIcao(source.depIcao ?? source.dep, '起飞机场')
  const arrIcao = cleanIcao(source.arrIcao ?? source.arr, '到达机场')
  if (!depIcao) throw new PreflightError('missing-dep', '请填写起飞机场 ICAO 代码')
  if (!arrIcao) throw new PreflightError('missing-arr', '请填写到达机场 ICAO 代码')

  const altnDest = uniqueCodes(
    listFrom(source.altnDest ?? source.altnDestination),
    ICAO_RE,
    '目的地备降场',
    MAX_AIRPORTS,
  )
  const altnEnroute = uniqueCodes(
    listFrom(source.altnEnroute),
    ICAO_RE,
    '航路备降场',
    MAX_AIRPORTS,
  )

  const airports = []
  const seenAirports = new Set()
  const addAirport = (icao, role) => {
    if (!icao || seenAirports.has(icao)) return
    seenAirports.add(icao)
    airports.push({ icao, role })
  }
  addAirport(depIcao, 'dep')
  addAirport(arrIcao, 'arr')
  for (const icao of altnDest) addAirport(icao, 'altnDest')
  for (const icao of altnEnroute) addAirport(icao, 'altnEnroute')
  if (airports.length > MAX_AIRPORTS) {
    throw new PreflightError('too-many-airports', `起降场、备降场合计最多 ${MAX_AIRPORTS} 个`)
  }
  if (airports.length > MAX_NOTAM_LOCATIONS) {
    throw new PreflightError('too-many-notam-locations', `NOTAM 查询位置最多 ${MAX_NOTAM_LOCATIONS} 个`)
  }

  const etdValue = source.etdUtc ?? source.etd
  const etaValue = source.etaUtc ?? source.eta
  const hasEtd = etdValue != null && String(etdValue).trim() !== ''
  const hasEta = etaValue != null && String(etaValue).trim() !== ''
  if (hasEtd !== hasEta) {
    throw new PreflightError('partial-window', '起飞和到达 UTC 时间需要同时填写，或同时留空（留空按当前时段筛选）')
  }
  const etd = hasEtd ? parseInstant(etdValue) : null
  const eta = hasEta ? parseInstant(etaValue) : null
  if (hasEtd && !etd) throw new PreflightError('invalid-time', '起飞 UTC 时间格式无效')
  if (hasEta && !eta) throw new PreflightError('invalid-time', '到达 UTC 时间格式无效')
  if (etd && eta && eta.getTime() <= etd.getTime()) {
    throw new PreflightError('invalid-window', '到达 UTC 时间必须晚于起飞 UTC 时间')
  }

  const now = new Date()
  const windowStart = etd || now
  const windowEnd = eta || new Date(now.getTime() + 60 * 60 * 1000)
  const windowSource = etd && eta ? 'flight' : 'now'

  const firCodes = uniqueCodes(
    listFrom(source.firCodes ?? source.firChain),
    FIR_RE,
    '情报区代码',
    MAX_FIR_CODES,
  )

  const date = normalizeDate(source.date) || dateInBeijing(etd || now)

  return {
    flightNo: cleanText(source.flightNo, 16).toUpperCase().replace(/\s+/gu, ''),
    date,
    aircraft: cleanText(source.aircraft, 32) || DEFAULT_AIRCRAFT,
    tail: cleanText(source.tail, 16),
    depIcao,
    arrIcao,
    altnDest,
    altnEnroute,
    airports,
    etdUtc: toIso(etd),
    etaUtc: toIso(eta),
    firCodes,
    route: cleanText(source.route ?? source.routeStr, 8_000),
    routeDesc: cleanText(source.routeDesc, 2_000),
    windowStart: toIso(windowStart),
    windowEnd: toIso(windowEnd),
    windowSource,
    generatedAt: now.toISOString(),
  }
}
