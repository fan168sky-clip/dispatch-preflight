/**
 * Automatic en-route alternate (航路备降场) selection.
 *
 * Rules (recorded in memory/alternates.json, adjustable later):
 *   - prefer big cities (national capitals, provincial capitals, major hubs);
 *   - keep alternates within 1000 nm of the route, on either the left or right side.
 *
 * The route is approximated by [departure, ...resolved waypoints, arrival]; an alternate's
 * cross-track distance and side are computed in an equirectangular projection around the
 * route's mid latitude (fine for the coarse 1000 nm filter with short waypoint legs).
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFile, writeFile } from 'node:fs/promises'
import { fetchAirportCoordinates } from './city-forecast.js'
import { resolveWaypointCoordinates } from './windy.js'

export const ALTERNATES_MAX_DISTANCE_NM = 1000
export const ALTERNATES_MAX_SELECTED = 7

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url))
const ALTERNATES_MEMORY_FILE = path.resolve(MODULE_DIR, '..', 'memory', 'alternates.json')
const DEG_TO_RAD = Math.PI / 180
const EARTH_RADIUS_NM = 3440.065

function round1(value) {
  return Math.round(value * 10) / 10
}

async function loadAlternatesMemory() {
  try {
    const parsed = JSON.parse(await readFile(ALTERNATES_MEMORY_FILE, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

async function saveAlternatesMemory(memory) {
  try {
    await writeFile(ALTERNATES_MEMORY_FILE, JSON.stringify(memory, null, 2) + '\n', 'utf8')
  } catch {
    // Memory write is best-effort; the in-memory selection still works this run.
  }
}

function canonicalRouteKey(dep, arr) {
  return [dep, arr].sort().join('|')
}

function flipSide(side) {
  if (side === 'left') return 'right'
  if (side === 'right') return 'left'
  return side
}

function projectEquirect(points, refLatRad) {
  const cosLat = Math.cos(refLatRad)
  return points.map(point => ({ x: point.lon * cosLat, y: point.lat }))
}

function distanceAndSide(point, vertices, refLatRad) {
  const projected = projectEquirect([point, ...vertices], refLatRad)
  const p = projected[0]
  const v = projected.slice(1)
  let bestDistance = Infinity
  let bestSide = 'right'
  for (let index = 0; index < v.length - 1; index += 1) {
    const a = v[index]
    const b = v[index + 1]
    const segX = b.x - a.x
    const segY = b.y - a.y
    const len2 = segX * segX + segY * segY
    if (len2 === 0) continue
    const relX = p.x - a.x
    const relY = p.y - a.y
    const t = Math.min(1, Math.max(0, (relX * segX + relY * segY) / len2))
    const closestX = a.x + t * segX
    const closestY = a.y + t * segY
    const dist = Math.hypot(p.x - closestX, p.y - closestY)
    if (dist < bestDistance) {
      bestDistance = dist
      const cross = segX * relY - segY * relX
      bestSide = cross > 1e-9 ? 'left' : cross < -1e-9 ? 'right' : 'on-route'
    }
  }
  return { distanceNm: bestDistance * 60, side: bestSide }
}

/**
 * Select en-route alternates for a flight.
 * Never throws — returns a structured result with an empty selection on any failure.
 *
 * @param {{ aircraft?: string, depIcao?: string, arrIcao?: string, routeWaypoints?: string[], signal?: AbortSignal }} options
 */
export async function selectEnrouteAlternates(options) {
  const depIcao = String(options?.depIcao ?? '').trim().toUpperCase()
  const arrIcao = String(options?.arrIcao ?? '').trim().toUpperCase()
  const aircraft = String(options?.aircraft ?? '').trim() || 'A350-900'
  const base = {
    ok: true,
    aircraft,
    source: 'memory/alternates.json',
    maxDistanceNm: ALTERNATES_MAX_DISTANCE_NM,
    maxSelected: ALTERNATES_MAX_SELECTED,
    selected: [],
    selectedIcaos: [],
    leftCount: 0,
    rightCount: 0,
    cached: false,
    updatedAt: null,
    error: null,
  }
  const memory = await loadAlternatesMemory()
  if (!memory || !Array.isArray(memory.airports) || memory.airports.length === 0) {
    return { ...base, ok: false, error: '缺少航路备降场记忆库 memory/alternates.json' }
  }
  const routeKey = canonicalRouteKey(depIcao, arrIcao)
  const cachedRoute = memory.routes?.[routeKey]
  if (cachedRoute && Array.isArray(cachedRoute.selected) && cachedRoute.selected.length > 0) {
    const reversed = depIcao !== cachedRoute.depIcao
    const selected = cachedRoute.selected.map(item => ({ ...item, side: reversed ? flipSide(item.side) : item.side }))
    const leftCount = selected.filter(item => item.side === 'left').length
    const rightCount = selected.filter(item => item.side === 'right').length
    return {
      ...base,
      ok: true,
      selected,
      selectedIcaos: selected.slice(0, ALTERNATES_MAX_SELECTED).map(item => item.icao),
      leftCount,
      rightCount,
      total: selected.length,
      cached: true,
      updatedAt: cachedRoute.updatedAt || null,
    }
  }
  const majorSet = new Set(Array.isArray(memory.majorIcaos) ? memory.majorIcaos : [])
  const allAirports = [{ icao: depIcao }, { icao: arrIcao }, ...memory.airports.map(item => ({ icao: item.icao }))]

  let coordinates
  try {
    coordinates = await fetchAirportCoordinates(allAirports, options?.signal)
  } catch (error) {
    return { ...base, ok: false, error: `机场坐标获取失败：${error instanceof Error ? error.message : String(error)}` }
  }
  const dep = coordinates.get(depIcao)
  const arr = coordinates.get(arrIcao)
  if (!dep || !arr) {
    return { ...base, ok: false, error: `缺少 ${!dep ? depIcao : arrIcao} 机场坐标` }
  }

  const resolvedWaypoints = await resolveWaypointCoordinates(options?.routeWaypoints, options?.signal)
  const vertices = [
    { lat: dep.lat, lon: dep.lon },
    ...(options?.routeWaypoints || [])
      .map(name => resolvedWaypoints.get(String(name).toUpperCase()))
      .filter(Boolean),
    { lat: arr.lat, lon: arr.lon },
  ]
  if (vertices.length < 2) {
    return { ...base, ok: false, error: '航线点不足，无法计算航路备降场' }
  }
  const refLatRad = ((dep.lat + arr.lat) / 2) * DEG_TO_RAD

  const candidates = []
  for (const airport of memory.airports) {
    if (airport.icao === depIcao || airport.icao === arrIcao) continue
    const coord = coordinates.get(airport.icao)
    if (!coord) continue
    const { distanceNm, side } = distanceAndSide({ lat: coord.lat, lon: coord.lon }, vertices, refLatRad)
    if (distanceNm > ALTERNATES_MAX_DISTANCE_NM) continue
    candidates.push({
      icao: airport.icao,
      name: airport.name || '',
      distanceNm: Math.round(distanceNm),
      side,
      major: majorSet.has(airport.icao),
    })
  }
  candidates.sort((a, b) => {
    if (a.major !== b.major) return a.major ? -1 : 1
    if (a.distanceNm !== b.distanceNm) return a.distanceNm - b.distanceNm
    return a.icao.localeCompare(b.icao)
  })
  const leftCount = candidates.filter(item => item.side === 'left').length
  const rightCount = candidates.filter(item => item.side === 'right').length
  const selected = candidates
  const selectedIcaos = selected.slice(0, ALTERNATES_MAX_SELECTED).map(item => item.icao)
  if (candidates.length > 0) {
    memory.routes = memory.routes || {}
    memory.routes[routeKey] = {
      depIcao,
      arrIcao,
      updatedAt: new Date().toISOString(),
      selected: candidates,
    }
    await saveAlternatesMemory(memory)
  }
  return {
    ...base,
    ok: true,
    selected,
    selectedIcaos,
    leftCount,
    rightCount,
    total: selected.length,
  }
}
