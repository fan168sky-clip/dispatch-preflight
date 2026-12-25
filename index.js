/** Host half: the browser page and the agent tool call the same briefing operation. */
import { prepareBriefing } from './lib/briefing.js'
import { lookupFlightRoute } from './lib/flight.js'
import { lookupFlightSchedule } from './lib/schedule.js'
import { buildCompactMarkdown, buildSummary } from './lib/markdown.js'
import { DEFAULT_AIRCRAFT, PLUGIN_NAME } from './lib/constants.js'
import { serveWindyAsset } from './lib/windy.js'

export const name = PLUGIN_NAME
export const inject = ['webServer', 'tools']

const ROUTE = '/dispatch-preflight/prepare'
const LOOKUP_ROUTE = '/dispatch-preflight/lookup-flight'
const SCHEDULE_LOOKUP_ROUTE = '/dispatch-preflight/lookup-schedule'
const WINDY_ASSET_PREFIX = '/dispatch-preflight/windy'
const BODY_LIMIT = 64 * 1024

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
      if (Buffer.byteLength(body, 'utf8') > BODY_LIMIT) {
        req.destroy(new Error('request body too large'))
        return
      }
    })
    req.on('end', () => {
      if (body.trim() === '') {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(body)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('JSON body must be an object'))
          return
        }
        resolve(parsed)
      } catch {
        reject(new Error('invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

function errorStatus(error, fallback = 500) {
  return Number.isInteger(error?.status) ? error.status : fallback
}

function toolDefinition() {
  return {
    name: 'dispatch_preflight',
    description:
      '准备一份航前简报：抓取 METAR/TAF，按情报区筛选 SIGMET，抓取活跃 NOTAM 并按航班时段筛选、分级；同时按起降机场对查询 FlightAware 近期公开申报航路，写入本地航路记忆并在在线失败时回退记忆，多条不同航路全部展示；未填写航路备降场时自动选场（优先大城市、航路左右侧 1000 海里内）。计划起飞距当前超过 24 小时时，额外提供相关机场城市地面预报（Open-Meteo；只列温度、风、能见度（如有）、降水，仅供参考，不替代 TAF/METAR）。另有 Windy 天气图（Rain/thunder、Flight dangers、Clear air turbulence，按预计起飞/落地时间截取并叠加近似航线；需本机 Chrome/Edge，耗时较长）。返回可直接用于签派讲评或班前准备的 Markdown。NOTAM 目前仅来自 notams.online（FAA 源）单平台，公开渠道可能缺中国机场运行限制类通告；结果不是正式签派放行依据。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        flightNo: { type: 'string', description: '航班号，例如 CZ674。' },
        date: { type: 'string', description: '航班日期（北京时间），YYYY-MM-DD；省略时按起飞时刻或当前时刻推算。' },
        depIcao: { type: 'string', description: '起飞机场 4 字 ICAO 代码，例如 EGLL。' },
        arrIcao: { type: 'string', description: '到达机场 4 字 ICAO 代码，例如 ZBAD。' },
        altnDest: { type: 'string', description: '目的地备降场 ICAO 清单，逗号分隔，例如 EHAM,LFPG。' },
        altnEnroute: { type: 'string', description: '航路备降场 ICAO 清单，逗号分隔。' },
        etdUtc: { type: 'string', description: '起飞时刻，ISO 8601 UTC（例如 2026-12-19T21:30Z）；无偏移时按 UTC 解释。和 etaUtc 必须同时给出或同时省略。' },
        etaUtc: { type: 'string', description: '到达时刻，ISO 8601 UTC。' },
        firCodes: { type: 'string', description: '沿途情报区代码，逗号分隔；省略时会从机场 NOTAM 的 Q 行推导机场情报区。' },
        route: { type: 'string', description: '人工填写的航路或备注，可留空；公开航路计划会按起降机场对自动查询并写入本地记忆，失败时回退记忆，多条不同航路全部展示。' },
        aircraft: { type: 'string', description: `机型；省略或留空时默认 ${DEFAULT_AIRCRAFT}，填写其他机型时以填写值优先。` },
        tail: { type: 'string', description: '机号，可留空。' },
      },
      required: ['depIcao', 'arrIcao'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          summary: { type: 'string' },
          markdown: { type: 'string' },
        },
        required: ['summary', 'markdown'],
      },
      render: (_args, value) => [{ type: 'text', text: value.markdown }],
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const result = await prepareBriefing(args, { signal: exec?.signal })
      return {
        summary: buildSummary(result),
        markdown: buildCompactMarkdown(result),
      }
    },
  }
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: WINDY_ASSET_PREFIX,
    handler: async (req, res) => {
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.setHeader('allow', 'GET')
        res.end()
        return
      }
      const rawName = (req.url || '').split('?')[0].slice(WINDY_ASSET_PREFIX.length).replace(/^\//u, '')
      let name
      try {
        name = decodeURIComponent(rawName)
      } catch {
        res.statusCode = 400
        res.end()
        return
      }
      const data = await serveWindyAsset(name)
      if (!data) {
        res.statusCode = 404
        res.end()
        return
      }
      res.statusCode = 200
      res.setHeader('content-type', 'image/png')
      res.setHeader('cache-control', 'public, max-age=3600')
      res.end(data)
    },
  }), 'dispatch-preflight: GET /windy/*')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }
      let body
      try {
        body = await readJson(req)
      } catch (error) {
        sendJson(res, 400, { ok: false, code: 'invalid-body', error: error instanceof Error ? error.message : String(error) })
        return
      }
      try {
        const signal = AbortSignal.timeout(300_000)
        const result = await prepareBriefing(body, { signal })
        sendJson(res, 200, result)
      } catch (error) {
        sendJson(res, errorStatus(error), {
          ok: false,
          code: typeof error?.code === 'string' ? error.code : 'prepare-failed',
          error: error instanceof Error ? error.message : String(error),
        })
      }
    },
  }), 'dispatch-preflight: POST /prepare')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: LOOKUP_ROUTE,
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }
      let body
      try {
        body = await readJson(req)
      } catch (error) {
        sendJson(res, 400, { ok: false, code: 'invalid-body', error: error instanceof Error ? error.message : String(error) })
        return
      }
      try {
        const signal = AbortSignal.timeout(15_000)
        const result = await lookupFlightRoute(body.flightNo, { signal })
        sendJson(res, 200, result)
      } catch (error) {
        sendJson(res, errorStatus(error, 502), {
          ok: false,
          code: typeof error?.code === 'string' ? error.code : 'lookup-failed',
          error: error instanceof Error ? error.message : String(error),
        })
      }
    },
  }), 'dispatch-preflight: POST /lookup-flight')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SCHEDULE_LOOKUP_ROUTE,
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }
      let body
      try {
        body = await readJson(req)
      } catch (error) {
        sendJson(res, 400, { ok: false, code: 'invalid-body', error: error instanceof Error ? error.message : String(error) })
        return
      }
      try {
        const signal = AbortSignal.timeout(60_000)
        const result = await lookupFlightSchedule(body.flightNo, body.date, { signal })
        sendJson(res, 200, result)
      } catch (error) {
        sendJson(res, errorStatus(error, 502), {
          ok: false,
          code: typeof error?.code === 'string' ? error.code : 'schedule-lookup-failed',
          error: error instanceof Error ? error.message : String(error),
        })
      }
    },
  }), 'dispatch-preflight: POST /lookup-schedule')

  ctx.effect(() => ctx.tools.register(toolDefinition()), 'dispatch-preflight: agent tool')
}
