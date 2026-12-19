import { launchHeadedChrome, startRouteServer } from './browser.mjs'
import { classicBundleJs, sourceJs } from './source.mjs'

export const htmlDocument = ({ head = '', body = '', htmlAttrs = '' } = {}) =>
  `<!doctype html><html${htmlAttrs}><head><meta charset="utf-8">${head}</head><body>${body}</body></html>`

export async function startRuntimeFixture() {
  const routes = new Map()
  routes.set('/px-adapt.js', { body: sourceJs, type: 'text/javascript; charset=utf-8' })
  routes.set('/px-adapt-global.js', { body: classicBundleJs, type: 'text/javascript; charset=utf-8' })
  const server = await startRouteServer(routes)
  let browser
  try {
    browser = await launchHeadedChrome()
  } catch (error) {
    await server.close()
    throw error
  }
  const page = browser.page
  await page.setViewport(1000, 700)
  let counter = 0
  const pathFor = (html) => {
    const pathname = `/case-${++counter}`
    server.set(pathname, html)
    return pathname
  }
  return {
    browser,
    page,
    server,
    routes,
    origin: server.origin,
    pathFor,
    async gotoHtml(html) {
      const pathname = pathFor(html)
      await page.goto(`${server.origin}${pathname}`)
    },
    async close() {
      await browser.close()
      await server.close()
    }
  }
}
