/** Small fetch helper with timeouts, bounded bodies, and a short retry policy. */
import { WEATHER_USER_AGENT } from './constants.js'

export class FetchError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, url?: string, timedOut?: boolean, aborted?: boolean, cause?: unknown }} [details]
   */
  constructor(message, details = {}) {
    super(message, { cause: details.cause })
    this.name = 'FetchError'
    this.status = details.status
    this.url = details.url
    this.timedOut = details.timedOut === true
    this.aborted = details.aborted === true
  }
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new FetchError('请求已取消', { aborted: true }))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener?.('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new FetchError('请求已取消', { aborted: true }))
    }
    signal?.addEventListener?.('abort', onAbort, { once: true })
  })
}

async function fetchTextOnce(url, options) {
  const {
    signal,
    timeoutMs = 25_000,
    headers = {},
    maxBytes = 4_000_000,
  } = options
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': WEATHER_USER_AGENT,
        accept: '*/*',
        ...headers,
      },
    })
    if (!response.ok) {
      await response.body?.cancel?.().catch(() => {})
      throw new FetchError(`HTTP ${response.status}`, { status: response.status, url })
    }
    const reader = response.body?.getReader?.()
    if (!reader) {
      const text = await response.text()
      if (Buffer.byteLength(text, 'utf8') > maxBytes) {
        throw new FetchError('上游响应过大', { url, status: response.status })
      }
      return { text, status: response.status, url: response.url || url, fetchedAt: new Date().toISOString() }
    }
    const chunks = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new FetchError('上游响应过大', { url, status: response.status })
      }
      chunks.push(Buffer.from(value))
    }
    const text = Buffer.concat(chunks).toString('utf8')
    return { text, status: response.status, url: response.url || url, fetchedAt: new Date().toISOString() }
  } catch (error) {
    if (error instanceof FetchError) throw error
    if (timedOut) throw new FetchError(`请求超时（${Math.round(timeoutMs / 1000)} 秒）`, { url, timedOut: true, cause: error })
    if (signal?.aborted) throw new FetchError('请求已取消', { aborted: true, url, cause: error })
    throw new FetchError(error instanceof Error ? error.message : String(error), { url, cause: error })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener?.('abort', onAbort)
  }
}

function isRetryable(error) {
  if (!(error instanceof FetchError)) return false
  if (error.timedOut) return false
  return error.status === 429 || error.status === 502 || error.status === 503 || error.status === 504 || error.status === undefined
}

/**
 * Fetch UTF-8 text. Retries 429/5xx/network errors up to `retries` times.
 * @param {string} url
 * @param {{ signal?: AbortSignal, timeoutMs?: number, headers?: Record<string,string>, maxBytes?: number, retries?: number }} [options]
 */
export async function fetchText(url, options = {}) {
  const retries = options.retries ?? 1
  let lastError
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fetchTextOnce(url, options)
    } catch (error) {
      lastError = error
      if (options.signal?.aborted) throw error
      if (attempt >= retries || !isRetryable(error)) throw error
      await sleep(600 * (attempt + 1), options.signal)
    }
  }
  throw lastError
}

export { sleep }
