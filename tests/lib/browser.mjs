/**
 * Dependency-free headed-Chrome driver built on the Chrome DevTools Protocol.
 * Chrome is always launched as a visible browser; no headless flags or shell are used.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import http from 'node:http'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const chromeCandidates = () => {
  const list = []
  if (process.env.PX_ADAPT_CHROME) list.push(process.env.PX_ADAPT_CHROME)
  if (process.env.CHROME_PATH) list.push(process.env.CHROME_PATH)
  if (process.platform === 'win32') {
    for (const base of [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]) {
      if (!base) continue
      list.push(path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      list.push(path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    }
  } else if (process.platform === 'darwin') {
    list.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    list.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')
    list.push('/Applications/Chromium.app/Contents/MacOS/Chromium')
  } else {
    list.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser')
  }
  return [...new Set(list.filter(Boolean))]
}

export const findChrome = () => {
  for (const candidate of chromeCandidates()) {
    if (fs.existsSync(candidate)) return candidate
  }
  throw new Error(`未找到可用的 Chrome / Edge；可用环境变量 PX_ADAPT_CHROME 指定可执行文件路径。已尝试：${chromeCandidates().join('、') || '无'}`)
}

const getFreePort = async () => {
  const server = net.createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const port = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return port
}

class CDPConnection {
  constructor(url) {
    this.url = url
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()
    this.closed = false
    this.ws = new WebSocket(url)
    this.opened = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve(), { once: true })
      this.ws.addEventListener('error', (event) => reject(new Error(`CDP WebSocket 连接失败：${event.message || this.url}`)), { once: true })
    })
    this.ws.addEventListener('message', (event) => {
      let message
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8'))
      } catch (_) {
        return
      }
      if (message.id !== undefined) {
        const pending = this.pending.get(message.id)
        if (!pending) return
        this.pending.delete(message.id)
        if (message.error) {
          pending.reject(new Error(`${pending.method} 失败：${message.error.message}${message.error.code ? ` (${message.error.code})` : ''}`))
        } else {
          pending.resolve(message.result)
        }
        return
      }
      this.emit(message.method, message.params)
    })
    this.ws.addEventListener('close', () => {
      this.closed = true
      for (const pending of this.pending.values()) {
        pending.reject(new Error(`CDP 连接已关闭：${pending.method}`))
      }
      this.pending.clear()
    })
  }

  async open() {
    await this.opened
    return this
  }

  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error(`CDP 连接已关闭：${method}`))
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method, handler) {
    let set = this.listeners.get(method)
    if (!set) {
      set = new Set()
      this.listeners.set(method, set)
    }
    set.add(handler)
    return () => set.delete(handler)
  }

  emit(method, params) {
    const set = this.listeners.get(method)
    if (!set) return
    for (const handler of set) {
      try {
        handler(params)
      } catch (_) {
        // Listener errors must not break the CDP message pump.
      }
    }
  }

  waitForEvent(method, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off()
        reject(new Error(`等待 CDP 事件超时：${method}`))
      }, timeout)
      const off = this.on(method, (params) => {
        clearTimeout(timer)
        off()
        resolve(params)
      })
    })
  }

  close() {
    try {
      this.ws.close()
    } catch (_) {
      // ignore
    }
  }
}

const formatException = (details) => {
  const description = details.exception && (details.exception.description || details.exception.value)
  const text = description || details.text || '页面脚本异常'
  const location = details.url ? ` (${details.url}:${details.lineNumber || 0}:${details.columnNumber || 0})` : ''
  return `${text}${location}`
}

export class BrowserPage {
  constructor(cdp) {
    this.cdp = cdp
    this.errors = []
    cdp.on('Runtime.exceptionThrown', (params) => {
      const details = params.exceptionDetails || {}
      this.errors.push(formatException(details))
    })
  }

  async init() {
    await this.cdp.send('Page.enable')
    await this.cdp.send('Runtime.enable')
    return this
  }

  async goto(url, timeout = 15000) {
    this.errors = []
    const loaded = this.cdp.waitForEvent('Page.loadEventFired', timeout)
    let result
    try {
      result = await this.cdp.send('Page.navigate', { url })
    } catch (error) {
      loaded.catch(() => {})
      throw error
    }
    if (result.errorText) {
      loaded.catch(() => {})
      throw new Error(`导航失败 ${url}：${result.errorText}`)
    }
    await loaded
  }

  async evaluateExpression(expression) {
    const response = await this.cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    })
    if (response.exceptionDetails) throw new Error(formatException(response.exceptionDetails))
    const result = response.result || {}
    if (result.subtype === 'error') throw new Error(result.description || '页面返回了错误')
    return result.value
  }

  evaluate(fn, ...args) {
    const params = args.map((arg) => JSON.stringify(arg === undefined ? null : arg)).join(', ')
    return this.evaluateExpression(`(${fn.toString()})(${params})`)
  }

  async waitForFunction(fn, args = [], timeout = 3000) {
    const params = args.map((arg) => JSON.stringify(arg === undefined ? null : arg)).join(', ')
    const expression = `!!(${fn.toString()})(${params})`
    const deadline = Date.now() + timeout
    let lastError = null
    while (Date.now() < deadline) {
      try {
        if (await this.evaluateExpression(expression)) return
      } catch (error) {
        lastError = error
      }
      await delay(25)
    }
    const tail = lastError ? `；最后错误：${lastError.message}` : ''
    throw new Error(`等待页面条件超时（${timeout}ms）：${fn.toString()}${tail}`)
  }

  async setViewport(width, height = 700) {
    await this.cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: width,
      screenHeight: height
    })
    await this.waitForFunction((expected) => window.innerWidth === expected, [width], 3000)
  }

  async waitFrames(count = 2) {
    await this.evaluate((frames) => new Promise((resolve) => {
      let left = frames
      const tick = () => {
        if (left <= 0) {
          resolve(true)
          return
        }
        left--
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }), count)
  }
}

export async function launchHeadedChrome() {
  if (typeof globalThis.WebSocket !== 'function') {
    throw new Error('当前 Node 缺少全局 WebSocket；请使用 Node 22 及以上版本运行测试')
  }
  const chromePath = findChrome()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'px-adapt-test-'))
  const port = await getFreePort()
  const args = [
    `--remote-debugging-port=${port}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--window-size=1000,760',
    '--window-position=40,40',
    'about:blank'
  ]
  const child = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'] })
  let stderr = ''
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString()
    if (stderr.length > 4000) stderr = stderr.slice(-4000)
  })
  const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })))

  const cleanupOnFailure = async () => {
    try {
      if (child.exitCode === null) child.kill()
    } catch (_) {
      // ignore
    }
    await Promise.race([exited, delay(2000)])
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
    } catch (_) {
      // ignore
    }
  }

  let version = null
  const versionUrl = `http://127.0.0.1:${port}/json/version`
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      await cleanupOnFailure()
      throw new Error(`Chrome 启动失败（退出码 ${child.exitCode}）：${stderr.trim()}`)
    }
    try {
      const response = await fetch(versionUrl, { signal: AbortSignal.timeout(800) })
      if (response.ok) {
        version = await response.json()
        break
      }
    } catch (_) {
      // keep polling
    }
    await delay(100)
  }
  if (!version) {
    await cleanupOnFailure()
    throw new Error(`Chrome 调试端口未就绪：${stderr.trim()}`)
  }

  let pageTarget = null
  const listDeadline = Date.now() + 5000
  while (Date.now() < listDeadline && !pageTarget) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(800) })
      const targets = await response.json()
      pageTarget = targets.find((target) => target.type === 'page')
    } catch (_) {
      // keep polling
    }
    if (!pageTarget) await delay(100)
  }
  if (!pageTarget) {
    await cleanupOnFailure()
    throw new Error('无法获取 Chrome 页面目标')
  }

  const browserCdp = new CDPConnection(version.webSocketDebuggerUrl)
  const pageCdp = new CDPConnection(pageTarget.webSocketDebuggerUrl)
  try {
    await browserCdp.open()
    await pageCdp.open()
  } catch (error) {
    browserCdp.close()
    pageCdp.close()
    await cleanupOnFailure()
    throw error
  }
  const page = new BrowserPage(pageCdp)
  await page.init()

  return {
    page,
    chromePath,
    port,
    userDataDir,
    async close() {
      try {
        await browserCdp.send('Browser.close')
      } catch (_) {
        try {
          await pageCdp.send('Browser.close')
        } catch (_) {
          // ignore
        }
      }
      pageCdp.close()
      browserCdp.close()
      const closed = await Promise.race([exited, delay(3000).then(() => null)])
      if (!closed && child.exitCode === null) {
        try {
          child.kill()
        } catch (_) {
          // ignore
        }
        await Promise.race([exited, delay(2000)])
      }
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
      } catch (_) {
        // ignore
      }
    }
  }
}

export async function startRouteServer(routes = new Map()) {
  const server = http.createServer((request, response) => {
    const pathname = (request.url || '/').split('?')[0]
    const entry = routes.get(pathname)
    if (!entry) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end('not found')
      return
    }
    response.writeHead(entry.status || 200, {
      'Content-Type': entry.type || 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    })
    response.end(entry.body)
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const port = server.address().port
  return {
    origin: `http://127.0.0.1:${port}`,
    port,
    routes,
    set(pathname, body, type = 'text/html; charset=utf-8') {
      routes.set(pathname, { body, type })
    },
    close() {
      return new Promise((resolve) => server.close(resolve))
    }
  }
}

export { delay }
