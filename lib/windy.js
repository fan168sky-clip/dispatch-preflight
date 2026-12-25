/**
 * Windy weather-map screenshots for the weather section.
 *
 * For each configured layer this captures two images — the nearest 3-hour Windy forecast step
 * to ETD and to ETA — bakes the flight-plan route polyline (through the remembered waypoints)
 * over the map, and crops the screenshot horizontally to the route's longitude span. Screenshots
 * are written under windy/ and served by the plugin HTTP route; a short TTL cache avoids
 * re-capturing on every refresh. Capturing needs a local Chrome/Edge binary.
 */
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { fetchAirportCoordinates } from './city-forecast.js'
import { parseInstant } from './time.js'

export const WINDY_PROVIDER = 'windy.com'
export const WINDY_SOURCE_LABEL = 'Windy 天气图'

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url))
export const WINDY_DIR = path.resolve(MODULE_DIR, '..', 'windy')
const WAYPOINT_CACHE_FILE = path.resolve(MODULE_DIR, '..', 'memory', 'waypoints.json')
const WINDY_BASE = 'https://www.windy.com'
const OPENNAV_BASE = 'https://opennav.com/waypoint/'
const VIEW_WIDTH = 1280
const VIEW_HEIGHT = 800
const CAPTURE_TTL_MS = 2 * 60 * 60 * 1000
const CAPTURE_TIMEOUT_MS = 45_000
const CAPTURE_CONCURRENCY = 2
const WAYPOINT_TIMEOUT_MS = 8_000
const MIN_CROP_WIDTH = 260
const CROP_MARGIN = 55

export const WINDY_LAYERS = [
  { key: 'rainthunder', overlay: 'thunder', level: 'surface' },
  { key: 'flightdangers', overlay: 'flightDangers', level: '250h' },
  { key: 'cat', overlay: 'turbulence', level: '300h-150h' },
]

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean)

function findChrome() {
  return CHROME_CANDIDATES.find(candidate => existsSync(candidate)) || null
}

function cleanPart(value, fallback) {
  const cleaned = String(value ?? '').replace(/[^A-Za-z0-9_-]+/gu, '_').replace(/^_+|_+$/gu, '')
  return cleaned || fallback
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function nearestForecastStep(value) {
  const instant = parseInstant(value)
  if (!instant) return null
  const totalMinutes = instant.getUTCHours() * 60 + instant.getUTCMinutes()
  const stepMinutes = Math.round(totalMinutes / 180) * 180
  const base = Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth(), instant.getUTCDate())
  return new Date(base + stepMinutes * 60_000)
}

function forecastTimeToken(step) {
  const year = String(step.getUTCFullYear()).padStart(4, '0')
  const month = String(step.getUTCMonth() + 1).padStart(2, '0')
  const day = String(step.getUTCDate()).padStart(2, '0')
  const hour = String(step.getUTCHours()).padStart(2, '0')
  return `${year}-${month}-${day}-${hour}`
}

function windyUrl(layer, step, centerLat, centerLon, zoom) {
  return `${WINDY_BASE}/?${layer.overlay},${layer.level},${forecastTimeToken(step)},${centerLat},${centerLon},${zoom}`
}

function zoomForRoute(dep, arr) {
  const latSpan = Math.abs(dep.lat - arr.lat)
  let lonSpan = Math.abs(dep.lon - arr.lon)
  if (lonSpan > 180) lonSpan = 360 - lonSpan
  const span = Math.max(latSpan, lonSpan, 1)
  return clamp(Math.floor(Math.log2((360 / span) * 0.85)), 3, 8)
}

function routeCenter(dep, arr) {
  let lon = (dep.lon + arr.lon) / 2
  if (Math.abs(dep.lon - arr.lon) > 180) {
    const a = dep.lon < 0 ? dep.lon + 360 : dep.lon
    const b = arr.lon < 0 ? arr.lon + 360 : arr.lon
    lon = (a + b) / 2
    if (lon > 180) lon -= 360
  }
  return { lat: (dep.lat + arr.lat) / 2, lon }
}

function greatCirclePoints(dep, arr, segments = 80) {
  const toRad = Math.PI / 180
  const toDeg = 180 / Math.PI
  const lat1 = dep.lat * toRad
  const lon1 = dep.lon * toRad
  const lat2 = arr.lat * toRad
  const lon2 = arr.lon * toRad
  const delta = 2 * Math.asin(Math.sqrt(
    Math.sin((lat2 - lat1) / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2,
  ))
  const points = []
  for (let index = 0; index <= segments; index += 1) {
    const f = index / segments
    if (delta === 0) {
      points.push({ lat: dep.lat, lon: dep.lon })
      continue
    }
    const a = Math.sin((1 - f) * delta) / Math.sin(delta)
    const b = Math.sin(f * delta) / Math.sin(delta)
    const x = a * Math.cos(lat1) * Math.cos(lon1) + b * Math.cos(lat2) * Math.cos(lon2)
    const y = a * Math.cos(lat1) * Math.sin(lon1) + b * Math.cos(lat2) * Math.sin(lon2)
    const z = a * Math.sin(lat1) + b * Math.sin(lat2)
    points.push({ lat: Math.atan2(z, Math.sqrt(x * x + y * y)) * toDeg, lon: Math.atan2(y, x) * toDeg })
  }
  return points
}

function project(lat, lon, center, zoom) {
  const worldSize = 256 * (2 ** zoom)
  const x = (lon + 180) / 360 * worldSize
  const latRad = lat * Math.PI / 180
  const mercatorY = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * worldSize
  const centerX = (center.lon + 180) / 360 * worldSize
  const centerLatRad = center.lat * Math.PI / 180
  const centerY = (1 - Math.log(Math.tan(centerLatRad) + 1 / Math.cos(centerLatRad)) / Math.PI) / 2 * worldSize
  let px = x - centerX
  let py = mercatorY - centerY
  if (px > worldSize / 2) px -= worldSize
  if (px < -worldSize / 2) px += worldSize
  return { x: VIEW_WIDTH / 2 + px, y: VIEW_HEIGHT / 2 + py }
}

function decodeHtmlEntities(text) {
  return String(text ?? '')
    .replace(/&deg;/giu, '°')
    .replace(/&quot;/giu, '"')
    .replace(/&#39;|&apos;/giu, "'")
    .replace(/&nbsp;/giu, ' ')
    .replace(/&amp;/giu, '&')
}

function dmsToDecimal(degrees, minutes, seconds, hemisphere) {
  let value = degrees + minutes / 60 + seconds / 3600
  if (hemisphere === 'S' || hemisphere === 'W') value = -value
  return value
}

/** Parse both OpenNav coordinate styles: compact `185906N` and symbol `37° 10' 6.00" S`. */
function parseDms(raw, axis) {
  const text = decodeHtmlEntities(raw).trim().toUpperCase().replace(/\u00B0/gu, '°')
  if (!text) return null
  const compact = /^(\d{1,3})(\d{2})(\d{2})([NSEW])$/u.exec(text)
  if (compact) {
    return dmsToDecimal(Number(compact[1]), Number(compact[2]), Number(compact[3]), compact[4])
  }
  const symbol = /^(\d{1,3})°\s*(\d{1,2})'\s*([\d.]+)"?\s*([NSEW])$/u.exec(text)
  if (symbol) {
    return dmsToDecimal(Number(symbol[1]), Number(symbol[2]), Number(symbol[3]), symbol[4])
  }
  return null
}

async function loadWaypointCache() {
  try {
    const parsed = JSON.parse(await readFile(WAYPOINT_CACHE_FILE, 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

async function saveWaypointCache(cache) {
  await mkdir(path.dirname(WAYPOINT_CACHE_FILE), { recursive: true })
  await writeFile(WAYPOINT_CACHE_FILE, `${JSON.stringify(cache, null, 2)}\n`, 'utf8')
}

/** Resolve waypoint names to {lat,lon} via OpenNav, caching results in memory/waypoints.json. */
export async function resolveWaypointCoordinates(names, signal) {
  const cache = await loadWaypointCache()
  const result = new Map()
  const pending = [...new Set((names || []).map(name => String(name).toUpperCase()).filter(Boolean))]
  let changed = false
  for (const name of pending) {
    const cached = cache[name]
    if (cached && Number.isFinite(Number(cached.lat)) && Number.isFinite(Number(cached.lon))) {
      result.set(name, { lat: Number(cached.lat), lon: Number(cached.lon) })
      continue
    }
    if (signal?.aborted) break
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), WAYPOINT_TIMEOUT_MS)
      const onAbort = () => controller.abort()
      if (signal) signal.addEventListener('abort', onAbort, { once: true })
      let response
      try {
        response = await fetch(`${OPENNAV_BASE}${encodeURIComponent(name)}`, {
          headers: { 'user-agent': 'Mozilla/5.0' },
          signal: controller.signal,
        })
      } finally {
        clearTimeout(timer)
        if (signal) signal.removeEventListener('abort', onAbort)
      }
      if (!response.ok) continue
      const text = await response.text()
      const latRaw = (text.match(/Latitude<\/td><td class="text-darkgray">([^<]+)<\/td>/u) || [])[1]
      const lonRaw = (text.match(/Longitude<\/td><td class="text-darkgray">([^<]+)<\/td>/u) || [])[1]
      const lat = parseDms(latRaw, 'lat')
      const lon = parseDms(lonRaw, 'lon')
      if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue
      const value = { lat, lon }
      cache[name] = value
      result.set(name, value)
      changed = true
    } catch {
      // Waypoint resolution is best-effort; unresolved points are skipped.
    }
  }
  if (changed) await saveWaypointCache(cache).catch(() => {})
  return result
}

function buildRoutePoints(dep, arr, resolved, routeWaypoints) {
  const ordered = []
  for (const name of routeWaypoints || []) {
    const point = resolved.get(String(name).toUpperCase())
    if (point) ordered.push({ lat: point.lat, lon: point.lon })
  }
  if (ordered.length === 0) {
    return { points: greatCirclePoints(dep, arr), resolvedCount: 0 }
  }
  return {
    points: [{ lat: dep.lat, lon: dep.lon }, ...ordered, { lat: arr.lat, lon: arr.lon }],
    resolvedCount: ordered.length,
  }
}

function projectPoints(points, center, zoom) {
  return points.map(point => project(point.lat, point.lon, center, zoom))
}

function horizontalCrop(pixels) {
  const xs = pixels.map(point => point.x)
  const rawMin = Math.min(...xs)
  const rawMax = Math.max(...xs)
  let minX = rawMin - CROP_MARGIN
  let maxX = rawMax + CROP_MARGIN
  if (maxX - minX < MIN_CROP_WIDTH) {
    const mid = (rawMin + rawMax) / 2
    minX = mid - MIN_CROP_WIDTH / 2
    maxX = mid + MIN_CROP_WIDTH / 2
  }
  const x0 = clamp(Math.floor(minX), 0, VIEW_WIDTH)
  const x1 = clamp(Math.ceil(maxX), 0, VIEW_WIDTH)
  const cropWidth = Math.max(x1 - x0, 1)
  return { x0, cropWidth }
}

async function writeOverlayHtml(htmlFile, rawName, pixels, depPx, arrPx, x0, cropWidth) {
  const polyline = pixels.map(point => `${Math.round((point.x - x0) * 10) / 10},${Math.round(point.y * 10) / 10}`).join(' ')
  const html = [
    '<!doctype html><html><head><meta charset="utf-8"><style>',
    `html,body{margin:0;padding:0;width:${cropWidth}px;height:${VIEW_HEIGHT}px;overflow:hidden;background:#000}`,
    `img{position:absolute;left:${-x0}px;top:0;width:${VIEW_WIDTH}px;height:${VIEW_HEIGHT}px;display:block}`,
    `svg{position:absolute;left:0;top:0;width:${cropWidth}px;height:${VIEW_HEIGHT}px}`,
    '</style></head><body>',
    `<img src="${rawName}">`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cropWidth} ${VIEW_HEIGHT}">`,
    `<polyline points="${polyline}" fill="none" stroke="#ff00ff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity="0.95"/>`,
    `<circle cx="${Math.round(depPx.x - x0)}" cy="${Math.round(depPx.y)}" r="6" fill="#00ff00" stroke="#000" stroke-width="1.5"/>`,
    `<circle cx="${Math.round(arrPx.x - x0)}" cy="${Math.round(arrPx.y)}" r="6" fill="#ff0000" stroke="#000" stroke-width="1.5"/>`,
    '</svg></body></html>',
  ].join('')
  await writeFile(htmlFile, html, 'utf8')
}

function runChrome(chrome, args, timeoutMs = CAPTURE_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const child = spawn(chrome, args, { stdio: 'ignore', windowsHide: true })
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill()
      reject(new Error('Chrome 截图超时'))
    }, timeoutMs)
    child.on('error', error => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', code => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(`Chrome 退出码 ${code}`))
    })
  })
}

function captureFlags(profile, screenshotFile, virtualTimeBudget, width = VIEW_WIDTH) {
  return [
    '--headless=new',
    '--no-sandbox',
    '--hide-scrollbars',
    '--disable-background-networking',
    `--window-size=${width},${VIEW_HEIGHT}`,
    '--force-device-scale-factor=1',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    `--user-data-dir=${profile}`,
    `--virtual-time-budget=${virtualTimeBudget}`,
    `--screenshot=${screenshotFile}`,
  ]
}

async function captureOne({ chrome, layer, step, center, zoom, dep, arr, routePoints, stem }) {
  const rawFile = path.join(WINDY_DIR, `.raw-${stem}.png`)
  const htmlFile = path.join(WINDY_DIR, `.overlay-${stem}.html`)
  const finalFile = path.join(WINDY_DIR, `${stem}.png`)
  const url = windyUrl(layer, step, center.lat, center.lon, zoom)

  const profileA = await mkdtemp(path.join(tmpdir(), 'dsh-windy-a-'))
  try {
    await runChrome(chrome, [...captureFlags(profileA, rawFile, 22000), url])
  } finally {
    await rm(profileA, { recursive: true, force: true })
  }
  if (!existsSync(rawFile)) throw new Error('Windy 截图未生成')

  const pixels = projectPoints(routePoints, center, zoom)
  const { x0, cropWidth } = horizontalCrop(pixels)
  const depPx = project(dep.lat, dep.lon, center, zoom)
  const arrPx = project(arr.lat, arr.lon, center, zoom)
  await writeOverlayHtml(htmlFile, path.basename(rawFile), pixels, depPx, arrPx, x0, cropWidth)

  const profileB = await mkdtemp(path.join(tmpdir(), 'dsh-windy-b-'))
  try {
    await runChrome(chrome, [...captureFlags(profileB, finalFile, 3000, cropWidth), pathToFileURL(htmlFile).href])
  } finally {
    await rm(profileB, { recursive: true, force: true })
  }
  await rm(rawFile, { force: true })
  await rm(htmlFile, { force: true })
  if (!existsSync(finalFile)) throw new Error('航线叠加后的截图未生成')
  return finalFile
}

function isFresh(file) {
  if (!existsSync(file)) return false
  try {
    return Date.now() - statSync(file).mtimeMs < CAPTURE_TTL_MS
  } catch {
    return false
  }
}

/**
 * Generate (or reuse) Windy screenshots for a flight.
 * Never throws for provider failures — returns a structured status instead.
 *
 * @param {{ flightNo?: string, date?: string, depIcao?: string, arrIcao?: string, etdUtc?: string|null, etaUtc?: string|null, routeWaypoints?: string[], signal?: AbortSignal }} options
 */
export async function fetchWindyMaps(options) {
  const depIcao = String(options?.depIcao ?? '').trim().toUpperCase()
  const arrIcao = String(options?.arrIcao ?? '').trim().toUpperCase()
  const etdUtc = options?.etdUtc
  const etaUtc = options?.etaUtc
  const base = {
    triggered: false,
    provider: WINDY_PROVIDER,
    sourceLabel: WINDY_SOURCE_LABEL,
    status: 'skipped',
    fetchedAt: null,
    error: null,
    images: [],
    route: null,
  }
  if (!depIcao || !arrIcao || !etdUtc || !etaUtc) {
    return { ...base, reason: 'no-flight-time-or-airports' }
  }
  const etd = parseInstant(etdUtc)
  const eta = parseInstant(etaUtc)
  if (!etd || !eta) return { ...base, reason: 'invalid-time' }
  const chrome = findChrome()
  if (!chrome) {
    return { ...base, triggered: true, status: 'error', reason: 'chrome-not-found', error: '未找到本机 Chrome/Edge，无法截取 Windy 天气图' }
  }

  let coordinates
  try {
    coordinates = await fetchAirportCoordinates([{ icao: depIcao }, { icao: arrIcao }], options?.signal)
  } catch (error) {
    const message = `机场坐标获取失败：${error instanceof Error ? error.message : String(error)}`
    return { ...base, triggered: true, status: 'error', reason: 'coordinates-failed', error: message.slice(0, 300) }
  }
  const dep = coordinates.get(depIcao)
  const arr = coordinates.get(arrIcao)
  if (!dep || !arr) {
    return { ...base, triggered: true, status: 'error', reason: 'coordinates-missing', error: `缺少 ${!dep ? depIcao : arrIcao} 机场坐标，无法截取 Windy 天气图` }
  }

  const resolved = await resolveWaypointCoordinates(options?.routeWaypoints, options?.signal)
  const routePointsResult = buildRoutePoints(dep, arr, resolved, options?.routeWaypoints)
  const center = routeCenter(dep, arr)
  const zoom = zoomForRoute(dep, arr)
  const steps = { etd: nearestForecastStep(etd), eta: nearestForecastStep(eta) }
  const flightPart = cleanPart(options.flightNo || `${depIcao}-${arrIcao}`, 'flight')
  const datePart = cleanPart(options.date, 'undated')
  const prefix = `${flightPart}_${depIcao}-${arrIcao}_${datePart}`

  await mkdir(WINDY_DIR, { recursive: true })
  const tasks = []
  for (const layer of WINDY_LAYERS) {
    for (const slot of ['etd', 'eta']) {
      const step = steps[slot]
      const stem = `${prefix}_${layer.key}_${slot}`
      tasks.push({ layer, slot, step, stem })
    }
  }

  const slots = new Array(tasks.length)
  let cursor = 0
  async function worker() {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= tasks.length) return
      const task = tasks[index]
      if (!task.step) {
        slots[index] = { error: `${task.layer.key}/${task.slot}: 时间点无法计算` }
        continue
      }
      const finalFile = path.join(WINDY_DIR, `${task.stem}.png`)
      if (isFresh(finalFile)) {
        slots[index] = { image: { layer: task.layer.key, slot: task.slot, timeUtc: task.step.toISOString(), file: `${task.stem}.png`, url: `/dispatch-preflight/windy/${task.stem}.png` } }
        continue
      }
      try {
        await captureOne({ chrome, layer: task.layer, step: task.step, center, zoom, dep, arr, routePoints: routePointsResult.points, stem: task.stem })
        slots[index] = { image: { layer: task.layer.key, slot: task.slot, timeUtc: task.step.toISOString(), file: `${task.stem}.png`, url: `/dispatch-preflight/windy/${task.stem}.png` } }
      } catch (error) {
        slots[index] = { error: `${task.layer.key}/${task.slot}: ${error instanceof Error ? error.message : String(error)}` }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CAPTURE_CONCURRENCY, tasks.length) }, () => worker()))
  const images = []
  const errors = []
  for (const slot of slots) {
    if (slot?.image) images.push(slot.image)
    else if (slot?.error) errors.push(slot.error)
  }
  const status = images.length === 0 ? 'error' : errors.length > 0 ? 'partial' : 'ok'
  return {
    ...base,
    triggered: true,
    status,
    fetchedAt: new Date().toISOString(),
    error: errors.length > 0 ? errors.join('；').slice(0, 600) : null,
    images,
    route: {
      centerLat: Math.round(center.lat * 1000) / 1000,
      centerLon: Math.round(center.lon * 1000) / 1000,
      zoom,
      resolvedWaypoints: routePointsResult.resolvedCount,
      pointCount: routePointsResult.points.length,
      dep: { icao: depIcao, lat: dep.lat, lon: dep.lon },
      arr: { icao: arrIcao, lat: arr.lat, lon: arr.lon },
    },
  }
}

export async function serveWindyAsset(name) {
  if (!/^[A-Za-z0-9_-]+\.png$/u.test(name)) return null
  const file = path.resolve(WINDY_DIR, name)
  if (!file.startsWith(WINDY_DIR + path.sep)) return null
  try {
    return await readFile(file)
  } catch {
    return null
  }
}
