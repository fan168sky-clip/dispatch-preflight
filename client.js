window.__ModuleLoader__.load({
  id: '@fan168sky-clip/dispatch-preflight',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dispatch-preflight'
    const PANEL_ID = 'dispatch-preflight'
    const ROUTE = '/dispatch-preflight/prepare'
    const LOOKUP_ROUTE = '/dispatch-preflight/lookup-flight'
    const LOOKUP_SCHEDULE_ROUTE = '/dispatch-preflight/lookup-schedule'
    const STORAGE_KEY = 'dispatch-preflight.form.v1'
    const RESULT_STORAGE_KEY = 'dispatch-preflight.result.v1'
    const VERSION = '1.7.0'
    const DEFAULT_AIRCRAFT = 'A350-900'
    const EXAMPLE_FLIGHT_NO = 'CZ674'
    const ICAO_RE = /^[A-Z0-9]{4}$/u
    const FLIGHT_NUMBER_RE = /^[A-Z0-9]{2,3}\d{1,5}[A-Z]?$/u
    const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

    const zh = {
      nav: 'dispatch 航前准备',
      pageTitle: 'dispatch 航前准备',
      pageSubtitle: '航班签派班前准备 · 天气 / 通告 / 航路',
      version: 'v1.7.0',
      formTitle: '航班信息',
      formHint: '航班时刻按北京时间填写；结果同时括注 UTC。',
      example: '填入示例',
      flightNo: '航班号',
      flightNoPh: '如 CZ674',
      flightNoAutoHint: '输入完整航班号后自动查询起降机场（如 CZ674）',
      routeLookupLoading: '正在查询该航班的起降机场…',
      routeLookupPreparing: '正在查询航班…',
      routeLookupSuccess: '已自动填入 {dep} → {arr}（来源 adsbdb.com，请核对）',
      routeLookupManual: '已查到 {dep} → {arr}；起降场已被人工修改，未覆盖，请核对',
      routeLookupNotFound: '未找到该航班的起降机场，请手动填写（来源 adsbdb.com）',
      routeLookupError: '航班航线自动查询失败，请手动填写起降场',
      scheduleLookupLoading: '正在查询计划时刻…',
      scheduleLookupLoadingCsair: '正在查询计划时刻（未查到会尝试南航官网）…',
      scheduleLookupPreparing: '正在查询时刻…',
      scheduleLookupSuccess: '已填入计划时刻：起飞 {dep} / 到达 {arr}（北京时间，来源 {source}，请核对）',
      scheduleLookupManual: '已查到计划时刻（起飞 {dep} / 到达 {arr}，北京时间，来源 {source}），但时间已被人工修改，未覆盖',
      scheduleLookupNotFound: '未查到该日期匹配的计划时刻，请手动填写（已尝试 {sources}）',
      scheduleLookupError: '计划时刻自动查询失败，请手动填写',
      scheduleLookupErrorWithSources: '计划时刻自动查询失败，请手动填写（已尝试 {sources}）',
      scheduleLookupFlightNotFound: '无法识别该航班号，未查询计划时刻；请核对航班号或手动填写时刻',
      scheduleLookupQuery: '查询计划时刻',
      scheduleLookupRefresh: '重新查询计划时刻',
      scheduleSourceFlightStats: 'FlightStats',
      scheduleSourceCsair: '南航官网',
      flightDate: '航班日期（北京时间）',
      aircraft: '机型（默认 A350-900）',
      aircraftPh: 'A350-900',
      tail: '机号（可选）',
      tailPh: '如 B32CR',
      depIcao: '起飞机场（ICAO）',
      depPh: '如 EGLL',
      arrIcao: '到达机场（ICAO）',
      arrPh: '如 ZBAD',
      altnDest: '目的地备降场',
      altnDestPh: 'ICAO，逗号分隔，如 EHAM,LFPG',
      altnEnroute: '航路备降场',
      altnEnroutePh: 'ICAO，逗号分隔，如 EKCH',
      etdUtc: '起飞（北京时间）',
      etaUtc: '到达（北京时间）',
      timeHint: '北京时间；两项可同时留空，留空时按当前时段筛选。填写航班号和日期后会自动代入计划时刻。',
      firCodes: '沿途情报区链（建议填写）',
      firCodesPh: 'ICAO，逗号分隔，如 EGTT,EETT,ZBPE',
      firHint: '留空时 SIGMET 仅按机场通告 Q 行推导的情报区筛选，沿途可能漏检。',
      route: '人工航路／备注（可选）',
      routePh: '可选手工填写航路或备注；点击“开始准备”时自动查询公开航路，失败时回退本地航路记忆',
      prepare: '开始准备',
      preparing: '正在获取数据…',
      cancel: '取消',
      refresh: '重新获取',
      export: '导出 Markdown',
      exportError: '导出失败，未能生成 Markdown 文件。',
      exportStarted: '已请求下载 Markdown；若未开始，请检查浏览器下载权限。',
      loading: '正在获取天气、通告、公开航路与 Windy 天气图…',
      loadingHint: '正在请求 METAR / TAF、SIGMET、NOTAM、公开航路计划与 Windy 天气图；首次截取 Windy 可能需一两分钟，已生成的截图会复用。',
      errorTitle: '准备失败',
      validationTitle: '请检查输入',
      errorStale: '当前仍显示上一次成功获取的结果，可能已过期。',
      retry: '重试',
      emptyTitle: '填写航班信息，开始航前准备',
      emptyA: '填写起降机场与航班时段；备降场和情报区链可选。',
      emptyB: '一次获取 METAR / TAF、SIGMET 与公开 NOTAM，并按航班时段筛选。',
      emptyC: '每条结果保留来源、发布时间与有效时段；可导出 Markdown。',
      limitsTitle: '数据边界',
      limitPublic: 'NOTAM 仅来自 notams.online（FAA 源）单平台，可能缺中国机场运行限制类通告。',
      limitModules: '公司门户、Flysmart 机场图与 PPT 讲评尚未接入。',
      limitCompany: '仅作班前准备辅助，不替代公司放行系统与最新有效 PIB。',
      resultTitle: '航前准备结果',
      generated: '生成于',
      windowFlight: '筛选时段：航班时段',
      windowNow: '筛选时段：当前时段（未填写航班时刻）',
      flightLabel: '航班',
      dateLabel: '日期',
      airportsLabel: '起降',
      altnDestLabel: '目的地备降',
      altnEnrouteLabel: '航路备降',
      etdLabel: '起飞',
      etaLabel: '到达',
      beijing: '北京时间',
      notProvided: '未提供',
      unknownTime: '时间未知',
      sourceLabel: '来源',
      sourceStatusTitle: '数据源状态',
      sourceMetar: 'METAR',
      sourceTaf: 'TAF',
      sourceNotam: 'NOTAM',
      sourceSigmet: 'SIGMET',
      sourceRoute: '公开航路',
      sourceOk: '成功',
      sourcePartial: '部分成功',
      sourceError: '失败',
      sourceSkipped: '未启用',
      sourceSigmetSkipped: '已跳过（缺情报区）',
      sourceMetarDetail: '{received}/{requested} 机场',
      sourceNotamDetail: '{ok}/{requested} 位置 · {items} 条',
      sourceSigmetDetail: '{matched} 条',
      sourceRouteDetail: '{routes} 条',
      sourceRouteDetailMemory: '{routes} 条（记忆回退）',
      sourceCity: '城市预报',
      sourceCityDetail: '{received}/{requested} 机场',
      sourceWindy: 'Windy 天气图',
      sourceWindyDetail: '{images} 张',
      sourceErrorDetail: '错误：{error}',
      sourceWeatherProvider: 'aviationweather.gov',
      sourceNotamProvider: 'notams.online（FAA 源）',
      weatherTitle: '天气',
      weatherSubtitle: 'METAR / TAF / SIGMET · 来源 aviationweather.gov',
      metar: 'METAR',
      taf: 'TAF',
      observed: '观测',
      issued: '发布',
      valid: '有效',
      notAvailable: '未获取',
      wind: '风',
      visibility: '能见度',
      weatherPhenomena: '天气',
      clouds: '云',
      temperature: '温度',
      qnh: '气压',
      cityForecastTitle: '城市预报（地面参考）',
      cityForecastSubtitle: '航班计划距当前约 {hours} 小时（超过 24 小时）· 仅列温度、风、能见度（如有）、降水 · 来源 Open-Meteo',
      cityForecastWindow: '预报时段：{start} → {end}（北京时间）',
      cityForecastWindowUtc: 'UTC：{start} → {end}',
      cityForecastTempValue: '{min}～{max} ℃',
      cityForecastWindSpeed: '{min}–{max} m/s',
      cityForecastWindCalm: '{speed} m/s',
      cityForecastWindGust: '阵风最高 {gust} m/s',
      cityForecastVisibilityValue: '{min}–{max} km',
      cityForecastPrecip: '降水',
      cityForecastPrecipProb: '最大概率 {prob}%',
      cityForecastUnavailable: '未取得城市预报',
      cityForecastPartial: '预报覆盖不完整',
      cityForecastNoElements: '暂无关键要素数据',
      cityForecastSource: 'Open-Meteo',
      cityForecastGroundReference: '地面参考',
      windyTitle: 'Windy 天气图',
      windySubtitle: '来源 Windy · 按起降机场近似航线取景 · 每图层预计起飞/落地各一张',
      windyStep: 'Windy 步长 {time}',
      windyUtcTime: '世界时 {time}',
      windyLayerRainthunder: 'Rain, thunder',
      windyLayerFlightdangers: 'Flight dangers',
      windyLayerCat: 'Clear air turbulence (FL300–FL450)',
      windySlotEtd: '预计起飞',
      windySlotEta: '预计落地',
      windDirNorth: '北风',
      windDirNortheast: '东北风',
      windDirEast: '东风',
      windDirSoutheast: '东南风',
      windDirSouth: '南风',
      windDirSouthwest: '西南风',
      windDirWest: '西风',
      windDirNorthwest: '西北风',
      windDirVariable: '风向多变',
      precipDrizzle: '毛毛雨',
      precipFreezingDrizzle: '冻毛毛雨',
      precipRain: '雨',
      precipFreezingRain: '冻雨',
      precipSnow: '雪',
      precipRainShowers: '阵雨',
      precipSnowShowers: '阵雪',
      precipThunderstorm: '雷暴',
      precipGeneric: '降水',
      raw: '原始报文',
      sigmetTitle: 'SIGMET',
      sigmetScope: '筛选情报区',
      sigmetNone: '航班时段内没有匹配的活跃 SIGMET。',
      sigmetNoFirs: '未确定情报区，SIGMET 未筛选。',
      sigmetSourceUser: '用户填写',
      sigmetSourceNotam: '机场通告 Q 行',
      sigmetSourceBoth: '用户填写 + 机场通告 Q 行',
      sigmetSourceNone: '无',
      notamTitle: '航行通告',
      notamSubtitle: '来源 notams.online（FAA 源）· 公开单平台，须以公司放行系统及最新 PIB 复核',
      notamFocus: '重点（红/黄）',
      notamAll: '全部',
      notamEmptyFocus: '筛选时段内没有红/黄级通告，可切换“全部”查看。',
      notamEmptyAll: '筛选时段内没有匹配的通告。',
      notamCount: '共 {total} 条',
      notamGroupCount: '{count} 条',
      notamFailedLocations: '以下位置的 NOTAM 获取失败：',
      notamSeverityRed: '红',
      notamSeverityYellow: '黄',
      notamSeverityGreen: '绿',
      catRunway: '跑道',
      catTaxiway: '滑行道',
      catNavaid: '导航设施',
      catLighting: '灯光',
      catApproach: '进近程序',
      catServices: '机场服务',
      catAirspace: '空域/活动',
      catObstacle: '障碍物',
      catOther: '其他',
      notamSchedule: '时间表',
      notamScheduleCover: '覆盖航班时段',
      notamScheduleNoCover: '不覆盖航班时段',
      notamScheduleUnknown: '时间表未识别，需人工核对',
      notamSource: '来源',
      notamIssued: '发布',
      notamValid: '有效',
      notamRaw: '查看原文',
      notamPermanent: '长期有效（PERM）',
      notamExcluded: '已排除航段外 {outside} 条、时间表不覆盖 {schedule} 条',
      notamTruncated: '当前展示 {displayed} 条（共 {total} 条，重点优先）。',
      showMore: '展开全部（{count} 条）',
      showLess: '收起',
      routeTitle: '航路与备降',
      routeNone: '未填写计划航路。',
      alternatesAutoTitle: '航路备降场（自动选场，共 {count} 个候选）',
      sideLeft: '左侧',
      sideRight: '右侧',
      sideOnRoute: '航路上',
      bigCity: '大城市',
      altnWeatherGreen: '绿·VMC/风小',
      altnWeatherYellow: '黄·部分时段天气差',
      altnWeatherRed: '红·IMC/大风',
      firsLabel: '情报区',
      advisoryTitle: '提示',
      advCompanySystems: '公司门户、Flysmart 机场图与 PPT 讲评尚未接入；本版本为公开数据辅助。',
      advNotamPublic: 'NOTAM 仅来自 notams.online（FAA 源）单平台；公开渠道可能缺中国机场运行限制类通告，须以公司放行系统与最新 PIB 复核。',
      advNoWindow: '未填写起飞/到达时间，NOTAM 与 SIGMET 按当前时段筛选。',
      advLead24: '航班计划距当前约 {hours} 小时（超过 24 小时）；当前 TAF/SIGMET 可能尚未覆盖，已附城市预报（地面参考；仅温度、风、能见度、降水），机场运行仍以最新 TAF/METAR 为准。',
      advPastWindow: '航班时刻已早于当前时刻，请确认是否为历史航班。',
      advWeatherErrors: '有 {count} 项天气数据获取失败。',
      advNotamErrors: '有 {count} 个位置的 NOTAM 获取失败，通告覆盖存在缺口。',
      advDUnknown: '有 {count} 条通告的 D) 时间表未识别，已按黄级保留并需人工核对。',
      advChineseTime: '部分通告正文为中文；原文中的时间可能按北京时间表述，请按原文口径核对。',
      advSigmetNotIncluded: '未确定可用情报区，SIGMET 未筛选；填写情报区链可启用。',
      advSigmetScopeNotam: '未填写沿途情报区链，SIGMET 仅按机场通告 Q 行推导的情报区筛选，沿途可能漏检；填写完整情报区链可覆盖航路。',
      advNotamTruncated: 'NOTAM 数量超过返回上限，仅展示重点优先的前 {displayed} 条（共 {total} 条）。',
      advSigmetErrors: 'SIGMET 数据获取失败，当前结果不包含 SIGMET 结论。',
      advRouteMemory: '公开航路在线查询未成功（{error}），已回退本地航路记忆，共 {count} 条航路。',
      advRouteUnavailable: '公开航路在线查询未成功（{error}），本地航路记忆中该起降航线没有航路。',
      advRouteMemoryError: '航路记忆文件异常：{error}。',
      advCityForecastIncomplete: '有 {count} 个机场的城市预报不完整或未取得，详见城市预报部分。',
      advWindyIncomplete: 'Windy 天气图未完整生成：{error}。',
      advEnrouteAlternatesAuto: '已自动选择 {count} 个航路备降场（优先大城市、航路左右侧 1000 海里内），并代入天气与通告。',
      disclaimer: '本材料仅作航前准备辅助，不是正式签派放行依据；以公司放行系统与最新有效 PIB 为准。',
      footerVersion: '插件版本 {version}',
      roleDep: '起飞机场',
      roleArr: '到达机场',
      roleAltnDest: '目的地备降',
      roleAltnEnroute: '航路备降',
      roleAirport: '机场',
      errRequired: '请填写起飞机场和到达机场的 4 位 ICAO 代码。',
      errIcao: '机场代码须为 4 位字母或数字。',
      errIcaoList: '备降场代码须为 4 位 ICAO，并以逗号分隔。',
      errFirList: '情报区代码须为 4 位字母或数字，并以逗号分隔。',
      errTimePair: '起飞和到达北京时间请同时填写，或同时留空。',
      errTimeFormat: '北京时间格式不正确。',
      errTimeOrder: '到达北京时间必须晚于起飞北京时间。',
      errDate: '航班日期格式应为 YYYY-MM-DD。',
      errTooManyCodes: '代码数量超过上限，请减少备降场或情报区数量。',
      errTooManyLocations: '机场数量超过上限，请减少备降场。',
      errAllSources: '天气与 NOTAM 数据均获取失败；请稍后重试，或检查本机网络后重新获取。',
      errInvalidRequest: '请求内容无效，请检查输入后重试。',
      errPrepareFailed: '生成航前简报失败，请稍后重试。',
      errNetwork: '无法连接到插件数据接口，请确认插件已启用并重试。',
    }

    const en = {
      nav: 'dispatch 航前准备',
      pageTitle: 'dispatch 航前准备',
      pageSubtitle: 'Preflight preparation · weather / NOTAMs / route',
      version: 'v1.7.0',
      formTitle: 'Flight',
      formHint: 'Flight times are entered in Beijing time; results also show UTC.',
      example: 'Fill example',
      flightNo: 'Flight number',
      flightNoPh: 'e.g. CZ674',
      flightNoAutoHint: 'Enter a complete flight number to auto-fill the airports (e.g. CZ674)',
      routeLookupLoading: 'Looking up the flight’s airports…',
      routeLookupPreparing: 'Looking up flight…',
      routeLookupSuccess: 'Filled {dep} → {arr} from adsbdb.com; verify',
      routeLookupManual: 'Found {dep} → {arr}, but the airport fields were edited manually; not overwritten',
      routeLookupNotFound: 'No route found for this flight number; enter the airports manually (adsbdb.com)',
      routeLookupError: 'Flight route lookup failed; enter the airports manually',
      scheduleLookupLoading: 'Looking up scheduled times…',
      scheduleLookupLoadingCsair: 'Looking up scheduled times (will try the China Southern website if needed)…',
      scheduleLookupPreparing: 'Looking up times…',
      scheduleLookupSuccess: 'Filled scheduled times: departure {dep} / arrival {arr} (Beijing time, source {source}; verify)',
      scheduleLookupManual: 'Found scheduled times (departure {dep} / arrival {arr}, Beijing time, source {source}), but the time fields were edited manually; not overwritten',
      scheduleLookupNotFound: 'No matching scheduled times found for this date; enter them manually (tried {sources})',
      scheduleLookupError: 'Scheduled-time lookup failed; enter the times manually',
      scheduleLookupErrorWithSources: 'Scheduled-time lookup failed; enter the times manually (tried {sources})',
      scheduleLookupFlightNotFound: 'Could not resolve this flight number, so no schedule lookup was made; check the flight number or enter the times manually',
      scheduleLookupQuery: 'Look up scheduled times',
      scheduleLookupRefresh: 'Refresh scheduled times',
      scheduleSourceFlightStats: 'FlightStats',
      scheduleSourceCsair: 'China Southern website',
      flightDate: 'Flight date (Beijing time)',
      aircraft: 'Aircraft (default A350-900)',
      aircraftPh: 'A350-900',
      tail: 'Tail number (optional)',
      tailPh: 'e.g. B32CR',
      depIcao: 'Departure (ICAO)',
      depPh: 'e.g. EGLL',
      arrIcao: 'Arrival (ICAO)',
      arrPh: 'e.g. ZBAD',
      altnDest: 'Destination alternates',
      altnDestPh: 'ICAO, comma-separated, e.g. EHAM,LFPG',
      altnEnroute: 'En-route alternates',
      altnEnroutePh: 'ICAO, comma-separated, e.g. EKCH',
      etdUtc: 'Departure (Beijing time)',
      etaUtc: 'Arrival (Beijing time)',
      timeHint: 'Beijing time; both may be left blank to use the current window. A flight number and date auto-fill the scheduled times.',
      firCodes: 'En-route FIR chain (recommended)',
      firCodesPh: 'ICAO, comma-separated, e.g. EGTT,EETT,ZBPE',
      firHint: 'When empty, SIGMET uses only FIRs derived from airport NOTAM Q-lines; en-route coverage may be missed.',
      route: 'Manual route / notes (optional)',
      routePh: 'Optional manual route or notes. On “Prepare briefing”, the public route is looked up automatically and the local route memory is used if that fails.',
      prepare: 'Prepare briefing',
      preparing: 'Fetching data…',
      cancel: 'Cancel',
      refresh: 'Refresh',
      export: 'Export Markdown',
      exportError: 'Could not generate the Markdown export.',
      exportStarted: 'Markdown download requested; if it did not start, check the browser download settings.',
      loading: 'Fetching weather, NOTAMs, public route and Windy weather map…',
      loadingHint: 'Requesting METAR / TAF, SIGMET, NOTAM, the public route plan and Windy weather map; the first Windy capture can take a minute or two, then cached images are reused.',
      errorTitle: 'Preparation failed',
      validationTitle: 'Check the form',
      errorStale: 'Still showing the last successful result; it may be out of date.',
      retry: 'Retry',
      emptyTitle: 'Enter a flight to prepare the preflight briefing',
      emptyA: 'Provide departure, arrival, and the flight window; alternates and FIRs are optional.',
      emptyB: 'Fetch METAR / TAF, SIGMET and public NOTAMs, filtered to the flight window.',
      emptyC: 'Every result keeps its source, issue time and validity window; Markdown export is available.',
      limitsTitle: 'Data boundaries',
      limitPublic: 'NOTAMs come only from notams.online (FAA source), one public platform; operational restrictions for Chinese airports may be missing.',
      limitModules: 'Company portals, Flysmart charts, and PPT briefing generation are not connected yet.',
      limitCompany: 'For preparation support only; not an official dispatch release. Verify against the company system and the latest PIB.',
      resultTitle: 'Preflight result',
      generated: 'Generated',
      windowFlight: 'Window: flight schedule',
      windowNow: 'Window: current time (no flight schedule entered)',
      flightLabel: 'Flight',
      dateLabel: 'Date',
      airportsLabel: 'Route',
      altnDestLabel: 'Destination alternates',
      altnEnrouteLabel: 'En-route alternates',
      etdLabel: 'Departure',
      etaLabel: 'Arrival',
      beijing: 'Beijing time',
      notProvided: 'Not provided',
      unknownTime: 'Time unknown',
      sourceLabel: 'Source',
      sourceStatusTitle: 'Data sources',
      sourceMetar: 'METAR',
      sourceTaf: 'TAF',
      sourceNotam: 'NOTAM',
      sourceSigmet: 'SIGMET',
      sourceRoute: 'Public route',
      sourceOk: 'OK',
      sourcePartial: 'Partial',
      sourceError: 'Failed',
      sourceSkipped: 'Not enabled',
      sourceSigmetSkipped: 'Skipped (no FIRs)',
      sourceMetarDetail: '{received}/{requested} airports',
      sourceNotamDetail: '{ok}/{requested} locations · {items} notices',
      sourceSigmetDetail: '{matched} notices',
      sourceRouteDetail: '{routes} route(s)',
      sourceRouteDetailMemory: '{routes} route(s), memory fallback',
      sourceCity: 'City forecast',
      sourceCityDetail: '{received}/{requested} airports',
      sourceWindy: 'Windy weather map',
      sourceWindyDetail: '{images} image(s)',
      sourceErrorDetail: 'Error: {error}',
      sourceWeatherProvider: 'aviationweather.gov',
      sourceNotamProvider: 'notams.online (FAA source)',
      weatherTitle: 'Weather',
      weatherSubtitle: 'METAR / TAF / SIGMET · source aviationweather.gov',
      metar: 'METAR',
      taf: 'TAF',
      observed: 'Observed',
      issued: 'Issued',
      valid: 'Valid',
      notAvailable: 'Not available',
      wind: 'Wind',
      visibility: 'Visibility',
      weatherPhenomena: 'Weather',
      clouds: 'Clouds',
      temperature: 'Temperature',
      qnh: 'Pressure',
      cityForecastTitle: 'City forecast (ground reference)',
      cityForecastSubtitle: 'Flight plan is about {hours} h ahead (>24 h) · temperature, wind, visibility (if available), precipitation only · Source: Open-Meteo',
      cityForecastWindow: 'Forecast window: {start} → {end} (Beijing time)',
      cityForecastWindowUtc: 'UTC: {start} → {end}',
      cityForecastTempValue: '{min}–{max} °C',
      cityForecastWindSpeed: '{min}–{max} m/s',
      cityForecastWindCalm: '{speed} m/s',
      cityForecastWindGust: 'gusts up to {gust} m/s',
      cityForecastVisibilityValue: '{min}–{max} km',
      cityForecastPrecip: 'Precipitation',
      cityForecastPrecipProb: 'max probability {prob}%',
      cityForecastUnavailable: 'City forecast unavailable',
      cityForecastPartial: 'Partial forecast coverage',
      cityForecastNoElements: 'No key elements available',
      cityForecastSource: 'Open-Meteo',
      cityForecastGroundReference: 'ground reference',
      windyTitle: 'Windy weather map',
      windySubtitle: 'Source: Windy · framed around the departure/arrival route · one image per layer at ETD and ETA',
      windyStep: 'Windy step {time}',
      windyUtcTime: 'UTC {time}',
      windyLayerRainthunder: 'Rain, thunder',
      windyLayerFlightdangers: 'Flight dangers',
      windyLayerCat: 'Clear air turbulence (FL300–FL450)',
      windySlotEtd: 'Expected departure',
      windySlotEta: 'Expected arrival',
      windDirNorth: 'Northerly',
      windDirNortheast: 'Northeasterly',
      windDirEast: 'Easterly',
      windDirSoutheast: 'Southeasterly',
      windDirSouth: 'Southerly',
      windDirSouthwest: 'Southwesterly',
      windDirWest: 'Westerly',
      windDirNorthwest: 'Northwesterly',
      windDirVariable: 'Variable',
      precipDrizzle: 'drizzle',
      precipFreezingDrizzle: 'freezing drizzle',
      precipRain: 'rain',
      precipFreezingRain: 'freezing rain',
      precipSnow: 'snow',
      precipRainShowers: 'rain showers',
      precipSnowShowers: 'snow showers',
      precipThunderstorm: 'thunderstorm',
      precipGeneric: 'precipitation',
      raw: 'Raw report',
      sigmetTitle: 'SIGMET',
      sigmetScope: 'FIR filter',
      sigmetNone: 'No matching active SIGMET during the flight window.',
      sigmetNoFirs: 'No FIRs could be determined, so SIGMET was not filtered.',
      sigmetSourceUser: 'user input',
      sigmetSourceNotam: 'airport NOTAM Q-lines',
      sigmetSourceBoth: 'user input + airport NOTAM Q-lines',
      sigmetSourceNone: 'none',
      notamTitle: 'NOTAMs',
      notamSubtitle: 'Source: notams.online (FAA source) · public single platform; verify with the company system and latest PIB',
      notamFocus: 'Key (red/yellow)',
      notamAll: 'All',
      notamEmptyFocus: 'No red/yellow notices in the flight window. Switch to “All” to see everything.',
      notamEmptyAll: 'No matching NOTAMs in the flight window.',
      notamCount: '{total} notices',
      notamGroupCount: '{count} notices',
      notamFailedLocations: 'NOTAM retrieval failed for these locations:',
      notamSeverityRed: 'Red',
      notamSeverityYellow: 'Yellow',
      notamSeverityGreen: 'Green',
      catRunway: 'Runway',
      catTaxiway: 'Taxiway',
      catNavaid: 'Navaid',
      catLighting: 'Lighting',
      catApproach: 'Approach',
      catServices: 'Services',
      catAirspace: 'Airspace/activity',
      catObstacle: 'Obstacle',
      catOther: 'Other',
      notamSchedule: 'Schedule',
      notamScheduleCover: 'covers the flight window',
      notamScheduleNoCover: 'does not cover the flight window',
      notamScheduleUnknown: 'schedule not understood; verify manually',
      notamSource: 'Source',
      notamIssued: 'Issued',
      notamValid: 'Valid',
      notamRaw: 'View original',
      notamPermanent: 'Permanent (PERM)',
      notamExcluded: 'Excluded {outside} outside the flight window and {schedule} outside the schedule',
      notamTruncated: 'Showing {displayed} of {total} notices, key items first.',
      showMore: 'Show all ({count})',
      showLess: 'Show less',
      routeTitle: 'Route and alternates',
      routeNone: 'No planned route entered.',
      alternatesAutoTitle: 'En-route alternates (auto-selected, {count} candidates)',
      sideLeft: 'left',
      sideRight: 'right',
      sideOnRoute: 'on-route',
      bigCity: 'major city',
      altnWeatherGreen: 'green · VMC / light wind',
      altnWeatherYellow: 'yellow · partly bad weather',
      altnWeatherRed: 'red · IMC / strong wind',
      firsLabel: 'FIRs',
      advisoryTitle: 'Notes',
      advCompanySystems: 'Company portals, Flysmart charts, and PPT briefings are not connected yet; this version is public-data support.',
      advNotamPublic: 'NOTAMs come only from notams.online (FAA source), one public platform. Operational restrictions for Chinese airports may be missing; verify with the company release system and latest PIB.',
      advNoWindow: 'No departure/arrival time was entered, so NOTAM and SIGMET are filtered to the current window.',
      advLead24: 'The flight is about {hours} hours away (>24 h); current TAF/SIGMET may not cover it yet. City forecasts are included as ground reference (temperature, wind, visibility, precipitation only); aerodrome conditions remain governed by the latest TAF/METAR.',
      advPastWindow: 'The flight time is already in the past; confirm this is an historical flight.',
      advWeatherErrors: '{count} weather request(s) failed.',
      advNotamErrors: 'NOTAM retrieval failed for {count} location(s); coverage may be incomplete.',
      advDUnknown: '{count} notice(s) have an unrecognised D) schedule and were kept as yellow for manual verification.',
      advChineseTime: 'Some notices are written in Chinese; times in the original text may be Beijing time. Verify against the source wording.',
      advSigmetNotIncluded: 'No usable FIRs were determined, so SIGMET was not filtered. Enter the FIR chain to enable it.',
      advSigmetScopeNotam: 'No en-route FIR chain was entered, so SIGMET is filtered only by FIRs derived from airport NOTAM Q-lines; en-route coverage may be missed. Enter the full FIR chain for route coverage.',
      advNotamTruncated: 'The NOTAM list exceeded the return limit; only the first {displayed} of {total} notices are shown, key items first.',
      advSigmetErrors: 'SIGMET retrieval failed; this result contains no SIGMET assessment.',
      advRouteMemory: 'Public route lookup failed ({error}); using {count} remembered route(s).',
      advRouteUnavailable: 'Public route lookup failed ({error}) and no remembered routes exist for this city pair.',
      advRouteMemoryError: 'Route memory file problem: {error}.',
      advCityForecastIncomplete: 'City forecast was incomplete or unavailable for {count} airport(s); see the city forecast section.',
      advWindyIncomplete: 'Windy weather map was not fully generated: {error}.',
      advEnrouteAlternatesAuto: 'Auto-selected {count} en-route alternate(s) (preferring major cities, within 1000 nm on either side of the route) and included them in weather/NOTAM.',
      disclaimer: 'For preflight preparation support only. This is not an official dispatch release; use the company system and latest valid PIB.',
      footerVersion: 'Plugin version {version}',
      roleDep: 'Departure',
      roleArr: 'Arrival',
      roleAltnDest: 'Destination alternate',
      roleAltnEnroute: 'En-route alternate',
      roleAirport: 'Airport',
      errRequired: 'Enter 4-character ICAO codes for departure and arrival.',
      errIcao: 'Airport codes must have 4 letters or digits.',
      errIcaoList: 'Alternate codes must be 4-character ICAO codes separated by commas.',
      errFirList: 'FIR codes must have 4 letters or digits and be separated by commas.',
      errTimePair: 'Enter both departure and arrival times in Beijing time, or leave both empty.',
      errTimeFormat: 'The Beijing time format is invalid.',
      errTimeOrder: 'Arrival time must be later than departure time (Beijing time).',
      errDate: 'Flight date must use YYYY-MM-DD.',
      errTooManyCodes: 'Too many codes; remove some alternates or FIRs.',
      errTooManyLocations: 'Too many airports; remove some alternates.',
      errAllSources: 'Weather and NOTAM retrieval both failed. Try again, or check this machine’s network connection.',
      errInvalidRequest: 'The request is invalid. Check the form and try again.',
      errPrepareFailed: 'Could not build the preflight briefing. Try again.',
      errNetwork: 'Could not reach the plugin data endpoint. Confirm the plugin is enabled and try again.',
    }

    const FALLBACK = zh
    const WINDOW_FLIGHT = 'flight'
    const ROLE_KEYS = { dep: 'roleDep', arr: 'roleArr', altnDest: 'roleAltnDest', altnEnroute: 'roleAltnEnroute' }
    const SOURCE_KEYS = { metar: 'sourceMetar', taf: 'sourceTaf', notam: 'sourceNotam', sigmet: 'sourceSigmet', route: 'sourceRoute', city: 'sourceCity', windy: 'sourceWindy' }
    const STATUS_KEYS = { ok: 'sourceOk', partial: 'sourcePartial', error: 'sourceError', skipped: 'sourceSkipped' }
    const SEVERITY_KEYS = { red: 'notamSeverityRed', yellow: 'notamSeverityYellow', green: 'notamSeverityGreen' }
    const CATEGORY_KEYS = {
      runway: 'catRunway', taxiway: 'catTaxiway', navaid: 'catNavaid', lighting: 'catLighting',
      approach: 'catApproach', services: 'catServices', airspace: 'catAirspace', obstacle: 'catObstacle', other: 'catOther',
    }
    const STATUS_COLORS = {
      ok: 'var(--dsw-alias-state-success-primary)',
      partial: 'var(--dsw-alias-state-warn-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      skipped: 'var(--dsw-alias-state-idle-primary)',
    }
    const SEVERITY_COLORS = {
      red: 'var(--dsw-alias-state-error-primary)',
      yellow: 'var(--dsw-alias-state-warn-primary)',
      green: 'var(--dsw-alias-state-success-primary)',
    }
    const ADVISORY_KEYS = {
      'company-systems': 'advCompanySystems',
      'notam-public-only': 'advNotamPublic',
      'no-flight-window': 'advNoWindow',
      'lead-over-24h': 'advLead24',
      'past-flight-window': 'advPastWindow',
      'weather-errors': 'advWeatherErrors',
      'notam-errors': 'advNotamErrors',
      'notam-d-unknown': 'advDUnknown',
      'chinese-notam-time': 'advChineseTime',
      'sigmet-not-included': 'advSigmetNotIncluded',
      'sigmet-scope-notam-only': 'advSigmetScopeNotam',
      'notam-truncated': 'advNotamTruncated',
      'sigmet-errors': 'advSigmetErrors',
      'route-memory-fallback': 'advRouteMemory',
      'route-unavailable': 'advRouteUnavailable',
      'route-memory-error': 'advRouteMemoryError',
      'city-forecast-incomplete': 'advCityForecastIncomplete',
      'windy-incomplete': 'advWindyIncomplete',
      'enroute-alternates-auto': 'advEnrouteAlternatesAuto',
    }
    const WINDY_LAYER_KEYS = {
      rainthunder: 'windyLayerRainthunder',
      flightdangers: 'windyLayerFlightdangers',
      cat: 'windyLayerCat',
    }
    const WINDY_SLOT_KEYS = { etd: 'windySlotEtd', eta: 'windySlotEta' }
    const ALTN_WEATHER_KEYS = { green: 'altnWeatherGreen', yellow: 'altnWeatherYellow', red: 'altnWeatherRed' }
    const CITY_WIND_DIRECTION_KEYS = {
      north: 'windDirNorth',
      northeast: 'windDirNortheast',
      east: 'windDirEast',
      southeast: 'windDirSoutheast',
      south: 'windDirSouth',
      southwest: 'windDirSouthwest',
      west: 'windDirWest',
      northwest: 'windDirNorthwest',
      variable: 'windDirVariable',
    }
    const CITY_PRECIPITATION_TYPE_KEYS = {
      drizzle: 'precipDrizzle',
      'freezing-drizzle': 'precipFreezingDrizzle',
      rain: 'precipRain',
      'freezing-rain': 'precipFreezingRain',
      snow: 'precipSnow',
      'rain-showers': 'precipRainShowers',
      'snow-showers': 'precipSnowShowers',
      thunderstorm: 'precipThunderstorm',
      precipitation: 'precipGeneric',
    }
    const SERVER_ERROR_KEYS = {
      'missing-dep': 'errRequired',
      'missing-arr': 'errRequired',
      'invalid-icao': 'errIcao',
      'invalid-code': 'errIcaoList',
      'too-many-codes': 'errTooManyCodes',
      'invalid-date': 'errDate',
      'too-many-airports': 'errTooManyLocations',
      'too-many-notam-locations': 'errTooManyLocations',
      'partial-window': 'errTimePair',
      'invalid-time': 'errTimeFormat',
      'invalid-window': 'errTimeOrder',
      'all-sources-unavailable': 'errAllSources',
      'invalid-body': 'errInvalidRequest',
      'prepare-failed': 'errPrepareFailed',
    }

    const STYLE = `
.dp-root { height: 100%; min-height: 0; overflow: auto; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-sizing: border-box; }
.dp-root *, .dp-root *::before, .dp-root *::after { box-sizing: border-box; }
.dp-shell { max-width: 1460px; margin: 0 auto; padding: calc(var(--dsh-frame-top-clearance, 48px) + 6px) 24px 36px; }
.dp-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; margin-bottom: 16px; }
.dp-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.dp-title { margin: 0; font-size: 24px; line-height: 1.2; font-weight: 650; letter-spacing: -0.01em; }
.dp-version { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dp-subtitle { margin: 6px 0 0; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.dp-layout { display: grid; grid-template-columns: minmax(280px, 344px) minmax(0, 1fr); gap: 16px; align-items: start; }
.dp-main { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.dp-result { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.dp-panel { min-width: 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); padding: 16px; }
.dp-panel-title { margin: 0; font-size: 15px; line-height: 1.35; font-weight: 650; }
.dp-panel-subtitle { margin: 5px 0 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dp-form-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.dp-form { margin-top: 14px; display: flex; flex-direction: column; gap: 10px; }
.dp-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.dp-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dp-label { font-size: 12px; line-height: 1.3; color: var(--dsw-alias-label-secondary); }
.dp-input, .dp-textarea { width: 100%; min-width: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.4; outline: none; }
.dp-input { height: 34px; padding: 0 9px; }
.dp-textarea { min-height: 74px; padding: 8px 9px; resize: vertical; }
.dp-input::placeholder, .dp-textarea::placeholder { color: var(--dsw-alias-label-secondary); opacity: .72; }
.dp-input:disabled, .dp-textarea:disabled { opacity: .65; cursor: not-allowed; }
.dp-input:focus-visible, .dp-textarea:focus-visible { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.dp-help { margin-top: 2px; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.dp-btn { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 12px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap; }
.dp-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dp-btn:focus-visible, .dp-btn-link:focus-visible, .dp-seg:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dp-btn:disabled { opacity: .5; cursor: default; }
.dp-btn-primary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-weight: 600; }
.dp-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.dp-btn-ghost { border-color: var(--dsw-alias-border-l2); }
.dp-btn-link { padding: 0; height: 22px; border: 0; border-radius: 4px; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 12px; cursor: pointer; }
.dp-btn-link:hover { text-decoration: underline; }
.dp-form-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 2px; }
.dp-form-actions .dp-btn-primary { flex: 1 1 auto; }
.dp-limit-box { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dp-limit-title { font-size: 12px; font-weight: 600; margin: 0 0 6px; }
.dp-list { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.dp-list li + li { margin-top: 3px; }
.dp-loading { display: flex; flex-direction: column; gap: 8px; }
.dp-loading-title { margin: 0; font-size: 13px; font-weight: 600; }
.dp-progress { height: 2px; border-radius: 1px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 15%, transparent); }
.dp-progress::after { content: ''; display: block; width: 34%; height: 100%; background: var(--dsw-alias-brand-primary); animation: dp-slide 1.1s ease-in-out infinite; }
@keyframes dp-slide { 0% { transform: translateX(-120%); } 100% { transform: translateX(320%); } }
.dp-refresh { display: flex; align-items: center; gap: 10px; padding: 10px 14px; }
.dp-refresh .dp-progress { flex: 1; }
.dp-refresh span { font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dp-alert { display: flex; flex-direction: column; gap: 4px; padding: 11px 13px; border-left: 3px solid; border-radius: 6px; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 6%, transparent); }
.dp-alert-warn { border-left-color: var(--dsw-alias-state-warn-primary); }
.dp-alert-error { border-left-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); }
.dp-alert-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; }
.dp-alert-body { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; overflow-wrap: anywhere; }
.dp-alert-list { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.dp-alert-list li { overflow-wrap: anywhere; }
.dp-empty { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 36px 24px; }
.dp-empty-icon { color: var(--dsw-alias-brand-primary); }
.dp-empty-title { margin: 10px 0 0; font-size: 16px; font-weight: 650; }
.dp-empty-list { margin: 16px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; max-width: 560px; text-align: left; font-size: 13px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.dp-empty-list li { display: flex; gap: 8px; }
.dp-empty-list li::before { content: '•'; color: var(--dsw-alias-brand-primary); font-weight: 700; }
.dp-route-summary { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
.dp-route-designator { font-size: 19px; line-height: 1.3; font-weight: 650; letter-spacing: .01em; }
.dp-route-meta { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dp-route-times { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dp-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.dp-row-between { justify-content: space-between; }
.dp-row-wrap { flex-wrap: wrap; }
.dp-row-left { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; }
.dp-meta { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dp-section-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.dp-section-title { margin: 0; font-size: 15px; line-height: 1.35; font-weight: 650; }
.dp-section-subtitle { margin: 5px 0 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dp-chip { display: inline-flex; align-items: center; gap: 4px; min-height: 22px; padding: 1px 7px; border: 1px solid; border-radius: 999px; font-size: 11px; line-height: 1.4; white-space: nowrap; }
.dp-chip-neutral { border-color: var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: transparent; }
.dp-chip-status { border-color: var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.dp-data-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 7px; }
.dp-data-chip { border-color: var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-base); }
.dp-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: currentColor; flex: none; }
.dp-source-list { display: flex; flex-direction: column; margin-top: 10px; }
.dp-source-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; padding: 8px 0; border-top: 1px solid var(--dsw-alias-border-l1); }
.dp-source-row:first-child { border-top: 0; }
.dp-source-name { display: inline-flex; align-items: center; gap: 7px; min-width: 82px; font-size: 12px; font-weight: 650; }
.dp-source-detail { flex: 1 1 180px; min-width: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dp-source-error { margin-top: 2px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }
.dp-source-time { font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dp-weather-card { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dp-city-forecast { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dp-city-title { margin: 0; font-size: 14px; font-weight: 650; }
.dp-city-forecast .dp-weather-card { margin-top: 10px; padding-top: 10px; }
.dp-windy-layer { margin-top: 14px; }
.dp-windy-layer-title { margin: 0 0 6px; font-size: 13px; font-weight: 650; }
.dp-windy-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; }
.dp-windy-figure { margin: 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; overflow: hidden; background: var(--dsw-alias-bg-layer-2); }
.dp-windy-img { display: block; width: 100%; height: auto; }
.dp-windy-caption { padding: 6px 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); border-top: 1px solid var(--dsw-alias-border-l1); overflow-wrap: anywhere; }
.dp-weather-card:first-of-type { margin-top: 12px; }
.dp-weather-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dp-airport-code { font-size: 15px; line-height: 1.3; font-weight: 650; letter-spacing: .02em; }
.dp-weather-block { margin-top: 8px; }
.dp-weather-label { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; font-size: 12px; line-height: 1.45; }
.dp-strong { font-weight: 650; color: var(--dsw-alias-label-primary); }
.dp-subtle { color: var(--dsw-alias-label-secondary); }
.dp-raw { margin: 6px 0 0; padding: 9px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; overflow-x: auto; }
.dp-raw-scroll { max-height: 230px; overflow: auto; }
.dp-details { margin-top: 7px; }
.dp-details summary { cursor: pointer; color: var(--dsw-alias-brand-primary); font-size: 12px; line-height: 1.4; }
.dp-details summary:hover { text-decoration: underline; }
.dp-details[open] summary { margin-bottom: 4px; }
.dp-sigmet-card { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dp-sigmet-title { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 0; font-size: 13px; font-weight: 650; }
.dp-sigmet-meta { margin-top: 4px; }
.dp-segmented { display: inline-flex; padding: 2px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.dp-seg { height: 26px; padding: 0 9px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; line-height: 1; cursor: pointer; white-space: nowrap; }
.dp-seg[aria-pressed="true"] { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); font-weight: 600; }
.dp-notam-group { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dp-group-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dp-group-title { margin: 0; font-size: 14px; line-height: 1.35; font-weight: 650; }
.dp-notam-list { display: flex; flex-direction: column; gap: 8px; margin-top: 9px; }
.dp-notam-item { padding: 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); }
.dp-notam-summary { margin: 7px 0; font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.dp-notam-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  .dp-route-text { margin-top: 10px; max-height: 560px; overflow: auto; }
  .dp-alternates { margin-top: 4px; }
  .dp-alternates-list { margin: 6px 0 0; padding-left: 18px; }
  .dp-alternates-item { margin: 2px 0; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
  .dp-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; vertical-align: middle; }
  .dp-dot-red { background: #e5484d; }
  .dp-dot-yellow { background: #f5a524; }
  .dp-dot-green { background: #30a46c; }
.dp-footer { display: flex; flex-direction: column; gap: 4px; padding-top: 12px; border-top: 1px solid var(--dsw-alias-border-l1); font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dp-details-limits { margin-top: 0; padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dp-details-limits summary { font-size: 12px; font-weight: 600; }
@media (max-width: 980px) {
  .dp-layout { grid-template-columns: minmax(0, 1fr); }
  .dp-shell { padding-left: 16px; padding-right: 16px; }
}
@media (max-width: 640px) {
  .dp-shell { padding: calc(var(--dsh-frame-top-clearance, 48px) + 4px) 12px 24px; }
  .dp-header { flex-direction: column; gap: 8px; }
  .dp-title { font-size: 21px; }
  .dp-grid-2 { grid-template-columns: minmax(0, 1fr); }
  .dp-section-head { flex-direction: column; }
  .dp-panel { padding: 13px; }
}
@media (prefers-reduced-motion: reduce) {
  .dp-progress::after { animation: none; width: 100%; opacity: .55; }
}
`

    function fallbackTranslate(key) {
      return FALLBACK[key] || key
    }

    function makeTranslate(t) {
      return (key, vars) => {
        let value
        try {
          value = typeof t === 'function' ? t(key) : undefined
        } catch {
          value = undefined
        }
        if (typeof value !== 'string' || value === '' || value === key) value = fallbackTranslate(key)
        if (vars && typeof value === 'string') {
          value = value.replace(/\{(\w+)\}/gu, (match, name) => (
            vars[name] == null ? match : String(vars[name])
          ))
        }
        return value
      }
    }

    function pad(value) {
      return String(value).padStart(2, '0')
    }

    function dateInBeijing(date = new Date()) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(date)
      const map = {}
      for (const part of parts) if (part.type !== 'literal') map[part.type] = part.value
      return `${map.year}-${map.month}-${map.day}`
    }

    function formatUtc(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return `${date.toISOString().slice(0, 16).replace('T', ' ')}Z`
    }

    function alternateNameMap(alternates) {
      const map = {}
      if (Array.isArray(alternates?.selected)) {
        for (const item of alternates.selected) {
          if (item.icao && item.name) map[item.icao] = item.name
        }
      }
      return map
    }

    function formatIcaoListWithNames(codes, alternates) {
      const map = alternateNameMap(alternates)
      return (codes || []).map(code => (map[code] ? `${code}（${map[code]}）` : code)).join(', ')
    }

    function airportLabel(icao, nameMap) {
      return nameMap?.[icao] ? `${icao}（${nameMap[icao]}）` : icao
    }

    function formatBeijing(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(date)
      const map = {}
      for (const part of parts) if (part.type !== 'literal') map[part.type] = part.value
      return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}`
    }

    function toUtcIso(date) {
      return date.toISOString()
    }

    function isoFromUtcInput(value) {
      if (!value) return null
      const text = String(value).trim()
      if (text === '') return null
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(text)) return `${text}:00Z`
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/u.test(text)) return `${text}Z`
      return text
    }

    function beijingInputFromUtcIso(value) {
      if (!value) return ''
      const date = new Date(isoFromUtcInput(value))
      if (Number.isNaN(date.getTime())) return ''
      return new Date(date.getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 16)
    }

    function utcIsoFromBeijingInput(value) {
      const text = String(value || '').trim()
      if (text === '') return null
      const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/u.exec(text)
      if (!match) return null
      const utcMs = Date.UTC(
        Number(match[1]), Number(match[2]) - 1, Number(match[3]),
        Number(match[4]), Number(match[5]), Number(match[6] || 0),
      ) - BEIJING_OFFSET_MS
      return new Date(utcMs).toISOString()
    }

    function listOf(value) {
      return String(value || '').split(/[\s,;，；/]+/u).map(item => item.trim()).filter(Boolean)
    }

    function normalizeFlightNumber(value) {
      return String(value || '').toUpperCase().replace(/[\s-]+/gu, '').slice(0, 16)
    }

    function isCsairFlightNumber(value) {
      return /^(?:CZ|CSN)\d{1,5}$/u.test(normalizeFlightNumber(value))
    }

    function validCodeList(value) {
      return listOf(value).every(item => ICAO_RE.test(item.toUpperCase()))
    }

    function roleText(role, tr) {
      return tr(ROLE_KEYS[role] || 'roleAirport')
    }

    function categoryText(category, tr) {
      return tr(CATEGORY_KEYS[category] || 'catOther')
    }

    function severityText(severity, tr) {
      return tr(SEVERITY_KEYS[severity] || severity)
    }

    function scheduleLabel(item, tr) {
      if (!item.scheduleText) return ''
      if (item.scheduleUnknown || item.scheduleStatus === 'unknown') return tr('notamScheduleUnknown')
      if (item.scheduleOverlap === true) return tr('notamScheduleCover')
      if (item.scheduleOverlap === false) return tr('notamScheduleNoCover')
      return tr('notamScheduleUnknown')
    }

    function scheduleSourceName(source, tr) {
      return source === 'csair.com' ? tr('scheduleSourceCsair') : tr('scheduleSourceFlightStats')
    }

    function advisoryText(advisory, tr) {
      const key = ADVISORY_KEYS[advisory.code]
      return key ? tr(key, advisory.params || {}) : String(advisory.code || '')
    }

    function sourceDetail(source, tr) {
      const counts = source.counts || {}
      if (source.id === 'metar' || source.id === 'taf') {
        return tr('sourceMetarDetail', { received: counts.received ?? 0, requested: counts.requested ?? 0 })
      }
      if (source.id === 'notam') {
        return tr('sourceNotamDetail', {
          ok: counts.locationsOk ?? 0,
          requested: counts.locationsRequested ?? 0,
          items: counts.items ?? 0,
        })
      }
      if (source.id === 'sigmet') return tr('sourceSigmetDetail', { matched: counts.matched ?? 0 })
      if (source.id === 'route') {
        return tr(counts.memory ? 'sourceRouteDetailMemory' : 'sourceRouteDetail', { routes: counts.routes ?? 0 })
      }
      if (source.id === 'city') {
        return tr('sourceCityDetail', { received: counts.received ?? 0, requested: counts.requested ?? 0 })
      }
      if (source.id === 'windy') {
        return tr('sourceWindyDetail', { images: counts.images ?? 0 })
      }
      return ''
    }

    function sourceStatus(source, tr) {
      if (source.id === 'sigmet' && source.status === 'skipped') return tr('sourceSigmetSkipped')
      return tr(STATUS_KEYS[source.status] || source.status)
    }

    function localizeError(error, tr) {
      const key = error?.code ? SERVER_ERROR_KEYS[error.code] : null
      if (key) return tr(key)
      const message = error?.message ? error.message : String(error)
      if (/Failed to fetch|NetworkError|fetch failed|Load failed/iu.test(message)) return tr('errNetwork')
      return message
    }

    function readStoredForm() {
      const base = {
        flightNo: '',
        date: dateInBeijing(new Date()),
        aircraft: DEFAULT_AIRCRAFT,
        tail: '',
        depIcao: '',
        arrIcao: '',
        altnDest: '',
        altnEnroute: '',
        etdUtc: '',
        etaUtc: '',
        firCodes: '',
        route: '',
      }
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (!raw) return base
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object') return base
        const next = { ...base }
        for (const key of Object.keys(base)) {
          if (typeof parsed[key] === 'string') next[key] = parsed[key]
        }
        if (!String(next.aircraft || '').trim()) next.aircraft = DEFAULT_AIRCRAFT
        if (!next.date) next.date = base.date
        return next
      } catch {
        return base
      }
    }

    function readStoredResult() {
      try {
        const raw = window.localStorage.getItem(RESULT_STORAGE_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw)
        if (!parsed || typeof parsed !== 'object' || parsed.ok !== true) return null
        if (!parsed.input || typeof parsed.input !== 'object') return null
        if (typeof parsed.markdown !== 'string') return null
        return parsed
      } catch {
        return null
      }
    }

    function saveStoredResult(resultValue) {
      try {
        window.localStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(resultValue))
      } catch {
        // Local storage quota or unavailability; the in-memory result still renders.
      }
    }

    function validateForm(form, tr) {
      const dep = String(form.depIcao || '').trim().toUpperCase()
      const arr = String(form.arrIcao || '').trim().toUpperCase()
      if (!dep || !arr) return tr('errRequired')
      if (!ICAO_RE.test(dep) || !ICAO_RE.test(arr)) return tr('errIcao')
      if (!validCodeList(form.altnDest) || !validCodeList(form.altnEnroute)) return tr('errIcaoList')
      if (!validCodeList(form.firCodes)) return tr('errFirList')
      const etdText = String(form.etdUtc || '').trim()
      const etaText = String(form.etaUtc || '').trim()
      if (Boolean(etdText) !== Boolean(etaText)) return tr('errTimePair')
      if (etdText && etaText) {
        const etd = new Date(isoFromUtcInput(etdText))
        const eta = new Date(isoFromUtcInput(etaText))
        if (Number.isNaN(etd.getTime()) || Number.isNaN(eta.getTime())) return tr('errTimeFormat')
        if (eta.getTime() <= etd.getTime()) return tr('errTimeOrder')
      }
      return null
    }

    function fileStamp() {
      const date = new Date()
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(date)
      const map = {}
      for (const part of parts) if (part.type !== 'literal') map[part.type] = part.value
      return `${map.year}${map.month}${map.day}-${map.hour}${map.minute}`
    }

    function PlaneGlyph({ size = 18 }) {
      return h('svg', {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'currentColor',
        'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      }, h('path', {
        d: 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-4.5L21 16z',
      }))
    }

    function SidebarIcon({ size = 18 }) {
      return h(PlaneGlyph, { size })
    }

    function Field({ label, hint, children }) {
      return h('label', { className: 'dp-field' },
        h('span', { className: 'dp-label' }, label),
        children,
        hint ? h('span', { className: 'dp-help' }, hint) : null)
    }

    function SourceRow({ source, tr }) {
      const color = STATUS_COLORS[source.status] || 'var(--dsw-alias-state-idle-primary)'
      return h('div', { className: 'dp-source-row' },
        h('div', { className: 'dp-source-name' },
          h('span', { className: 'dp-dot', style: { color } }),
          tr(SOURCE_KEYS[source.id] || source.id)),
        h('div', { className: 'dp-source-detail' },
          `${sourceStatus(source, tr)}${sourceDetail(source, tr) ? ` · ${sourceDetail(source, tr)}` : ''}`,
          source.error ? h('div', { className: 'dp-source-error' }, tr('sourceErrorDetail', { error: source.error })) : null),
        h('div', { className: 'dp-source-time' }, formatUtc(source.fetchedAt)))
    }

    function decodedChips(decoded, tr) {
      if (!decoded) return null
      const items = []
      if (decoded.wind) items.push([tr('wind'), decoded.wind])
      if (decoded.visibility) items.push([tr('visibility'), decoded.visibility])
      if (Array.isArray(decoded.weather) && decoded.weather.length) items.push([tr('weatherPhenomena'), decoded.weather.join(' ')])
      if (Array.isArray(decoded.clouds) && decoded.clouds.length) items.push([tr('clouds'), decoded.clouds.join(' ')])
      if (decoded.temperature) items.push([tr('temperature'), decoded.temperature])
      if (decoded.qnh) items.push([tr('qnh'), decoded.qnh])
      if (items.length === 0) return null
      return h('div', { className: 'dp-data-chips' }, items.map(([label, value]) => (
        h('span', { key: label, className: 'dp-chip dp-data-chip' }, `${label} ${value}`)
      )))
    }

    function cityWindText(wind, tr) {
      const parts = []
      const directionKey = CITY_WIND_DIRECTION_KEYS[wind.directionKey]
      if (directionKey) parts.push(tr(directionKey))
      parts.push(wind.minMs === wind.maxMs
        ? tr('cityForecastWindCalm', { speed: wind.maxMs })
        : tr('cityForecastWindSpeed', { min: wind.minMs, max: wind.maxMs }))
      if (wind.maxGustMs != null) parts.push(tr('cityForecastWindGust', { gust: wind.maxGustMs }))
      return parts.join(' ')
    }

    function cityPrecipitationText(precipitation, tr) {
      const parts = [`${precipitation.totalMm} mm`]
      if (precipitation.maxProbabilityPercent != null) {
        parts.push(tr('cityForecastPrecipProb', { prob: precipitation.maxProbabilityPercent }))
      }
      if (Array.isArray(precipitation.types) && precipitation.types.length > 0) {
        parts.push(precipitation.types.map(type => tr(CITY_PRECIPITATION_TYPE_KEYS[type] || type)).join(' / '))
      }
      return parts.join(' · ')
    }

    function CityForecastCard({ airport, tr, nameMap }) {
      const role = roleText(airport.role, tr)
      if (airport.status === 'error' || airport.status === 'not-covered') {
        return h('article', { className: 'dp-weather-card' },
          h('div', { className: 'dp-weather-head' },
            h('strong', { className: 'dp-airport-code' }, airportLabel(airport.icao, nameMap)),
            h('span', { className: 'dp-chip dp-chip-neutral' }, role)),
          h('div', { className: 'dp-meta', style: { marginTop: '6px' } },
            `${tr('cityForecastUnavailable')}${airport.error ? `：${airport.error}` : ''}`))
      }
      const items = []
      if (airport.temperature) {
        items.push([tr('temperature'), tr('cityForecastTempValue', {
          min: airport.temperature.minC,
          max: airport.temperature.maxC,
        })])
      }
      if (airport.wind) items.push([tr('wind'), cityWindText(airport.wind, tr)])
      if (airport.visibilityKm) {
        items.push([tr('visibility'), tr('cityForecastVisibilityValue', {
          min: airport.visibilityKm.minKm,
          max: airport.visibilityKm.maxKm,
        })])
      }
      if (airport.precipitation) {
        items.push([tr('cityForecastPrecip'), cityPrecipitationText(airport.precipitation, tr)])
      }
      return h('article', { className: 'dp-weather-card' },
        h('div', { className: 'dp-weather-head' },
          h('strong', { className: 'dp-airport-code' }, airportLabel(airport.icao, nameMap)),
          h('span', { className: 'dp-chip dp-chip-neutral' }, role)),
        items.length > 0
          ? h('div', { className: 'dp-data-chips' }, items.map(([label, value]) => (
              h('span', { key: label, className: 'dp-chip dp-data-chip' }, `${label} ${value}`)
            )))
          : h('div', { className: 'dp-meta', style: { marginTop: '6px' } }, tr('cityForecastNoElements')),
        airport.status === 'partial' && airport.error
          ? h('div', { className: 'dp-meta', style: { marginTop: '6px', color: 'var(--dsw-alias-state-warn-primary)' } },
              `${tr('cityForecastPartial')}：${airport.error}`)
          : null,
        h('div', { className: 'dp-meta', style: { marginTop: '6px' } },
          `${tr('sourceLabel')} ${tr('cityForecastSource')} · ${tr('cityForecastGroundReference')}`))
    }

    function WindySection({ windy, tr }) {
      const images = Array.isArray(windy.images) ? windy.images : []
      const byLayer = new Map()
      for (const image of images) {
        const list = byLayer.get(image.layer) || []
        list.push(image)
        byLayer.set(image.layer, list)
      }
      return h('div', { className: 'dp-city-forecast dp-windy' },
        h('h4', { className: 'dp-city-title' }, tr('windyTitle')),
        h('p', { className: 'dp-meta', style: { margin: '5px 0 2px' } }, tr('windySubtitle')),
        windy.status !== 'ok' && windy.error
          ? h('p', { className: 'dp-meta', style: { margin: '0', color: 'var(--dsw-alias-state-warn-primary)' } }, windy.error)
          : null,
        [...byLayer.entries()].map(([layer, items]) => {
          const layerLabel = tr(WINDY_LAYER_KEYS[layer] || layer)
          return h('div', { key: layer, className: 'dp-windy-layer' },
            h('div', { className: 'dp-windy-layer-title' }, layerLabel),
            h('div', { className: 'dp-windy-row' },
              items.map(image => {
                const slotLabel = tr(WINDY_SLOT_KEYS[image.slot] || image.slot)
                return h('figure', { key: `${layer}:${image.slot}`, className: 'dp-windy-figure' },
                  h('img', {
                    src: image.url,
                    alt: `${layerLabel} ${slotLabel}`,
                    className: 'dp-windy-img',
                    loading: 'lazy',
                  }),
                  h('figcaption', { className: 'dp-windy-caption' },
                    `${slotLabel} · ${tr('windyUtcTime', { time: formatUtc(image.timeUtc) })}`))
              })))
        }))
    }

    function WeatherCard({ airport, tr, nameMap }) {
      const metar = airport.metar
      const taf = airport.taf
      const metarTime = metar?.observedAt ? `${tr('observed')} ${formatUtc(metar.observedAt)}` : tr('notAvailable')
      const tafTime = taf
        ? `${tr('issued')} ${formatUtc(taf.issuedAt) || tr('unknownTime')} · ${tr('valid')} ${formatUtc(taf.validFrom) || tr('unknownTime')} → ${formatUtc(taf.validTo) || tr('unknownTime')}`
        : tr('notAvailable')
      return h('article', { className: 'dp-weather-card' },
        h('div', { className: 'dp-weather-head' },
          h('strong', { className: 'dp-airport-code' }, airportLabel(airport.icao, nameMap)),
          h('span', { className: 'dp-chip dp-chip-neutral' }, roleText(airport.role, tr))),
        metar
          ? h('div', { className: 'dp-weather-block' },
              h('div', { className: 'dp-weather-label' },
                h('span', { className: 'dp-strong' }, tr('metar')),
                h('span', { className: 'dp-subtle' }, metarTime)),
              decodedChips(metar.decoded, tr),
              h('pre', { className: 'dp-raw' }, metar.raw))
          : h('div', { className: 'dp-weather-block' },
              h('div', { className: 'dp-weather-label' },
                h('span', { className: 'dp-strong' }, tr('metar')),
                h('span', { className: 'dp-subtle' }, metarTime))),
        taf
          ? h('div', { className: 'dp-weather-block' },
              h('div', { className: 'dp-weather-label' },
                h('span', { className: 'dp-strong' }, tr('taf')),
                h('span', { className: 'dp-subtle' }, tafTime)),
              h('pre', { className: 'dp-raw dp-raw-scroll' }, taf.raw))
          : h('div', { className: 'dp-weather-block' },
              h('div', { className: 'dp-weather-label' },
                h('span', { className: 'dp-strong' }, tr('taf')),
                h('span', { className: 'dp-subtle' }, tafTime))),
        h('div', { className: 'dp-meta', style: { marginTop: '6px' } },
          `${tr('sourceLabel')} ${tr('sourceWeatherProvider')}`))
    }

    function SigmetCard({ sigmet, tr }) {
      return h('article', { className: 'dp-sigmet-card' },
        h('div', { className: 'dp-sigmet-title' },
          h('span', null, sigmet.fir || 'FIR'),
          h('span', { className: 'dp-chip dp-chip-status' }, sigmet.hazard || 'SIGMET'),
          sigmet.qualifier ? h('span', { className: 'dp-subtle', style: { fontWeight: 400 } }, sigmet.qualifier) : null),
        h('div', { className: 'dp-meta dp-sigmet-meta' },
          `${sigmet.firName || 'FIR'} · ${tr('valid')} ${formatUtc(sigmet.validFrom) || tr('unknownTime')} → ${formatUtc(sigmet.validTo) || tr('unknownTime')} · ${tr('sourceLabel')} ${tr('sourceWeatherProvider')}`),
        sigmet.raw ? h('details', { className: 'dp-details' },
          h('summary', null, tr('raw')),
          h('pre', { className: 'dp-raw dp-raw-scroll' }, sigmet.raw)) : null)
    }

    function NotamItem({ item, tr }) {
      const color = SEVERITY_COLORS[item.severity] || 'var(--dsw-alias-label-secondary)'
      const text = String(item.summary || '')
      const preview = text.length > 900 ? `${text.slice(0, 900)}…` : text
      const validity = item.permanent
        ? tr('notamPermanent')
        : `${formatUtc(item.startUtc) || tr('unknownTime')} → ${formatUtc(item.endUtc) || tr('unknownTime')}`
      const schedule = scheduleLabel(item, tr)
      return h('article', { className: 'dp-notam-item' },
        h('div', { className: 'dp-row dp-row-left' },
          h('span', {
            className: 'dp-chip',
            style: {
              color,
              borderColor: color,
              background: `color-mix(in srgb, ${color} 12%, transparent)`,
              fontWeight: 600,
            },
          }, severityText(item.severity, tr)),
          h('strong', { style: { fontSize: '12px' } }, item.id),
          h('span', { className: 'dp-subtle', style: { fontSize: '11px' } }, item.location)),
        h('p', { className: 'dp-notam-summary' }, preview || '—'),
        h('div', { className: 'dp-notam-chips' },
          (item.categories || []).map(category => (
            h('span', { key: category, className: 'dp-chip dp-chip-neutral' }, categoryText(category, tr))
          ))),
        h('div', { className: 'dp-meta', style: { marginTop: '7px' } },
          `${tr('notamIssued')} ${formatUtc(item.issuedAt) || tr('unknownTime')} · ${tr('notamValid')} ${validity} · ${tr('notamSource')} ${tr('sourceNotamProvider')}`),
        item.scheduleText
          ? h('div', { className: 'dp-meta', style: { marginTop: '3px' } },
              `${tr('notamSchedule')} D) ${item.scheduleText}${schedule ? `（${schedule}）` : ''}`)
          : null,
        item.raw ? h('details', { className: 'dp-details' },
          h('summary', null, tr('notamRaw')),
          h('pre', { className: 'dp-raw dp-raw-scroll' }, item.raw)) : null)
    }

    function NotamGroup({ location, role, items, tr, nameMap }) {
      const [expanded, setExpanded] = React.useState(items.length <= 6)
      const visible = expanded ? items : items.slice(0, 6)
      return h('section', { className: 'dp-notam-group' },
        h('div', { className: 'dp-group-head' },
          h('div', { className: 'dp-row dp-row-left' },
            h('h4', { className: 'dp-group-title' }, airportLabel(location, nameMap)),
            role ? h('span', { className: 'dp-chip dp-chip-neutral' }, roleText(role, tr)) : null),
          h('span', { className: 'dp-meta' }, tr('notamGroupCount', { count: items.length }))),
        h('div', { className: 'dp-notam-list' },
          visible.map(item => h(NotamItem, { key: item.key || `${item.location}:${item.id}`, item, tr }))),
        items.length > 6
          ? h('button', {
              type: 'button',
              className: 'dp-btn-link',
              style: { marginTop: '8px' },
              onClick: () => setExpanded(!expanded),
            }, expanded ? tr('showLess') : tr('showMore', { count: items.length }))
          : null)
    }

    function DispatchPage(props) {
      const tr = makeTranslate(props.t)
      const [form, setForm] = React.useState(readStoredForm)
      const [result, setResult] = React.useState(readStoredResult)
      const [error, setError] = React.useState(null)
      const [loading, setLoading] = React.useState(false)
      const [notamFilter, setNotamFilter] = React.useState('focus')
      const [exportDone, setExportDone] = React.useState(false)
      const [routeLookup, setRouteLookup] = React.useState({ status: 'idle' })
      const [scheduleLookup, setScheduleLookup] = React.useState({ status: 'idle' })
      const [scheduleLookupNonce, setScheduleLookupNonce] = React.useState(0)
      const requestRef = React.useRef(null)
      const routeTouchedRef = React.useRef(false)
      const timeTouchedRef = React.useRef(false)
      const flightNoKey = normalizeFlightNumber(form.flightNo)
      const lastFlightNoRef = React.useRef(flightNoKey)
      const scheduleKey = flightNoKey && /^\d{4}-\d{2}-\d{2}$/u.test(form.date) ? `${flightNoKey}|${form.date}` : ''
      const lastScheduleKeyRef = React.useRef(scheduleKey)
      const lastScheduleNonceRef = React.useRef(scheduleLookupNonce)
      const routeLookupBusy = routeLookup.status === 'loading'
      const scheduleLookupBusy = scheduleLookup.status === 'loading'
      const lookupBusy = routeLookupBusy || scheduleLookupBusy

      React.useEffect(() => {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(form))
        } catch {
          // Local storage can be unavailable in restricted browser contexts.
        }
      }, [form])

      React.useEffect(() => () => {
        if (requestRef.current) {
          const controller = requestRef.current
          requestRef.current = null
          controller.abort()
        }
      }, [])

      React.useEffect(() => {
        const flightNo = flightNoKey
        if (flightNo === lastFlightNoRef.current) return undefined
        lastFlightNoRef.current = flightNo
        setRouteLookup({ status: 'idle' })
        if (!flightNo || !FLIGHT_NUMBER_RE.test(flightNo)) return undefined
        routeTouchedRef.current = false
        setRouteLookup({ status: 'loading' })
        setForm(previous => ({ ...previous, depIcao: '', arrIcao: '' }))
        let cancelled = false
        const controller = new AbortController()
        const timer = window.setTimeout(async () => {
          if (cancelled) return
          try {
            const response = await fetch(LOOKUP_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ flightNo }),
              signal: controller.signal,
            })
            let body
            try {
              body = await response.json()
            } catch {
              throw new Error(`HTTP ${response.status}`)
            }
            if (!response.ok || body.ok !== true) throw new Error(body.error || `HTTP ${response.status}`)
            if (cancelled || controller.signal.aborted) return
            if (!body.found) {
              setRouteLookup({ status: 'notfound' })
              return
            }
            const dep = String(body.origin?.icao || '').toUpperCase()
            const arr = String(body.destination?.icao || '').toUpperCase()
            if (!ICAO_RE.test(dep) || !ICAO_RE.test(arr)) {
              setRouteLookup({ status: 'notfound' })
              return
            }
            if (routeTouchedRef.current) {
              setRouteLookup({ status: 'manual', dep, arr })
              return
            }
            setForm(previous => ({ ...previous, depIcao: dep, arrIcao: arr }))
            setRouteLookup({ status: 'success', dep, arr })
          } catch (err) {
            if (cancelled || controller.signal.aborted) return
            setRouteLookup({ status: 'error' })
          }
        }, 700)
        return () => {
          cancelled = true
          window.clearTimeout(timer)
          controller.abort()
        }
      }, [flightNoKey])

      React.useEffect(() => {
        const key = scheduleKey
        if (key === lastScheduleKeyRef.current && scheduleLookupNonce === lastScheduleNonceRef.current) return undefined
        lastScheduleKeyRef.current = key
        lastScheduleNonceRef.current = scheduleLookupNonce
        setScheduleLookup({ status: 'idle' })
        timeTouchedRef.current = false
        setForm(previous => ({ ...previous, etdUtc: '', etaUtc: '' }))
        if (!key) return undefined
        const [flightNo, date] = key.split('|')
        if (!flightNo || !date || !FLIGHT_NUMBER_RE.test(flightNo)) return undefined
        setScheduleLookup({ status: 'loading' })
        let cancelled = false
        const controller = new AbortController()
        const timer = window.setTimeout(async () => {
          if (cancelled) return
          try {
            const response = await fetch(LOOKUP_SCHEDULE_ROUTE, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ flightNo, date }),
              signal: controller.signal,
            })
            let body
            try {
              body = await response.json()
            } catch {
              throw new Error(`HTTP ${response.status}`)
            }
            if (!response.ok || body.ok !== true) throw new Error(body.error || `HTTP ${response.status}`)
            if (cancelled || controller.signal.aborted) return
            const sourcesTried = Array.isArray(body.sourcesTried) ? body.sourcesTried.map(String) : undefined
            const source = String(body.source || 'flightstats.com')
            if (!body.found) {
              setScheduleLookup({
                status: body.reason === 'flight-not-found' ? 'flight-not-found'
                  : body.reason === 'upstream-unavailable' ? 'error'
                    : 'notfound',
                sourcesTried,
              })
              return
            }
            const dep = String(body.departureUtc || '')
            const arr = String(body.arrivalUtc || '')
            if (!dep || !arr || Number.isNaN(new Date(dep).getTime()) || Number.isNaN(new Date(arr).getTime())) {
              setScheduleLookup({ status: 'notfound', sourcesTried })
              return
            }
            if (timeTouchedRef.current) {
              setScheduleLookup({ status: 'manual', dep, arr, source })
              return
            }
            setForm(previous => ({ ...previous, etdUtc: dep, etaUtc: arr }))
            setScheduleLookup({ status: 'success', dep, arr, source })
          } catch (err) {
            if (cancelled || controller.signal.aborted) return
            setScheduleLookup({ status: 'error' })
          }
        }, 700)
        return () => {
          cancelled = true
          window.clearTimeout(timer)
          controller.abort()
        }
      }, [scheduleKey, scheduleLookupNonce])

      const update = (key) => (event) => {
        const value = event.target.value
        if (key === 'depIcao' || key === 'arrIcao') {
          routeTouchedRef.current = true
          setRouteLookup(previous => previous.status === 'loading' ? previous : { status: 'idle' })
        }
        setForm(previous => ({ ...previous, [key]: value }))
        setError(previous => (previous && previous.kind === 'validation' ? null : previous))
      }

      const updateBeijingTime = (key) => (event) => {
        const iso = utcIsoFromBeijingInput(event.target.value)
        timeTouchedRef.current = true
        setScheduleLookup(previous => previous.status === 'loading' ? previous : { status: 'idle' })
        setForm(previous => ({ ...previous, [key]: iso || '' }))
        setError(previous => (previous && previous.kind === 'validation' ? null : previous))
      }

      const querySchedule = () => {
        if (loading || lookupBusy) return
        setScheduleLookupNonce(previous => previous + 1)
      }

      const fillExample = () => {
        const now = new Date()
        const exampleDate = dateInBeijing(now)
        const etd = new Date(now.getTime() + 2 * 60 * 60 * 1000)
        const eta = new Date(now.getTime() + 12 * 60 * 60 * 1000)
        lastFlightNoRef.current = normalizeFlightNumber(EXAMPLE_FLIGHT_NO)
        lastScheduleKeyRef.current = `${normalizeFlightNumber(EXAMPLE_FLIGHT_NO)}|${exampleDate}`
        lastScheduleNonceRef.current = scheduleLookupNonce
        routeTouchedRef.current = true
        timeTouchedRef.current = true
        setRouteLookup({ status: 'idle' })
        setScheduleLookup({ status: 'idle' })
        setForm({
          flightNo: EXAMPLE_FLIGHT_NO,
          date: exampleDate,
          aircraft: DEFAULT_AIRCRAFT,
          tail: '',
          depIcao: 'EGLL',
          arrIcao: 'ZBAD',
          altnDest: 'EHAM,LFPG',
          altnEnroute: 'EKCH',
          etdUtc: toUtcIso(etd),
          etaUtc: toUtcIso(eta),
          firCodes: '',
          route: '',
        })
        setResult(null)
        setError(null)
        setNotamFilter('focus')
        setExportDone(false)
      }

      const runPrepare = async () => {
        if (lookupBusy) return
        const validation = validateForm(form, tr)
        if (validation) {
          setError({ title: tr('validationTitle'), message: validation, kind: 'validation' })
          return
        }
        if (requestRef.current) requestRef.current.abort()
        const controller = new AbortController()
        requestRef.current = controller
        setLoading(true)
        setError(null)
        setExportDone(false)
        const payload = {
          flightNo: form.flightNo,
          date: form.date,
          aircraft: form.aircraft,
          tail: form.tail,
          depIcao: form.depIcao,
          arrIcao: form.arrIcao,
          altnDest: form.altnDest,
          altnEnroute: form.altnEnroute,
          firCodes: form.firCodes,
          etdUtc: isoFromUtcInput(form.etdUtc),
          etaUtc: isoFromUtcInput(form.etaUtc),
          route: form.route,
        }
        try {
          const response = await fetch(ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
          })
          let body
          try {
            body = await response.json()
          } catch {
            throw new Error(`HTTP ${response.status}`)
          }
          if (!response.ok || body.ok !== true) {
            const failure = new Error(body.error || `HTTP ${response.status}`)
            failure.code = body.code
            throw failure
          }
          if (controller.signal.aborted) return
          setResult(body)
          saveStoredResult(body)
          if (!String(form.aircraft || '').trim()) {
            const resolvedAircraft = body.input?.aircraft || DEFAULT_AIRCRAFT
            setForm(previous => ({ ...previous, aircraft: resolvedAircraft }))
          }
          if (body.alternates?.autoFilled && Array.isArray(body.input?.altnEnroute) && body.input.altnEnroute.length > 0) {
            setForm(previous => ({ ...previous, altnEnroute: body.input.altnEnroute.join(', ') }))
          }
          setNotamFilter('focus')
          setExportDone(false)
        } catch (err) {
          if (controller.signal.aborted) return
          setError({
            title: tr('errorTitle'),
            message: localizeError(err, tr),
            kind: 'request',
            stale: Boolean(result),
          })
        } finally {
          if (requestRef.current === controller) {
            requestRef.current = null
            setLoading(false)
          }
        }
      }

      const cancelPrepare = () => {
        const controller = requestRef.current
        if (!controller) return
        requestRef.current = null
        controller.abort()
        setLoading(false)
        setError(null)
      }

      const handleSubmit = (event) => {
        event.preventDefault()
        if (!loading && !lookupBusy) runPrepare()
      }

      const handleExport = () => {
        if (loading) return
        if (!result || !result.markdown) {
          setError({ title: tr('errorTitle'), message: tr('exportError'), kind: 'export' })
          return
        }
        try {
          const blob = new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' })
          const url = URL.createObjectURL(blob)
          const anchor = document.createElement('a')
          const flight = result.input.flightNo || 'flight'
          anchor.href = url
          anchor.download = `${flight}_航前准备_${fileStamp()}.md`
          document.body.appendChild(anchor)
          anchor.click()
          anchor.remove()
          window.setTimeout(() => URL.revokeObjectURL(url), 1000)
          setError(previous => (previous && previous.kind === 'export' ? null : previous))
          setExportDone(true)
        } catch {
          setError({ title: tr('errorTitle'), message: tr('exportError'), kind: 'export' })
        }
      }

      const activeCounts = result?.notams?.counts || { total: 0, red: 0, yellow: 0, green: 0 }
      const focusCount = activeCounts.red + activeCounts.yellow
      const flightNoHint = (() => {
        const statusAttributes = { role: 'status', 'aria-live': 'polite' }
        switch (routeLookup.status) {
          case 'loading':
            return h('span', statusAttributes, tr('routeLookupLoading'))
          case 'success':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-success-primary)' },
            }, tr('routeLookupSuccess', { dep: routeLookup.dep, arr: routeLookup.arr }))
          case 'manual':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-warn-primary)' },
            }, tr('routeLookupManual', { dep: routeLookup.dep, arr: routeLookup.arr }))
          case 'notfound':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-warn-primary)' },
            }, tr('routeLookupNotFound'))
          case 'error':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-error-primary)' },
            }, tr('routeLookupError'))
          default:
            return h('span', statusAttributes, tr('flightNoAutoHint'))
        }
      })()

      const timeLookupHint = (() => {
        const statusAttributes = { role: 'status', 'aria-live': 'polite' }
        const triedSources = Array.from(new Set(
          (Array.isArray(scheduleLookup.sourcesTried) ? scheduleLookup.sourcesTried : [])
            .filter(source => typeof source === 'string' && source !== ''),
        )).map(source => scheduleSourceName(source, tr)).join(' / ')
        switch (scheduleLookup.status) {
          case 'loading':
            return h('span', statusAttributes, tr(isCsairFlightNumber(flightNoKey) ? 'scheduleLookupLoadingCsair' : 'scheduleLookupLoading'))
          case 'success':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-success-primary)' },
            }, tr('scheduleLookupSuccess', {
              dep: formatBeijing(scheduleLookup.dep),
              arr: formatBeijing(scheduleLookup.arr),
              source: scheduleSourceName(scheduleLookup.source, tr),
            }))
          case 'manual':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-warn-primary)' },
            }, tr('scheduleLookupManual', {
              dep: formatBeijing(scheduleLookup.dep),
              arr: formatBeijing(scheduleLookup.arr),
              source: scheduleSourceName(scheduleLookup.source, tr),
            }))
          case 'notfound':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-warn-primary)' },
            }, tr('scheduleLookupNotFound', { sources: triedSources || scheduleSourceName('flightstats.com', tr) }))
          case 'error':
            {
              const text = triedSources ? tr('scheduleLookupErrorWithSources', { sources: triedSources }) : tr('scheduleLookupError')
              return h('span', {
                ...statusAttributes,
                style: { color: 'var(--dsw-alias-state-error-primary)' },
              }, text)
            }
          case 'flight-not-found':
            return h('span', {
              ...statusAttributes,
              style: { color: 'var(--dsw-alias-state-warn-primary)' },
            }, tr('scheduleLookupFlightNotFound'))
          default:
            return null
        }
      })()

      const canQuerySchedule = Boolean(
        flightNoKey
        && FLIGHT_NUMBER_RE.test(flightNoKey)
        && /^\d{4}-\d{2}-\d{2}$/u.test(form.date)
        && !loading
        && !lookupBusy,
      )
      const scheduleQueryLabel = (scheduleLookup.status === 'success' || scheduleLookup.status === 'manual')
        ? tr('scheduleLookupRefresh')
        : tr('scheduleLookupQuery')

      const renderForm = () => h('aside', { className: 'dp-panel' },
        h('div', { className: 'dp-form-head' },
          h('div', null,
            h('h2', { className: 'dp-panel-title' }, tr('formTitle')),
            h('p', { className: 'dp-panel-subtitle' }, tr('formHint'))),
          h('button', { type: 'button', className: 'dp-btn-link', onClick: fillExample, disabled: loading }, tr('example'))),
        h('form', { className: 'dp-form', onSubmit: handleSubmit, 'aria-busy': loading ? 'true' : undefined },
          h('div', { className: 'dp-grid-2' },
            h(Field, { label: tr('flightNo'), hint: flightNoHint },
              h('input', {
                className: 'dp-input', value: form.flightNo, placeholder: tr('flightNoPh'),
                maxLength: 16, autoComplete: 'off', spellCheck: false, disabled: loading,
                'aria-busy': routeLookupBusy ? 'true' : undefined, onChange: update('flightNo'),
              })),
            h(Field, { label: tr('flightDate') },
              h('input', {
                className: 'dp-input', type: 'date', value: form.date, disabled: loading, onChange: update('date'),
              }))),
          h('div', { className: 'dp-grid-2' },
            h(Field, { label: tr('aircraft') },
              h('input', {
                className: 'dp-input', value: form.aircraft, placeholder: tr('aircraftPh'),
                maxLength: 32, autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('aircraft'),
              })),
            h(Field, { label: tr('tail') },
              h('input', {
                className: 'dp-input', value: form.tail, placeholder: tr('tailPh'),
                maxLength: 16, autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('tail'),
              }))),
          h('div', { className: 'dp-grid-2' },
            h(Field, { label: tr('depIcao') },
              h('input', {
                className: 'dp-input', value: form.depIcao, placeholder: tr('depPh'),
                maxLength: 4, autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('depIcao'),
              })),
            h(Field, { label: tr('arrIcao') },
              h('input', {
                className: 'dp-input', value: form.arrIcao, placeholder: tr('arrPh'),
                maxLength: 4, autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('arrIcao'),
              }))),
          h(Field, { label: tr('altnDest') },
            h('input', {
              className: 'dp-input', value: form.altnDest, placeholder: tr('altnDestPh'),
              autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('altnDest'),
            })),
          h(Field, { label: tr('altnEnroute') },
            h('input', {
              className: 'dp-input', value: form.altnEnroute, placeholder: tr('altnEnroutePh'),
              autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('altnEnroute'),
            })),
          h('div', { className: 'dp-grid-2' },
            h(Field, { label: tr('etdUtc') },
              h('input', {
                className: 'dp-input', type: 'datetime-local', step: '60', value: beijingInputFromUtcIso(form.etdUtc),
                disabled: loading, 'aria-busy': scheduleLookupBusy ? 'true' : undefined, onChange: updateBeijingTime('etdUtc'),
              })),
            h(Field, { label: tr('etaUtc') },
              h('input', {
                className: 'dp-input', type: 'datetime-local', step: '60', value: beijingInputFromUtcIso(form.etaUtc),
                disabled: loading, 'aria-busy': scheduleLookupBusy ? 'true' : undefined, onChange: updateBeijingTime('etaUtc'),
              }))),
          h('div', { className: 'dp-help' }, tr('timeHint')),
          timeLookupHint ? h('div', { className: 'dp-help' }, timeLookupHint) : null,
          canQuerySchedule
            ? h('div', { className: 'dp-help' },
                h('button', { type: 'button', className: 'dp-btn-link', onClick: querySchedule }, scheduleQueryLabel))
            : null,
          h(Field, { label: tr('firCodes'), hint: tr('firHint') },
            h('input', {
              className: 'dp-input', value: form.firCodes, placeholder: tr('firCodesPh'),
              autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('firCodes'),
            })),
          h(Field, { label: tr('route') },
            h('textarea', {
              className: 'dp-textarea', value: form.route, placeholder: tr('routePh'),
              rows: 3, autoComplete: 'off', spellCheck: false, disabled: loading, onChange: update('route'),
            })),
          h('div', { className: 'dp-form-actions' },
            h('button', {
              type: 'submit', className: 'dp-btn dp-btn-primary', disabled: loading || lookupBusy,
            }, loading ? tr('preparing')
              : routeLookupBusy ? tr('routeLookupPreparing')
                : scheduleLookupBusy ? tr('scheduleLookupPreparing')
                  : (result ? tr('refresh') : tr('prepare'))),
            loading ? h('button', {
              type: 'button', className: 'dp-btn dp-btn-ghost', onClick: cancelPrepare,
            }, tr('cancel')) : null),
          error && (!result || error.kind === 'validation')
            ? h('div', { style: { marginTop: '10px' } }, renderError())
            : null),
        h('div', { className: 'dp-limit-box' },
          h('div', { className: 'dp-limit-title' }, tr('limitsTitle')),
          h('ul', { className: 'dp-list' },
            h('li', null, tr('limitPublic')),
            h('li', null, tr('limitModules')),
            h('li', null, tr('limitCompany')))))

      const renderEmpty = () => h('section', { className: 'dp-panel dp-empty' },
        h('div', { className: 'dp-empty-icon' }, h(PlaneGlyph, { size: 36 })),
        h('h2', { className: 'dp-empty-title' }, tr('emptyTitle')),
        h('ul', { className: 'dp-empty-list' },
          h('li', null, tr('emptyA')),
          h('li', null, tr('emptyB')),
          h('li', null, tr('emptyC'))))

      const renderLoading = () => h('section', { className: 'dp-panel dp-loading', role: 'status' },
        h('div', { className: 'dp-progress' }),
        h('div', { className: 'dp-row dp-row-between' },
          h('h2', { className: 'dp-loading-title' }, tr('loading')),
          h('button', { type: 'button', className: 'dp-btn dp-btn-ghost', onClick: cancelPrepare }, tr('cancel'))),
        h('p', { className: 'dp-meta', style: { margin: 0 } }, tr('loadingHint')))

      const renderError = () => error ? h('div', { className: 'dp-alert dp-alert-error', role: 'alert' },
        h('div', { className: 'dp-alert-head' },
          h('strong', null, error.title),
          error.kind === 'request'
            ? h('button', { type: 'button', className: 'dp-btn-link', onClick: runPrepare, disabled: loading || lookupBusy }, tr('retry'))
            : null),
        h('div', { className: 'dp-alert-body' }, error.message),
        error.stale
          ? h('div', { className: 'dp-alert-body' }, tr('errorStale'))
          : null) : null

      const renderAdvisories = () => {
        const dynamic = (result?.advisories || []).filter(advisory => advisory.scope === 'dynamic')
        if (dynamic.length === 0) return null
        return h('div', { className: 'dp-alert dp-alert-warn' },
          h('strong', { style: { fontSize: '13px' } }, tr('advisoryTitle')),
          h('ul', { className: 'dp-alert-list' },
            dynamic.map(advisory => h('li', { key: advisory.code }, advisoryText(advisory, tr)))))
      }

      const renderSources = () => h('section', { className: 'dp-panel' },
        h('h3', { className: 'dp-section-title' }, tr('sourceStatusTitle')),
        h('div', { className: 'dp-source-list' },
          (result.sources || []).map(source => h(SourceRow, { key: source.id, source, tr }))))

      const renderWeather = () => {
        const weather = result.weather
        const scope = weather.sigmetScope
        const sourceKey = scope.source === 'user+notam' ? 'sigmetSourceBoth'
          : scope.source === 'user' ? 'sigmetSourceUser'
            : scope.source === 'notam' ? 'sigmetSourceNotam' : 'sigmetSourceNone'
        const cityForecast = result.cityForecast
        const windy = result.windy
        const nameMap = alternateNameMap(result.alternates)
        return h('section', { className: 'dp-panel' },
          h('h3', { className: 'dp-section-title' }, tr('weatherTitle')),
          h('p', { className: 'dp-section-subtitle' }, tr('weatherSubtitle')),
          weather.airports.map(airport => h(WeatherCard, { key: `${airport.icao}:${airport.role}`, airport, tr, nameMap })),
          cityForecast?.triggered
            ? h('div', { className: 'dp-city-forecast' },
                h('h4', { className: 'dp-city-title' }, tr('cityForecastTitle')),
                h('p', { className: 'dp-meta', style: { margin: '5px 0 2px' } },
                  tr('cityForecastSubtitle', { hours: cityForecast.leadHours })),
                h('p', { className: 'dp-meta', style: { margin: '0' } },
                  tr('cityForecastWindow', {
                    start: formatBeijing(cityForecast.windowStart),
                    end: formatBeijing(cityForecast.windowEnd),
                  })),
                h('p', { className: 'dp-meta', style: { margin: '0' } },
                  tr('cityForecastWindowUtc', {
                    start: formatUtc(cityForecast.windowStart),
                    end: formatUtc(cityForecast.windowEnd),
                  })),
                cityForecast.error
                  ? h('p', { className: 'dp-meta', style: { margin: '5px 0 0', color: 'var(--dsw-alias-state-warn-primary)' } },
                      cityForecast.error)
                  : null,
                (cityForecast.airports || []).map(airport => h(CityForecastCard, {
                  key: `city:${airport.icao}:${airport.role || ''}`,
                  airport,
                  tr,
                  nameMap,
                })))
            : null,
          windy?.triggered
            ? h(WindySection, { windy, tr })
            : null,
          h('div', { className: 'dp-sigmet-card' },
            h('h3', { className: 'dp-section-title' }, tr('sigmetTitle')),
            scope.firs.length === 0
              ? h('p', { className: 'dp-section-subtitle' }, tr('sigmetNoFirs'))
              : h('p', { className: 'dp-section-subtitle' },
                  `${tr('sigmetScope')}: ${scope.firs.join(', ')} · ${tr(sourceKey)}`),
            scope.firs.length > 0 && weather.sigmets.length === 0
              ? h('p', { className: 'dp-meta', style: { marginTop: '8px' } }, tr('sigmetNone'))
              : null,
            weather.sigmets.map(sigmet => h(SigmetCard, { key: sigmet.id, sigmet, tr }))))
      }

      const renderNotams = () => {
        const notams = result.notams
        const nameMap = alternateNameMap(result.alternates)
        const items = notamFilter === 'focus'
          ? notams.items.filter(item => item.severity !== 'green')
          : notams.items
        const locations = []
        for (const location of notams.locations || []) {
          if (!locations.includes(location)) locations.push(location)
        }
        for (const item of items) {
          if (!locations.includes(item.location)) locations.push(item.location)
        }
        const groups = locations.map(location => {
          const role = result.input.airports.find(airport => airport.icao === location)?.role || ''
          return { location, role, items: items.filter(item => item.location === location) }
        }).filter(group => group.items.length > 0)
        const excluded = (notams.excludedOutsideWindow || 0) + (notams.excludedBySchedule || 0)
        return h('section', { className: 'dp-panel' },
          h('div', { className: 'dp-section-head' },
            h('div', null,
              h('h3', { className: 'dp-section-title' }, tr('notamTitle')),
              h('p', { className: 'dp-section-subtitle' }, tr('notamSubtitle'))),
            h('div', { className: 'dp-segmented', role: 'group', 'aria-label': tr('notamTitle') },
              h('button', {
                type: 'button', className: 'dp-seg', 'aria-pressed': notamFilter === 'focus',
                onClick: () => setNotamFilter('focus'),
              }, `${tr('notamFocus')} ${focusCount}`),
              h('button', {
                type: 'button', className: 'dp-seg', 'aria-pressed': notamFilter === 'all',
                onClick: () => setNotamFilter('all'),
              }, `${tr('notamAll')} ${activeCounts.total}`))),
          h('div', { className: 'dp-meta', style: { marginTop: '8px' } },
            tr('notamCount', { total: activeCounts.total }),
            excluded > 0 ? ` · ${tr('notamExcluded', { outside: notams.excludedOutsideWindow || 0, schedule: notams.excludedBySchedule || 0 })}` : ''),
          notams.truncated
            ? h('div', { className: 'dp-meta', style: { marginTop: '4px' } },
                tr('notamTruncated', { displayed: notams.displayed || items.length, total: activeCounts.total }))
            : null,
          notams.errors.length > 0
            ? h('div', { className: 'dp-alert dp-alert-error', role: 'alert', style: { marginTop: '10px' } },
                h('strong', { style: { fontSize: '13px' } }, tr('notamFailedLocations')),
                h('ul', { className: 'dp-alert-list', style: { overflowWrap: 'anywhere' } },
                  notams.errors.map(error => h('li', { key: error.location },
                    h('strong', null, error.location),
                    ` ${error.message}`))))
            : null,
          groups.length > 0
            ? groups.map(group => h(NotamGroup, {
                key: `${notamFilter}:${group.location}`,
                location: group.location,
                role: group.role,
                items: group.items,
                tr,
                nameMap,
              }))
            : h('p', { className: 'dp-meta', style: { marginTop: '12px' } },
                notamFilter === 'focus' ? tr('notamEmptyFocus') : tr('notamEmptyAll')))
      }

      const renderRoute = () => h('section', { className: 'dp-panel' },
        h('h3', { className: 'dp-section-title' }, tr('routeTitle')),
        result.route.text
          ? h('pre', { className: 'dp-raw dp-route-text' }, result.route.text)
          : h('p', { className: 'dp-meta', style: { marginTop: '8px' } }, tr('routeNone')),
        h('div', { className: 'dp-meta', style: { marginTop: '8px' } },
          `${tr('firsLabel')}: ${result.route.firs.length ? result.route.firs.join(', ') : '—'}`),
        result.alternates?.ok && result.alternates.selected?.length
          ? h('div', { className: 'dp-alternates' },
              h('div', { className: 'dp-meta', style: { marginTop: '10px' } },
                tr('alternatesAutoTitle', { count: result.alternates.total ?? result.alternates.selected.length })),
              h('ul', { className: 'dp-alternates-list' },
                result.alternates.selected.slice(0, 8).map(item => {
                  const side = item.side === 'left' ? tr('sideLeft') : item.side === 'right' ? tr('sideRight') : tr('sideOnRoute')
                  const weatherKey = item.weather?.status ? ALTN_WEATHER_KEYS[item.weather.status] : null
                  return h('li', { key: item.icao, className: 'dp-alternates-item' },
                    weatherKey ? h('span', { className: `dp-dot dp-dot-${item.weather.status}` }) : null,
                    `${item.icao}（${item.name}） · ${side} · ${item.distanceNm} nm${item.major ? ` · ${tr('bigCity')}` : ''}${weatherKey ? ` · ${tr(weatherKey)}` : ''}`)
                })))
          : null)

      const renderResult = () => {
        const input = result.input
        const limitations = (result.advisories || []).filter(advisory => advisory.scope === 'limitation')
        return h('div', { className: 'dp-result' },
          h('section', { className: 'dp-panel' },
            h('div', { className: 'dp-row dp-row-between dp-row-wrap' },
              h('div', null,
                h('h2', { className: 'dp-panel-title' }, tr('resultTitle')),
                h('div', { className: 'dp-meta', style: { marginTop: '4px' } },
                  `${tr('generated')} ${formatUtc(result.generatedAt)} · ${result.flightWindow.source === WINDOW_FLIGHT ? tr('windowFlight') : tr('windowNow')}`)),
              h('button', { type: 'button', className: 'dp-btn dp-btn-ghost', onClick: handleExport, disabled: loading }, tr('export'))),
            exportDone
              ? h('div', { className: 'dp-meta', style: { marginTop: '4px' } }, tr('exportStarted'))
              : null,
            h('div', { className: 'dp-route-summary' },
              h('div', { className: 'dp-route-designator' }, `${input.depIcao} → ${input.arrIcao}`),
              h('div', { className: 'dp-route-meta' },
                [input.flightNo, input.date, input.aircraft, input.tail].filter(Boolean).join(' · ') || tr('notProvided')),
              h('div', { className: 'dp-route-times' },
                input.etdUtc
                  ? h('span', null, `${tr('etdLabel')} ${formatBeijing(input.etdUtc)} ${tr('beijing')}（${formatUtc(input.etdUtc)}）`)
                  : h('span', null, tr('windowNow')),
                input.etaUtc
                  ? h('span', null, `${tr('etaLabel')} ${formatBeijing(input.etaUtc)} ${tr('beijing')}（${formatUtc(input.etaUtc)}）`)
                  : null),
              h('div', { className: 'dp-route-meta' },
                `${tr('altnDestLabel')}: ${input.altnDest.length ? input.altnDest.join(', ') : '—'} · ${tr('altnEnrouteLabel')}: ${input.altnEnroute.length ? formatIcaoListWithNames(input.altnEnroute, result.alternates) : '—'}`))),
          renderAdvisories(),
          renderSources(),
          renderWeather(),
          renderNotams(),
          renderRoute(),
          limitations.length > 0
            ? h('details', { className: 'dp-details dp-details-limits' },
                h('summary', null, tr('limitsTitle')),
                h('ul', { className: 'dp-list', style: { marginTop: '8px' } },
                  limitations.map(advisory => h('li', { key: advisory.code }, advisoryText(advisory, tr)))))
            : null,
          h('div', { className: 'dp-footer' },
            h('div', null, tr('disclaimer')),
            h('div', null, tr('footerVersion', { version: result.plugin?.version || VERSION }))))
      }

      return h('div', { className: 'dp-root' },
        h('style', null, STYLE),
        h('div', { className: 'dp-shell' },
          h('header', { className: 'dp-header' },
            h('div', null,
              h('div', { className: 'dp-title-row' },
                h('h1', { className: 'dp-title' }, tr('pageTitle')),
                h('span', { className: 'dp-version' }, `v${result?.plugin?.version || VERSION}`)),
              h('p', { className: 'dp-subtitle' }, tr('pageSubtitle')))),
          h('div', { className: 'dp-layout' },
            renderForm(),
            h('div', { className: 'dp-main' },
              error && error.kind !== 'validation' && result ? renderError() : null,
              loading && result
                ? h('div', { className: 'dp-panel dp-refresh', role: 'status' },
                    h('div', { className: 'dp-progress' }),
                    h('span', null, tr('loading')),
                    h('button', { type: 'button', className: 'dp-btn dp-btn-ghost', onClick: cancelPrepare }, tr('cancel')))
                : null,
              loading && !result ? renderLoading() : null,
              !loading && !result ? renderEmpty() : null,
              result ? renderResult() : null))))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dispatch-preflight: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, DispatchPage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          locale: NS,
          label: () => t('nav'),
        }, SidebarIcon))
      },
    }
  },
})
