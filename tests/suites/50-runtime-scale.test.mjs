import { assert, beforeAll, afterAll, beforeEach, describe, test } from '../lib/test-kit.mjs'
import { htmlDocument, startRuntimeFixture } from '../lib/runtime-fixture.mjs'

const WIDTH_PAGE = htmlDocument({
  head: `<style>
    div { box-sizing: content-box; }
    .s1-box { width: calc(100 * var(--s1-px, 1px)); }
    .s2-box { width: calc(100 * var(--s2-px, 1px)); }
  </style>`,
  body: '<div class="s1-box" id="s1-box">s1</div><div class="s2-box" id="s2-box">s2</div>'
})

describe('浏览器运行时 · scale 模式', () => {
  let fixture

  beforeAll(async () => {
    fixture = await startRuntimeFixture()
  })

  afterAll(async () => {
    if (fixture) await fixture.close()
  })

  beforeEach(async () => {
    await fixture.page.setViewport(1000, 700)
  })

  test('句柄为 { mode: scale, refresh, destroy }，注入样式并发布 --name-scale', { contract: 'README: scale 运行时把 --name-scale 发布到 <html>；句柄含 mode、refresh、destroy' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const style = document.getElementById('s1-scale-style')
      return {
        mode: handle.mode,
        refresh: typeof handle.refresh,
        destroy: typeof handle.destroy,
        styleExists: !!style,
        styleTag: style ? style.tagName : null,
        scale: document.documentElement.style.getPropertyValue('--s1-scale'),
        expected: (window.innerWidth / 375).toFixed(3)
      }
    })
    assert.equal(result.mode, 'scale')
    assert.equal(result.refresh, 'function')
    assert.equal(result.destroy, 'function')
    assert.equal(result.styleExists, true)
    assert.equal(result.styleTag, 'STYLE')
    assert.equal(result.scale, '2.667')
    assert.equal(result.scale, result.expected)
  })

  test('比例保留 3 位小数：1000 视口下 basis 375 / 750 / 1920', { contract: 'README: 值为 视口宽度 / basis，保留 3 位小数' }, async () => {
    await fixture.gotoHtml(htmlDocument())
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      mod.initPxAdapt({ mode: 'scale', basis: 750, name: 's2' })
      mod.initPxAdapt({ mode: 'scale', basis: 1920, name: 's3' })
      const style = document.documentElement.style
      return {
        innerWidth: window.innerWidth,
        s1: style.getPropertyValue('--s1-scale'),
        s2: style.getPropertyValue('--s2-scale'),
        s3: style.getPropertyValue('--s3-scale')
      }
    })
    assert.equal(result.innerWidth, 1000)
    assert.equal(result.s1, '2.667')
    assert.equal(result.s2, '1.333')
    assert.equal(result.s3, '0.521')
  })

  test('根元素、前缀类元素及其后代的 --name-px 解析为 1px × 比例', { contract: 'README: 让根元素以及带前缀类名的元素及其后代上的 --name-px 解析为 1px × 比例' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: `<style>
        div { box-sizing: content-box; width: calc(100 * var(--s1-px, 1px)); }
      </style>`,
      body: `
        <div class="s1" id="exact"></div>
        <div class="s1-box" id="dash"></div>
        <div class="foo s1-box" id="middle"></div>
        <div class="s1_box" id="underscore"></div>
        <div class="other s1_box" id="middle-underscore"></div>
        <div class="s1-box" id="parent"><div class="child" id="descendant"></div></div>
        <div class="s1box" id="not-prefix"></div>
        <div class="x-s1-box" id="not-token"></div>
        <div class="other" id="other"></div>
      `
    }))
    const widths = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const ids = ['exact', 'dash', 'middle', 'underscore', 'middle-underscore', 'descendant', 'not-prefix', 'not-token', 'other']
      const out = {}
      for (const id of ids) out[id] = parseFloat(getComputedStyle(document.getElementById(id)).width)
      return out
    })
    const scaled = 100 * 2.667
    for (const id of ['exact', 'dash', 'middle', 'underscore', 'middle-underscore', 'descendant', 'not-prefix', 'not-token', 'other']) {
      assert.approx(widths[id], scaled, 0.6, `${id} 应按比例缩放`)
    }
  })

  test('cssVarPxMap 根变量定义在所有 var() 使用处缩放，resize 后更新，销毁后回退', { contract: 'README: cssVarPxMap 变量声明在 :root / html 规则时，所有 var() 使用处一起缩放' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: `<style>
        :root { --s1-gap: calc(12 * var(--s1-px, 1px)); }
        .item { width: var(--s1-gap); }
        .s1-box { width: var(--s1-gap); }
      </style>`,
      body: '<div class="item" id="item"></div><div class="s1-box" id="s1-item"></div>'
    }))
    const read = () => fixture.page.evaluate(() => ({
      item: parseFloat(getComputedStyle(document.getElementById('item')).width),
      prefixed: parseFloat(getComputedStyle(document.getElementById('s1-item')).width)
    }))
    const before = await read()
    assert.approx(before.item, 12, 0.01)
    assert.approx(before.prefixed, 12, 0.01)
    await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      window.__h = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
    })
    const during = await read()
    assert.approx(during.item, 32.004, 0.6)
    assert.approx(during.prefixed, 32.004, 0.6)
    await fixture.page.setViewport(750, 700)
    await fixture.page.waitFrames(3)
    const resized = await read()
    assert.approx(resized.item, 24, 0.6)
    assert.approx(resized.prefixed, 24, 0.6)
    const afterDestroy = await fixture.page.evaluate(() => {
      window.__h.destroy()
      return parseFloat(getComputedStyle(document.getElementById('item')).width)
    })
    assert.approx(afterDestroy, 12, 0.01)
  })

  test('未启动运行时 --name-px 回退 1px；启动后缩放；销毁后再次回退', { contract: 'README: 没有启动运行时，--s1-px 回退为 1px；destroy 移除运行时添加的内容' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const box = document.getElementById('s1-box')
      const before = parseFloat(getComputedStyle(box).width)
      const handle = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const during = parseFloat(getComputedStyle(box).width)
      handle.destroy()
      const after = parseFloat(getComputedStyle(box).width)
      return { before, during, after }
    })
    assert.approx(result.before, 100, 0.01)
    assert.approx(result.during, 266.7, 0.6)
    assert.approx(result.after, 100, 0.01)
  })

  test('scale 运行时不改写样式表中的 px 值', { contract: 'README: 不改写样式表中的任何 px 值' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.s1-raw { width: 200px; } .s1-box { width: calc(200 * var(--s1-px, 1px)); }</style>',
      body: '<div class="s1-box">x</div>'
    }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const rules = document.styleSheets[0].cssRules
      const box = document.querySelector('.s1-box')
      return {
        raw: rules[0].style.getPropertyValue('width'),
        rewritten: rules[1].style.getPropertyValue('width'),
        boxWidth: parseFloat(getComputedStyle(box).width)
      }
    })
    assert.equal(result.raw, '200px')
    assert.equal(result.rewritten, 'calc(200 * var(--s1-px, 1px))')
    assert.approx(result.boxWidth, 200 * 2.667, 0.8)
  })

  test('销毁后调用 refresh 不会重新写回比例或注入样式', { contract: 'README: 全部句柄调用 destroy() 后移除 resize 监听、注入样式与 --name-scale' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      handle.destroy()
      handle.refresh()
      return {
        scale: document.documentElement.style.getPropertyValue('--s1-scale'),
        styleExists: !!document.getElementById('s1-scale-style')
      }
    })
    assert.deepEqual(result, { scale: '', styleExists: false })
  })

  test('首个句柄销毁后，剩余句柄的 refresh 仍生效', { contract: 'README: 相同 name 共享一份更新循环与样式规则；全部句柄销毁后才移除' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const first = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      first.destroy()
      document.documentElement.style.removeProperty('--s1-scale')
      first.refresh()
      return {
        scale: document.documentElement.style.getPropertyValue('--s1-scale'),
        expected: (window.innerWidth / 375).toFixed(3)
      }
    })
    assert.equal(result.scale, result.expected)
    assert.equal(result.scale, '2.667')
  })

  test('refresh 立即重算并重新发布当前视口比例', { contract: 'README: scale 的 refresh：立即重算并发布宽度比例' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      document.documentElement.style.removeProperty('--s1-scale')
      const removed = document.documentElement.style.getPropertyValue('--s1-scale')
      handle.refresh()
      const restored = document.documentElement.style.getPropertyValue('--s1-scale')
      return { removed, restored, expected: (window.innerWidth / 375).toFixed(3) }
    })
    assert.equal(result.removed, '')
    assert.equal(result.restored, result.expected)
    assert.equal(result.restored, '2.667')
  })

  test('视口变化后按帧更新比例与元素尺寸', { contract: 'README: 窗口缩放时更新（每帧最多一次）；元素宽度随比例变化' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      window.__s1 = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
    })

    await fixture.page.setViewport(750, 700)
    await fixture.page.waitForFunction(() => document.documentElement.style.getPropertyValue('--s1-scale') === '2.000')
    const at750 = await fixture.page.evaluate(() => ({
      scale: document.documentElement.style.getPropertyValue('--s1-scale'),
      width: parseFloat(getComputedStyle(document.getElementById('s1-box')).width)
    }))
    assert.equal(at750.scale, '2.000')
    assert.approx(at750.width, 200, 0.6)

    await fixture.page.setViewport(375, 700)
    await fixture.page.waitForFunction(() => document.documentElement.style.getPropertyValue('--s1-scale') === '1.000')
    const at375 = await fixture.page.evaluate(() => ({
      scale: document.documentElement.style.getPropertyValue('--s1-scale'),
      width: parseFloat(getComputedStyle(document.getElementById('s1-box')).width)
    }))
    assert.equal(at375.scale, '1.000')
    assert.approx(at375.width, 100, 0.6)
  })

  test('同一帧内多次 resize 事件最多重算一次', { contract: 'README: 窗口缩放时更新（每帧最多一次）' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const writes = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      let count = 0
      const proto = CSSStyleDeclaration.prototype
      const original = proto.setProperty
      proto.setProperty = function (prop, value, priority) {
        if (this === document.documentElement.style && prop === '--s1-scale') count++
        return original.call(this, prop, value, priority)
      }
      try {
        for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('resize'))
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      } finally {
        proto.setProperty = original
      }
      return count
    })
    assert.equal(writes, 1)
  })

  test('相同 name 重复调用共享一份样式与句柄', { contract: 'README: 相同 name 的重复调用共享一份更新循环与注入的样式规则' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const first = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const second = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      return {
        sameHandle: first === second,
        styles: document.querySelectorAll('#s1-scale-style').length,
        scale: document.documentElement.style.getPropertyValue('--s1-scale')
      }
    })
    assert.deepEqual(result, { sameHandle: true, styles: 1, scale: '2.667' })
  })

  test('首个 destroy 只减少引用计数，仍保留注入样式与比例', { contract: 'README: 当该 name 的所有句柄都调用了 destroy() 后移除；首个句柄销毁后仍保留' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const first = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const second = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      first.destroy()
      const box = document.getElementById('s1-box')
      return {
        sameHandle: first === second,
        styleExists: !!document.getElementById('s1-scale-style'),
        scale: document.documentElement.style.getPropertyValue('--s1-scale'),
        width: parseFloat(getComputedStyle(box).width)
      }
    })
    assert.equal(result.sameHandle, true)
    assert.equal(result.styleExists, true)
    assert.equal(result.scale, '2.667')
    assert.approx(result.width, 266.7, 0.6)
  })

  test('全部句柄 destroy 后移除注入样式与 --name-scale，并停止响应 resize', { contract: 'README: 当该 name 的所有句柄都调用了 destroy() 后，resize 监听、注入样式与 --name-scale 一并移除' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const first = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const second = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      first.destroy()
      second.destroy()
      second.destroy()
    })
    const afterDestroy = await fixture.page.evaluate(() => ({
      styleExists: !!document.getElementById('s1-scale-style'),
      scale: document.documentElement.style.getPropertyValue('--s1-scale'),
      width: parseFloat(getComputedStyle(document.getElementById('s1-box')).width)
    }))
    assert.equal(afterDestroy.styleExists, false)
    assert.equal(afterDestroy.scale, '')
    assert.approx(afterDestroy.width, 100, 0.01)

    await fixture.page.setViewport(750, 700)
    await fixture.page.waitFrames(3)
    const afterResize = await fixture.page.evaluate(() => ({
      scale: document.documentElement.style.getPropertyValue('--s1-scale'),
      styleExists: !!document.getElementById('s1-scale-style')
    }))
    assert.deepEqual(afterResize, { scale: '', styleExists: false })
  })

  test('全部销毁后可重新初始化，创建新句柄并恢复样式与比例', { contract: 'README: 每次调用返回带 refresh() 与 destroy() 的句柄；可随时停止或重启缩放' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const first = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      first.destroy()
      const second = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      const box = document.getElementById('s1-box')
      return {
        differentHandle: first !== second,
        mode: second.mode,
        styleExists: !!document.getElementById('s1-scale-style'),
        scale: document.documentElement.style.getPropertyValue('--s1-scale'),
        width: parseFloat(getComputedStyle(box).width)
      }
    })
    assert.equal(result.differentHandle, true)
    assert.equal(result.mode, 'scale')
    assert.equal(result.styleExists, true)
    assert.equal(result.scale, '2.667')
    assert.approx(result.width, 266.7, 0.6)
  })

  test('不同 name 的运行时互相独立，销毁其一不影响另一个及其 resize 更新', { contract: 'README: 一个运行时对应一个前缀；需要多个前缀时按各自 name 与 basis 分别调用一次' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      window.__h1 = mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      window.__h2 = mod.initPxAdapt({ mode: 'scale', basis: 750, name: 's2' })
    })
    const initial = await fixture.page.evaluate(() => ({
      s1: document.documentElement.style.getPropertyValue('--s1-scale'),
      s2: document.documentElement.style.getPropertyValue('--s2-scale'),
      s1Style: !!document.getElementById('s1-scale-style'),
      s2Style: !!document.getElementById('s2-scale-style'),
      s1Width: parseFloat(getComputedStyle(document.getElementById('s1-box')).width),
      s2Width: parseFloat(getComputedStyle(document.getElementById('s2-box')).width)
    }))
    assert.equal(initial.s1, '2.667')
    assert.equal(initial.s2, '1.333')
    assert.equal(initial.s1Style, true)
    assert.equal(initial.s2Style, true)
    assert.approx(initial.s1Width, 266.7, 0.6)
    assert.approx(initial.s2Width, 133.3, 0.6)

    await fixture.page.evaluate(() => { window.__h1.destroy() })
    const afterDestroy = await fixture.page.evaluate(() => ({
      s1: document.documentElement.style.getPropertyValue('--s1-scale'),
      s2: document.documentElement.style.getPropertyValue('--s2-scale'),
      s1Style: !!document.getElementById('s1-scale-style'),
      s2Style: !!document.getElementById('s2-scale-style'),
      s1Width: parseFloat(getComputedStyle(document.getElementById('s1-box')).width),
      s2Width: parseFloat(getComputedStyle(document.getElementById('s2-box')).width)
    }))
    assert.equal(afterDestroy.s1, '')
    assert.equal(afterDestroy.s2, '1.333')
    assert.equal(afterDestroy.s1Style, false)
    assert.equal(afterDestroy.s2Style, true)
    assert.approx(afterDestroy.s1Width, 100, 0.01)
    assert.approx(afterDestroy.s2Width, 133.3, 0.6)

    await fixture.page.setViewport(750, 700)
    await fixture.page.waitForFunction(() => document.documentElement.style.getPropertyValue('--s2-scale') === '1.000')
    const afterResize = await fixture.page.evaluate(() => ({
      s1: document.documentElement.style.getPropertyValue('--s1-scale'),
      s2: document.documentElement.style.getPropertyValue('--s2-scale'),
      s2Width: parseFloat(getComputedStyle(document.getElementById('s2-box')).width)
    }))
    assert.equal(afterResize.s1, '')
    assert.equal(afterResize.s2, '1.000')
    assert.approx(afterResize.s2Width, 100, 0.6)
  })

  test('初始化的 setViewport 与 ratio 对齐，页面无脚本异常', { contract: 'README: scale 运行时的正常启动与刷新' }, async () => {
    await fixture.gotoHtml(WIDTH_PAGE)
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
      return {
        innerWidth: window.innerWidth,
        scale: document.documentElement.style.getPropertyValue('--s1-scale'),
        expected: (window.innerWidth / 375).toFixed(3)
      }
    })
    assert.equal(result.innerWidth, 1000)
    assert.equal(result.scale, result.expected)
    assert.deepEqual(fixture.page.errors, [])
  })
})
