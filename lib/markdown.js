/** Human-readable Chinese briefing text shared by the UI export and the agent tool. */
import { formatBeijing, formatUtc } from './time.js'

const ROLE_LABELS = {
  dep: '起飞机场',
  arr: '到达机场',
  altnDest: '目的地备降',
  altnEnroute: '航路备降',
}

const SEVERITY_LABELS = { red: '红', yellow: '黄', green: '绿' }
const STATUS_LABELS = { ok: '成功', partial: '部分成功', error: '失败', skipped: '未启用' }

function valueOrDash(value) {
  return value == null || String(value).trim() === '' ? '—' : String(value)
}

function alternateNameMap(result) {
  const map = {}
  if (Array.isArray(result?.alternates?.selected)) {
    for (const item of result.alternates.selected) {
      if (item.icao && item.name) map[item.icao] = item.name
    }
  }
  return map
}

function formatIcaosWithNames(codes, result, separator = '、') {
  const map = alternateNameMap(result)
  return codes.map(code => (map[code] ? `${code}（${map[code]}）` : code)).join(separator)
}

function airportRole(result, icao) {
  return result.input.airports.find(airport => airport.icao === icao)?.role || ''
}

function roleLabel(role) {
  return ROLE_LABELS[role] || role || '机场'
}

function flightTime(value) {
  if (!value) return '未提供'
  return `${formatBeijing(value)} 北京时间（${formatUtc(value)}）`
}

/** Keep the same D) wording and explicit overlap state as the UI. */
export function scheduleOverlapLabel(item) {
  if (!item.scheduleText) return ''
  if (item.scheduleUnknown || item.scheduleStatus === 'unknown') return '时间表未识别，需人工核对'
  if (item.scheduleOverlap === false) return '不覆盖航班时段'
  if (item.scheduleOverlap === true) return '覆盖航班时段'
  return '时间表待核对'
}

/** Chinese message for an advisory code; the plugin UI keeps its own bilingual messages. */
export function advisoryText(advisory) {
  const params = advisory?.params || {}
  switch (advisory?.code) {
    case 'company-systems':
      return '公司门户、Flysmart 机场图与 PPT 讲评尚未接入；本版本为公开数据辅助。'
    case 'notam-public-only':
      return 'NOTAM 仅来自 notams.online（FAA 源）单平台；公开渠道可能缺中国机场运行限制类通告，须以公司放行系统与最新 PIB 复核。'
    case 'no-flight-window':
      return '未填写起飞/到达 UTC 时间，NOTAM 与 SIGMET 按当前时段筛选。'
    case 'lead-over-24h':
      return `航班计划距当前约 ${params.hours ?? '?'} 小时（超过 24 小时）；当前 TAF/SIGMET 可能尚未覆盖，以下附城市预报（地面参考，仅温度、风、能见度、降水），机场运行仍以最新 TAF/METAR 为准。`
    case 'past-flight-window':
      return '航班时刻已早于当前时刻，请确认是否正在整理历史航班。'
    case 'notam-errors':
      return `有 ${params.count ?? '?'} 个位置的 NOTAM 获取失败，通告覆盖存在缺口。`
    case 'weather-errors':
      return `有 ${params.count ?? '?'} 项天气数据获取失败。`
    case 'sigmet-errors':
      return 'SIGMET 数据获取失败，当前结果不包含 SIGMET 结论。'
    case 'notam-d-unknown':
      return `有 ${params.count ?? '?'} 条通告的 D) 时间表未识别，已按黄级保留并需人工核对。`
    case 'chinese-notam-time':
      return '部分通告正文为中文；原文中的时间可能按北京时间表述，请按原文口径核对。'
    case 'sigmet-not-included':
      return '未确定可用情报区，SIGMET 未筛选；填写情报区链可启用。'
    case 'sigmet-scope-notam-only':
      return '未填写沿途情报区链，SIGMET 仅按机场通告 Q 行推导的情报区筛选，沿途可能漏检；填写完整情报区链可覆盖航路。'
    case 'notam-truncated':
      return `NOTAM 数量超过返回上限，仅展示重点优先的前 ${params.displayed ?? '?'} 条（共 ${params.total ?? '?'} 条）。`
    case 'route-memory-fallback':
      return `公开航路在线查询未成功（${params.error ?? '未知错误'}），已回退使用本地航路记忆中的 ${params.count ?? '?'} 条航路。`
    case 'route-unavailable':
      return `公开航路在线查询未成功（${params.error ?? '未知错误'}），本地航路记忆中该起降航线也没有航路。`
    case 'route-memory-error':
      return `公开航路记忆文件异常：${params.error ?? '未知错误'}。`
    case 'city-forecast-incomplete':
      return `有 ${params.count ?? '?'} 个机场的城市预报不完整或未取得，详见城市预报部分。`
    case 'windy-incomplete':
      return `Windy 天气图未完整生成：${params.error ?? '未知错误'}。`
    case 'enroute-alternates-auto':
      return `已自动选择 ${params.count ?? '?'} 个航路备降场（优先大城市、航路左右侧 1000 海里内），并代入天气与通告。`
    default:
      return String(advisory?.code || '')
  }
}

function sourceDetail(source) {
  const counts = source?.counts || {}
  if (source.id === 'metar' || source.id === 'taf') {
    return `${counts.received ?? 0}/${counts.requested ?? 0} 机场`
  }
  if (source.id === 'notam') {
    return `${counts.locationsOk ?? 0}/${counts.locationsRequested ?? 0} 位置，${counts.items ?? 0} 条`
  }
  if (source.id === 'sigmet') {
    return `${counts.matched ?? 0} 条`
  }
  if (source.id === 'route') {
    return counts.memory ? `${counts.routes ?? 0} 条（记忆回退）` : `${counts.routes ?? 0} 条`
  }
  if (source.id === 'city') {
    return `${counts.received ?? 0}/${counts.requested ?? 0} 机场`
  }
  if (source.id === 'windy') {
    return `${counts.images ?? 0} 张`
  }
  return ''
}

function sourceLine(source) {
  const detail = sourceDetail(source)
  const error = source.error ? `；错误：${source.error}` : ''
  return `- ${source.id.toUpperCase()}（${source.provider}）：${STATUS_LABELS[source.status] || source.status}${detail ? `，${detail}` : ''}${error}`
}

function weatherLabels(decoded) {
  if (!decoded) return ''
  const parts = []
  if (decoded.wind) parts.push(`风 ${decoded.wind}`)
  if (decoded.visibility) parts.push(`能见度 ${decoded.visibility}`)
  if (decoded.weather?.length) parts.push(`天气 ${decoded.weather.join(' ')}`)
  if (decoded.clouds?.length) parts.push(`云 ${decoded.clouds.join(' ')}`)
  if (decoded.temperature) parts.push(`温度 ${decoded.temperature}`)
  if (decoded.qnh) parts.push(`气压 ${decoded.qnh}`)
  return parts.join('；')
}

function renderFlightTable(result) {
  const { input } = result
  return [
    '| 项目 | 内容 |',
    '|---|---|',
    `| 航班号 | ${valueOrDash(input.flightNo)} |`,
    `| 航班日期（北京时间） | ${valueOrDash(input.date)} |`,
    `| 起降机场 | ${input.depIcao} → ${input.arrIcao} |`,
    `| 目的地备降 | ${input.altnDest.length ? input.altnDest.join('、') : '—'} |`,
    `| 航路备降 | ${input.altnEnroute.length ? formatIcaosWithNames(input.altnEnroute, result) : '—'} |`,
    `| 起飞时刻 | ${flightTime(input.etdUtc)} |`,
    `| 到达时刻 | ${flightTime(input.etaUtc)} |`,
    `| 筛选时段 | ${result.flightWindow.source === 'flight' ? '航班时段' : '当前时段（未填写航班时刻）'} |`,
  ].join('\n')
}

const CITY_WIND_DIRECTION_LABELS = {
  north: '北风',
  northeast: '东北风',
  east: '东风',
  southeast: '东南风',
  south: '南风',
  southwest: '西南风',
  west: '西风',
  northwest: '西北风',
  variable: '风向多变',
}

const CITY_PRECIPITATION_TYPE_LABELS = {
  drizzle: '毛毛雨',
  'freezing-drizzle': '冻毛毛雨',
  rain: '雨',
  'freezing-rain': '冻雨',
  snow: '雪',
  'rain-showers': '阵雨',
  'snow-showers': '阵雪',
  thunderstorm: '雷暴',
  precipitation: '降水',
}

function cityWindSummary(wind) {
  if (!wind) return ''
  const parts = []
  if (wind.directionKey) parts.push(CITY_WIND_DIRECTION_LABELS[wind.directionKey] || wind.directionKey)
  parts.push(wind.minMs === wind.maxMs ? `${wind.maxMs} m/s` : `${wind.minMs}–${wind.maxMs} m/s`)
  if (wind.maxGustMs != null) parts.push(`阵风最高 ${wind.maxGustMs} m/s`)
  return parts.join(' ')
}

function cityPrecipitationSummary(precipitation) {
  if (!precipitation) return ''
  const parts = [`${precipitation.totalMm} mm`]
  if (precipitation.maxProbabilityPercent != null) parts.push(`最大概率 ${precipitation.maxProbabilityPercent}%`)
  if (Array.isArray(precipitation.types) && precipitation.types.length > 0) {
    parts.push(precipitation.types.map(type => CITY_PRECIPITATION_TYPE_LABELS[type] || type).join('、'))
  }
  return parts.join('，')
}

function renderCityForecast(result) {
  const forecast = result.cityForecast
  if (!forecast?.triggered) return []
  const lines = [
    '### 城市预报（地面参考）',
    '',
    `> 航班计划距当前约 ${forecast.leadHours ?? '?'} 小时（超过 24 小时）；当前 TAF/SIGMET 可能尚未覆盖，附城市地面预报供参考。仅列温度、风、能见度（如有）、降水；机场运行条件仍以最新 METAR/TAF 为准。`,
    '',
    `- 来源：${forecast.provider || 'open-meteo.com'}（${forecast.sourceLabel || 'Open-Meteo 城市预报'}）；获取时间：${formatUtc(forecast.fetchedAt) || '未知'}；预报时段：${formatBeijing(forecast.windowStart) || '未知'} 至 ${formatBeijing(forecast.windowEnd) || '未知'} 北京时间（${formatUtc(forecast.windowStart) || '?'}–${formatUtc(forecast.windowEnd) || '?'}）。`,
  ]
  if (forecast.status !== 'ok' && forecast.error) lines.push(`- 数据缺口：${forecast.error}`)
  lines.push('')
  for (const airport of forecast.airports || []) {
    const title = `**${airport.icao}（${roleLabel(airport.role)}）**`
    if (airport.status === 'error' || airport.status === 'not-covered') {
      lines.push(`- ${title}：未取得城市预报${airport.error ? `（${airport.error}）` : ''}。`)
      continue
    }
    const parts = []
    if (airport.temperature) parts.push(`温度 ${airport.temperature.minC}～${airport.temperature.maxC} ℃`)
    if (airport.wind) parts.push(`风 ${cityWindSummary(airport.wind)}`)
    if (airport.visibilityKm) {
      const { minKm, maxKm } = airport.visibilityKm
      parts.push(`能见度 ${minKm === maxKm ? `${minKm} km` : `${minKm}–${maxKm} km`}`)
    }
    if (airport.precipitation) parts.push(`降水 ${cityPrecipitationSummary(airport.precipitation)}`)
    lines.push(`- ${title}：${parts.length > 0 ? parts.join('；') : '暂无关键要素数据'}${airport.status === 'partial' && airport.error ? `（${airport.error}）` : ''}。`)
  }
  lines.push('')
  return lines
}

const WINDY_LAYER_LABELS = {
  rainthunder: 'Rain, thunder',
  flightdangers: 'Flight dangers',
  cat: 'Clear air turbulence (FL300–FL450)',
}

const WINDY_SLOT_LABELS = { etd: '预计起飞', eta: '预计落地' }

function renderWindy(result) {
  const windy = result.windy
  if (!windy?.triggered) return []
  const lines = ['### Windy 天气图', '']
  if (windy.route) {
    lines.push(`- 来源：${windy.provider || 'windy.com'}；获取时间：${formatUtc(windy.fetchedAt) || '未知'}；已按起降机场近似大圆航线取景并叠加航线（中心 ${windy.route.centerLat},${windy.route.centerLon}，zoom ${windy.route.zoom}）。`)
  } else {
    lines.push(`- 来源：${windy.provider || 'windy.com'}；获取时间：${formatUtc(windy.fetchedAt) || '未知'}。`)
  }
  if (windy.status !== 'ok' && windy.error) lines.push(`- 数据缺口：${windy.error}`)
  lines.push('')
  const images = Array.isArray(windy.images) ? windy.images : []
  if (images.length === 0) {
    lines.push('未生成 Windy 截图。', '')
    return lines
  }
  const byLayer = new Map()
  for (const image of images) {
    const list = byLayer.get(image.layer) || []
    list.push(image)
    byLayer.set(image.layer, list)
  }
  for (const [layer, items] of byLayer) {
    lines.push(`**${WINDY_LAYER_LABELS[layer] || layer}**`)
    for (const image of items) {
      const slot = WINDY_SLOT_LABELS[image.slot] || image.slot
      lines.push(`- ${slot}（Windy 步长 ${formatUtc(image.timeUtc) || '未知'}）：windy/${image.file}`)
    }
    lines.push('')
  }
  lines.push('> 以上截图由 Windy 公开地图生成，仅供航前参考；图层数据以 Windy 对应预报模型为准。', '')
  return lines
}

const ALT_WEATHER_STATUS_LABELS = {
  green: '绿（VMC，风≤7m/s）',
  yellow: '黄（部分时段天气差）',
  red: '红（IMC 或 风>7m/s）',
}

function renderAlternates(result) {
  const alternates = result.alternates
  if (!alternates?.ok || !Array.isArray(alternates.selected) || alternates.selected.length === 0) return []
  const lines = ['### 航路备降场（自动选场）', '']
  lines.push(`- 规则：优先大城市（首都/省会/主要枢纽），取航路左右侧 ${alternates.maxDistanceNm ?? 1000} 海里内；共 ${alternates.total ?? alternates.selected.length} 个候选（左 ${alternates.leftCount ?? 0} / 右 ${alternates.rightCount ?? 0}）。`)
  if (alternates.autoFilled && alternates.selectedIcaos?.length) {
    lines.push(`- 已自动填入 ${alternates.selectedIcaos.length} 个：${formatIcaosWithNames(alternates.selectedIcaos, result)}。`)
  }
  lines.push('')
  const shown = alternates.selected.slice(0, 8)
  for (const item of shown) {
    const side = item.side === 'left' ? '左侧' : item.side === 'right' ? '右侧' : '航路上'
    const weather = item.weather?.status ? `｜${ALT_WEATHER_STATUS_LABELS[item.weather.status] || item.weather.status}` : ''
    lines.push(`- ${item.icao}（${item.name}）｜${side}｜${item.distanceNm} nm${item.major ? '｜大城市' : ''}${weather}`)
  }
  if (alternates.selected.length > shown.length) {
    lines.push(`- …共 ${alternates.selected.length} 个候选，以上为优先/最近者。`)
  }
  lines.push('')
  return lines
}

function renderWeather(result) {
  const lines = []
  if (result.weather.airports.length === 0) {
    lines.push('无机场天气请求。', '')
  }
  for (const airport of result.weather.airports) {
    lines.push(`### ${airport.icao}（${roleLabel(airport.role)}）`, '')
    if (airport.metar) {
      const decoded = weatherLabels(airport.metar.decoded)
      lines.push(`- METAR：观测 ${formatUtc(airport.metar.observedAt) || '时间未解析'}；来源 ${airport.metar.source}；获取 ${formatUtc(airport.metar.fetchedAt)}。`)
      if (decoded) lines.push(`- 要点：${decoded}`)
      lines.push('', '```text', airport.metar.raw, '```', '')
    } else {
      lines.push('- METAR：未获取到。', '')
    }
    if (airport.taf) {
      const validity = airport.taf.validFrom || airport.taf.validTo
        ? `有效 ${formatUtc(airport.taf.validFrom) || '?'} 至 ${formatUtc(airport.taf.validTo) || '?'}`
        : `有效时段 ${airport.taf.validityRaw || '未解析'}`
      lines.push(`- TAF：发布 ${formatUtc(airport.taf.issuedAt) || '时间未解析'}；${validity}；来源 ${airport.taf.source}；获取 ${formatUtc(airport.taf.fetchedAt)}。`)
      lines.push('', '```text', airport.taf.raw, '```', '')
    } else {
      lines.push('- TAF：未获取到。', '')
    }
  }

  lines.push(...renderCityForecast(result))
  lines.push(...renderWindy(result))

  lines.push('### SIGMET', '')
  const scope = result.weather.sigmetScope
  if (scope.firs.length === 0) {
    lines.push('未确定可用情报区，未筛选 SIGMET。', '')
  } else {
    lines.push(`筛选情报区：${scope.firs.join('、')}（来源：${scope.source === 'user+notam' ? '用户填写 + 机场通告 Q 行' : scope.source === 'user' ? '用户填写' : '机场通告 Q 行'}）。`, '')
    if (result.weather.sigmets.length === 0) {
      lines.push('航班时段内未获取到匹配的活跃 SIGMET。', '')
    }
    for (const sigmet of result.weather.sigmets) {
      lines.push(`- ${sigmet.fir}（${sigmet.firName || 'FIR'}）｜${sigmet.hazard}${sigmet.qualifier ? ` ${sigmet.qualifier}` : ''}；有效 ${formatUtc(sigmet.validFrom)} 至 ${formatUtc(sigmet.validTo)}；来源 ${sigmet.source}。`)
      if (sigmet.raw) {
        lines.push('', '```text', sigmet.raw, '```', '')
      }
    }
  }
  return lines
}

function renderNotams(result, options) {
  const { compact, includeGreen, includeRaw, maxNotams } = options
  const lines = []
  lines.push('> NOTAM 来源：notams.online（FAA 源，单平台）。公开免责声明：本服务不替代正式飞行前简报；公司放行系统与最新有效 PIB 为准。', '')
  const counts = result.notams.counts
  lines.push(`共匹配 ${counts.total} 条：红 ${counts.red} / 黄 ${counts.yellow} / 绿 ${counts.green}；排除航段外 ${result.notams.excludedOutsideWindow} 条，排除时间表不覆盖 ${result.notams.excludedBySchedule} 条。`, '')
  if (result.notams.unknownScheduleCount > 0) {
    lines.push(`有 ${result.notams.unknownScheduleCount} 条 D) 时间表未识别，已按黄级保留，请人工核对。`, '')
  }
  if (result.notams.hasChinese) {
    lines.push('部分通告正文为中文；中文正文中的时间可能按北京时间表述，请按原文口径核对。', '')
  }
  if (result.notams.errors.length > 0) {
    lines.push('获取失败的位置：')
    for (const error of result.notams.errors) {
      lines.push(`- ${error.location}：${error.message}`)
    }
    lines.push('')
  }

  let printed = 0
  for (const location of result.notams.locations) {
    const all = result.notams.items.filter(item => item.location === location)
    const selected = all.filter(item => {
      if (!includeGreen && item.severity === 'green') return false
      if (compact && item.severity === 'green') return false
      return true
    })
    if (selected.length === 0) continue
    lines.push(`### ${location}（${roleLabel(airportRole(result, location))}）`, '')
    for (const item of selected) {
      if (printed >= maxNotams) break
      printed += 1
      lines.push(`- **${SEVERITY_LABELS[item.severity] || item.severity}｜${item.id}** ${item.summary}`)
      const validity = item.permanent
        ? `长期有效（PERM）`
        : `有效 ${formatUtc(item.startUtc) || '未知'} 至 ${formatUtc(item.endUtc) || '未知'}`
      lines.push(`  - 发布：${formatUtc(item.issuedAt) || '未知'}；${validity}；来源：${item.sourceLabel}。`)
      if (item.scheduleText) {
        lines.push(`  - 时间表：D) ${item.scheduleText}（${scheduleOverlapLabel(item)}）。`)
      }
      if (includeRaw && item.raw) {
        lines.push('', '```text', item.raw, '```', '')
      }
    }
    lines.push('')
    if (printed >= maxNotams) break
  }
  if (counts.total > printed) {
    lines.push(`仅列出前 ${printed} 条（共 ${counts.total} 条），可在插件面板查看完整列表。`, '')
  }
  if (printed === 0) {
    lines.push(compact ? '无红/黄级高影响通告。' : '当前筛选时段内没有匹配的通告。', '')
  }
  return lines
}

function renderRouteSection(result) {
  const lines = []
  const route = result.route || {}
  const manual = String(route.manual ?? result.input.route ?? '').trim()
  const plan = route.plan
  const routes = Array.isArray(plan?.routes) ? plan.routes : []

  if (manual) {
    lines.push('### 人工填写航路／备注', '', '```text', manual, '```', '')
  }
  if (routes.length > 0) {
    const online = plan.status === 'online'
    lines.push(`### ${online ? '公开航路计划（在线查询成功，已写入本地航路记忆）' : '记忆航路（在线查询失败，回退本地航路记忆）'}`, '')
    lines.push(`- 来源：${plan.sourceLabel || (online ? 'FlightAware IFR Route Analyzer' : '本地航路记忆 memory/routes.json')}${plan.sourceUrl ? `（${plan.sourceUrl}）` : ''}`)
    lines.push(`- 查询时间：${formatBeijing(plan.fetchedAt) || '未知'} 北京时间（${formatUtc(plan.fetchedAt) || '未知'}）；记忆文件最近更新：${formatBeijing(plan.memory?.updatedAt) || '未知'} 北京时间。`)
    if (plan.memoryKey) lines.push(`- 记忆键：${plan.memoryKey}（按起降机场对共享，同一航线不同航班号共用）；本次查询航班：${plan.requested?.flightNo || '未知'}。`)
    lines.push(`- 该起降航线共记忆 ${routes.length} 条不同航路；判定口径：航路点序列编辑距离 ÷ 较长序列长度 ≥ 10% 视为新航路；记忆中的不同航路全部列出，最近出现的排前。`)
    if (plan.status === 'memory' && plan.online?.error) lines.push(`- 在线查询失败原因：${plan.online.error}`)
    if (plan.memoryError) lines.push(`- 航路记忆文件异常：${plan.memoryError}`)
    lines.push('')
    routes.forEach((item, index) => {
      lines.push(`#### 航路 ${index + 1}／${routes.length}`, '')
      lines.push(`- 最近申报（Filed Time）：${item.lastFiledTimeLabel || '未知'}；机型：${item.aircraft || '未知'}`)
      if (Array.isArray(item.observedFlightNos) && item.observedFlightNos.length) lines.push(`- 已见航班：${item.observedFlightNos.join('、')}`)
      lines.push(`- 首次记忆：${formatBeijing(item.firstSeenAt) || '未知'} 北京时间；最近出现：${formatBeijing(item.lastSeenAt) || '未知'} 北京时间`)
      lines.push('', '```text', item.raw, '```', '', `航路点（${item.waypoints.length}）：${item.waypoints.join(' → ')}`, '')
    })
    lines.push('> 以上为公开平台近期申报计划，仅供航前参考，不代表本航班当日放行航路；实际以公司放行资料、最新有效 PIB 及 ATC 指令为准。', '')
  } else if (plan?.status === 'unavailable') {
    lines.push('公开航路在线查询未成功，且本地航路记忆中该起降航线没有航路。', '')
    if (plan.online?.error) lines.push(`- 在线查询失败原因：${plan.online.error}`)
    if (plan.memoryError) lines.push(`- 航路记忆文件异常：${plan.memoryError}`)
    lines.push('')
  } else if (!manual) {
    lines.push('未填写计划航路。', '')
  }
  return lines
}

/**
 * Render Markdown. The full variant powers the export; the compact variant is returned by the agent tool.
 * @param {object} result
 * @param {{ compact?: boolean, maxNotams?: number, includeRaw?: boolean, includeGreen?: boolean }} [options]
 */
export function buildMarkdown(result, options = {}) {
  const compact = options.compact === true
  const maxNotams = options.maxNotams ?? (compact ? 60 : 150)
  const includeRaw = options.includeRaw ?? !compact
  const includeGreen = options.includeGreen ?? !compact
  const flight = result.input.flightNo || `${result.input.depIcao}→${result.input.arrIcao}`
  const lines = [
    `# ${flight} 航前准备简报`,
    '',
    `- 生成时间：${formatUtc(result.generatedAt)}（${formatBeijing(result.generatedAt)} 北京时间）`,
    '- 时间口径：航班时刻以北京时间为主显示，括注 UTC；其余时间为世界时（UTC）。',
    '- 性质：班前准备辅助材料，不是正式签派放行依据；以公司放行系统与最新有效 PIB 为准。',
    '',
    '## 航班与时刻',
    '',
    renderFlightTable(result),
    '',
  ]

  if (result.advisories.length > 0) {
    lines.push('## 重要提示', '')
    for (const advisory of result.advisories) {
      lines.push(`- ${advisoryText(advisory)}`)
    }
    lines.push('')
  }

  lines.push('## 数据源状态', '')
  for (const source of result.sources) lines.push(sourceLine(source))
  lines.push('', '## 一、天气', '')
  lines.push(...renderWeather(result))

  lines.push('## 二、航行通告', '')
  lines.push(...renderNotams(result, { compact, includeGreen, includeRaw, maxNotams }))

  lines.push('## 三、航路与备降', '')
  if (result.route?.description || result.input.routeDesc) lines.push(result.route?.description || result.input.routeDesc, '')
  lines.push(...renderRouteSection(result))
  lines.push(...renderAlternates(result))
  lines.push(`- 情报区：${result.weather.sigmetScope.firs.length ? result.weather.sigmetScope.firs.join('、') : '—'}`)
  lines.push(`- 飞机/机号：${valueOrDash(result.input.aircraft)} / ${valueOrDash(result.input.tail)}`)
  lines.push('')
  lines.push(`*插件版本 ${result.plugin.version}；本材料仅作辅助，禁止替代公司放行系统与最新有效 PIB。*`)
  return lines.join('\n')
}

export function buildCompactMarkdown(result) {
  return buildMarkdown(result, { compact: true, maxNotams: 60, includeRaw: false, includeGreen: false })
}

/** Short status line for the agent tool and quick copy/paste. */
export function buildSummary(result) {
  const { input, weather, notams } = result
  const route = `${input.depIcao}→${input.arrIcao}`
  const lines = []
  lines.push(`${input.flightNo ? `${input.flightNo} ${route}` : route}${input.date ? ` · ${input.date}` : ''}`)
  if (input.etdUtc && input.etaUtc) {
    lines.push(`起飞 ${flightTime(input.etdUtc)}；到达 ${flightTime(input.etaUtc)}`)
  } else {
    lines.push('未填写航班时刻，按当前时段筛选')
  }
  const metar = result.sources.find(source => source.id === 'metar')
  const taf = result.sources.find(source => source.id === 'taf')
  lines.push(`天气：METAR ${metar?.counts?.received ?? 0}/${metar?.counts?.requested ?? 0} 机场，TAF ${taf?.counts?.received ?? 0}/${taf?.counts?.requested ?? 0} 机场`)
  lines.push(`SIGMET：${weather.sigmets.length} 条（情报区 ${weather.sigmetScope.firs.join('、') || '未确定'}）`)
  if (result.cityForecast?.triggered) {
    const forecast = result.cityForecast
    const status = forecast.status === 'ok' ? '已取得' : forecast.status === 'partial' ? '部分取得' : '获取失败'
    lines.push(`城市预报（地面参考，仅温度/风/能见度/降水）：${status} ${forecast.available ?? 0}/${forecast.requested ?? 0} 机场`)
  }
  lines.push(`NOTAM：${notams.counts.total} 条（红 ${notams.counts.red} / 黄 ${notams.counts.yellow} / 绿 ${notams.counts.green}），来源 notams.online（FAA 源，单平台）`)
  if (notams.errors.length > 0) lines.push(`NOTAM 获取失败：${notams.errors.map(error => error.location).join('、')}`)
  const dynamic = result.advisories.filter(advisory => advisory.scope === 'dynamic')
  for (const advisory of dynamic.slice(0, 4)) lines.push(`提示：${advisoryText(advisory)}`)
  lines.push('本材料仅作班前准备辅助，不替代公司放行系统与最新有效 PIB。')
  return lines.join('\n')
}
