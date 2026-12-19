import { assert, beforeAll, afterAll, beforeEach, describe, test } from '../lib/test-kit.mjs'
import { startRouteServer } from '../lib/browser.mjs'
import { htmlDocument, startRuntimeFixture } from '../lib/runtime-fixture.mjs'

describe('浏览器运行时 · vw 模式', () => {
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

  test('省略 mode 默认为 vw，句柄为 { mode, refresh } 且无 destroy', { contract: 'README: mode 默认为 vw；vw 句柄含 mode 与 refresh，destroy 列为 —' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-box { width: 200px; }</style>' }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ basis: 750, name: 'c3' })
      return {
        mode: handle.mode,
        refresh: typeof handle.refresh,
        destroy: typeof handle.destroy,
        width: document.styleSheets[0].cssRules[0].style.getPropertyValue('width')
      }
    })
    assert.equal(result.mode, 'vw')
    assert.equal(result.refresh, 'function')
    assert.equal(result.destroy, 'undefined')
    assert.equal(result.width, '26.6667vw')
  })

  test('显式 mode: vw 正常工作且立即转换已就绪样式表', { contract: 'README: 浏览器运行时 —— vw 模式；页面就绪后执行一次' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-box { width: 75px; }</style>' }))
    const width = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ mode: 'vw', basis: 750, name: 'c3' })
      if (handle.mode !== 'vw') throw new Error('unexpected mode')
      return document.styleSheets[0].cssRules[0].style.getPropertyValue('width')
    })
    assert.equal(width, '10vw')
  })

  test('样式表：前缀类的精确名、连字符、下划线、伪类、后代、逗号选择器均转换', { contract: 'README: 规则选择器之一带前缀类名时处于范围内' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: `<style>
        .c3 { width: 10px; }
        .c3-box { width: 20px; }
        .c3_box { width: 30px; }
        .c3-box:hover { width: 40px; }
        .parent .c3-box { width: 50px; }
        .other, .c3-box { width: 60px; }
        .c3-box .child { width: 70px; }
      </style>`
    }))
    const widths = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      return [...document.styleSheets[0].cssRules].map((rule) => rule.style.getPropertyValue('width'))
    })
    assert.deepEqual(widths, ['1.3333vw', '2.6667vw', '4vw', '5.3333vw', '6.6667vw', '8vw', '9.3333vw'])
  })

  test('样式表：前缀相似与范围外选择器保持原样', { contract: 'README: 范围外保持原样；前缀类为 .name、.name-*、.name_*' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: `<style>
        .c30-box { width: 10px; }
        .c3x { width: 20px; }
        .x-c3-box { width: 30px; }
        .other { width: 40px; }
        [data-x="c3"] { width: 50px; }
      </style>`
    }))
    const widths = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      return [...document.styleSheets[0].cssRules].map((rule) => rule.style.getPropertyValue('width'))
    })
    assert.deepEqual(widths, ['10px', '20px', '30px', '40px', '50px'])
  })

  test(':root 规则只转换前缀家族变量（--name-* / --name_*）', { contract: 'README: vw 模式只转换前缀家族的变量（--c3-*、--c3_*），其他设计令牌不受影响' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>:root { --c3-a: 16px; --c3_a: 20px; --brand: 16px; font-size: 16px; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.styleSheets[0].cssRules[0].style
      return {
        a: style.getPropertyValue('--c3-a'),
        b: style.getPropertyValue('--c3_a'),
        brand: style.getPropertyValue('--brand'),
        fontSize: style.getPropertyValue('font-size')
      }
    })
    assert.deepEqual(values, { a: '2.1333vw', b: '2.6667vw', brand: '16px', fontSize: '16px' })
  })

  test('以 html / :root 为祖先的选择器不触发根规则', { contract: 'README: 对于 :root / html 规则，vw 模式只转换前缀家族的变量' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>html body { --c3-a: 16px; width: 16px; } :root .child { --c3-b: 16px; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const bodyRule = document.styleSheets[0].cssRules[0].style
      const childRule = document.styleSheets[0].cssRules[1].style
      return {
        bodyVar: bodyRule.getPropertyValue('--c3-a'),
        bodyWidth: bodyRule.getPropertyValue('width'),
        childVar: childRule.getPropertyValue('--c3-b')
      }
    })
    assert.deepEqual(values, { bodyVar: '16px', bodyWidth: '16px', childVar: '16px' })
  })

  test('html 规则只转换前缀家族变量，普通属性不动', { contract: 'README: 对于 :root / html 规则，vw 模式只转换前缀家族的变量' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>html { --c3-a: 16px; --brand: 16px; font-size: 16px; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.styleSheets[0].cssRules[0].style
      return {
        a: style.getPropertyValue('--c3-a'),
        brand: style.getPropertyValue('--brand'),
        fontSize: style.getPropertyValue('font-size')
      }
    })
    assert.deepEqual(values, { a: '2.1333vw', brand: '16px', fontSize: '16px' })
  })

  test('excludeVariables 在样式表 :root / html 规则中排除指定变量', { contract: 'README: 列在 excludeVariables 里的变量在 :root / html 规则中保持原值' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>:root { --c3-skip: 16px; --c3-keep: 16px; } html { --c3-skip: 20px; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3', excludeVariables: ['--c3-skip'] })
      const rootStyle = document.styleSheets[0].cssRules[0].style
      const htmlStyle = document.styleSheets[0].cssRules[1].style
      return {
        rootSkip: rootStyle.getPropertyValue('--c3-skip'),
        rootKeep: rootStyle.getPropertyValue('--c3-keep'),
        htmlSkip: htmlStyle.getPropertyValue('--c3-skip')
      }
    })
    assert.deepEqual(values, { rootSkip: '16px', rootKeep: '2.1333vw', htmlSkip: '20px' })
  })

  test('excludeVariables 不影响前缀类规则中的变量声明', { contract: 'README: 列在 excludeVariables 里的变量在 :root / html 规则中保持原值' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-box { --c3-skip: 16px; }</style>'
    }))
    const value = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3', excludeVariables: ['--c3-skip'] })
      return document.styleSheets[0].cssRules[0].style.getPropertyValue('--c3-skip')
    })
    assert.equal(value, '2.1333vw')
  })

  test('前缀类规则内的普通 CSS 变量声明同样被转换', { contract: 'README: 规则选择器之一带前缀类名时处于范围内' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-box { --c3-x: 16px; --brand: 8px; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.styleSheets[0].cssRules[0].style
      return {
        prefixVar: style.getPropertyValue('--c3-x'),
        otherVar: style.getPropertyValue('--brand')
      }
    })
    assert.deepEqual(values, { prefixVar: '2.1333vw', otherVar: '1.0667vw' })
  })

  test('excludeClasses 精确排除类名，不排除同前缀的其他类', { contract: 'README: 列在 excludeClasses 里的类名永不算作前缀类' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-skip { width: 10px; } .c3-skip-more { width: 20px; } .c3-box { width: 30px; }</style>'
    }))
    const widths = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3', excludeClasses: ['c3-skip'] })
      return [...document.styleSheets[0].cssRules].map((rule) => rule.style.getPropertyValue('width'))
    })
    assert.deepEqual(widths, ['10px', '2.6667vw', '4vw'])
  })

  test('excludePxValues 默认空数组：1px 转换为 vw', { contract: 'README: vw 运行时 excludePxValues 默认 []' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-box { border: 1px solid red; }</style>' }))
    const borderTop = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      return document.styleSheets[0].cssRules[0].style.getPropertyValue('border-top-width')
    })
    assert.equal(borderTop, '0.1333vw')
  })

  test('excludePxValues 自定义列表按绝对数值排除正负值', { contract: 'README: 条目是 px 字符串；按绝对数值匹配，因此 -1px 也被 1px 覆盖' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-box { border: 1px solid red; margin: -1px 2px; width: 0.5px; height: 20px; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3', excludePxValues: ['1px', '0.5px'] })
      const style = document.styleSheets[0].cssRules[0].style
      return {
        borderTop: style.getPropertyValue('border-top-width'),
        marginTop: style.getPropertyValue('margin-top'),
        marginLeft: style.getPropertyValue('margin-left'),
        width: style.getPropertyValue('width'),
        height: style.getPropertyValue('height')
      }
    })
    assert.deepEqual(values, {
      borderTop: '1px',
      marginTop: '-1px',
      marginLeft: '0.2667vw',
      width: '0.5px',
      height: '2.6667vw'
    })
  })

  test('px 换算使用 basis 并固定 4 位小数（正数、负数、零、小数、复合值）', { contract: 'README: 按 basis 计算出的 vw；结果固定 4 位小数' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-box { width: 16px; height: 200px; margin: -10px 20px; top: 0px; padding: 0.5px; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1); }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.styleSheets[0].cssRules[0].style
      return {
        width: style.getPropertyValue('width'),
        height: style.getPropertyValue('height'),
        marginTop: style.getPropertyValue('margin-top'),
        marginLeft: style.getPropertyValue('margin-left'),
        top: style.getPropertyValue('top'),
        paddingTop: style.getPropertyValue('padding-top'),
        shadow: style.getPropertyValue('box-shadow')
      }
    })
    assert.equal(values.width, '2.1333vw')
    assert.equal(values.height, '26.6667vw')
    assert.equal(values.marginTop, '-1.3333vw')
    assert.equal(values.marginLeft, '2.6667vw')
    assert.equal(values.top, '0vw')
    assert.equal(values.paddingTop, '0.0667vw')
    assert.includes(values.shadow, '0.2667vw')
    assert.includes(values.shadow, '0.5333vw')
    assert.includes(values.shadow, 'rgba(0, 0, 0, 0.1)')
    assert.equal(values.shadow.includes('2px'), false)
    assert.equal(values.shadow.includes('4px'), false)
  })

  test('!important 优先级与值一并保留', { contract: 'README: 复合值逐值转换，!important 保留' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-box { width: 200px !important; }</style>' }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.styleSheets[0].cssRules[0].style
      return { value: style.getPropertyValue('width'), priority: style.getPropertyPriority('width') }
    })
    assert.deepEqual(result, { value: '26.6667vw', priority: 'important' })
  })

  test('非 px 声明保持原样', { contract: 'README: 只改写 px 值' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-box { width: auto; line-height: 1.5; margin: 1rem; padding: 10%; color: #333; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.styleSheets[0].cssRules[0].style
      return {
        width: style.getPropertyValue('width'),
        lineHeight: style.getPropertyValue('line-height'),
        margin: style.getPropertyValue('margin'),
        padding: style.getPropertyValue('padding'),
        color: style.getPropertyValue('color')
      }
    })
    assert.deepEqual(values, { width: 'auto', lineHeight: '1.5', margin: '1rem', padding: '10%', color: 'rgb(51, 51, 51)' })
  })

  test('属性选择器、:not() 与引号/URL 内容不被误转换', { contract: 'README: 规则选择器之一带前缀类名时处于范围内；只改写 px 值' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: `<style>
        [data-x=".c3"] { width: 16px; }
        .other:not(.c3) { width: 16px; }
        .c3-box { content: "16px"; background-image: url(16px.png); width: 16px; }
      </style>`
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const rules = [...document.styleSheets[0].cssRules]
      return {
        attr: rules[0].style.getPropertyValue('width'),
        not: rules[1].style.getPropertyValue('width'),
        content: rules[2].style.getPropertyValue('content'),
        background: rules[2].style.getPropertyValue('background-image'),
        width: rules[2].style.getPropertyValue('width')
      }
    })
    assert.equal(values.attr, '16px')
    assert.equal(values.not, '16px')
    assert.equal(values.content, '"16px"')
    assert.includes(values.background, '16px.png')
    assert.equal(values.background.includes('vw'), false)
    assert.equal(values.width, '2.1333vw')
  })

  test(':root / html 选择器大小写不敏感', { contract: 'README: :root / html 规则只转换前缀家族变量' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>HTML { --c3-a: 16px; width: 16px; } :ROOT { --c3-b: 16px; }</style>'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const rules = [...document.styleSheets[0].cssRules]
      return {
        a: rules[0].style.getPropertyValue('--c3-a'),
        width: rules[0].style.getPropertyValue('width'),
        b: rules[1].style.getPropertyValue('--c3-b')
      }
    })
    assert.deepEqual(values, { a: '2.1333vw', width: '16px', b: '2.1333vw' })
  })

  test('<html> 的 style 属性中的前缀家族变量被转换，其他变量不动', { contract: 'README: 读取通过 <html> 的 style 属性设置的前缀家族变量' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      htmlAttrs: ' style="--c3-inline: 32px; --c3_other: 16px; --brand: 8px;"'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.documentElement.style
      return {
        inline: style.getPropertyValue('--c3-inline'),
        other: style.getPropertyValue('--c3_other'),
        brand: style.getPropertyValue('--brand')
      }
    })
    assert.deepEqual(values, { inline: '4.2667vw', other: '2.1333vw', brand: '8px' })
  })

  test('excludeVariables 同样作用于 <html> 的 style 属性', { contract: 'README: excludeVariables 在 :root / html 规则中保持原值；读取 <html> 的 style 属性' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      htmlAttrs: ' style="--c3-skip: 16px; --c3-inline: 32px;"'
    }))
    const values = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3', excludeVariables: ['--c3-skip'] })
      const style = document.documentElement.style
      return {
        skip: style.getPropertyValue('--c3-skip'),
        inline: style.getPropertyValue('--c3-inline')
      }
    })
    assert.deepEqual(values, { skip: '16px', inline: '4.2667vw' })
  })

  test('adoptedStyleSheets 挂载的样式表会被转换', { contract: 'README: 读取通过 adoptedStyleSheets 挂载的样式表' }, async () => {
    await fixture.gotoHtml(htmlDocument())
    const result = await fixture.page.evaluate(async () => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync('.c3-adopted { width: 75px; } .other { width: 75px; }')
      document.adoptedStyleSheets = [sheet]
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      return {
        adopted: sheet.cssRules[0].style.getPropertyValue('width'),
        other: sheet.cssRules[1].style.getPropertyValue('width')
      }
    })
    assert.deepEqual(result, { adopted: '10vw', other: '75px' })
  })

  test('@keyframes 块内关键帧的 px 值被转换', { contract: 'README: 转换 @keyframes 块' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>@keyframes slide { from { width: 10px; } to { width: 20px; } }</style>'
    }))
    const widths = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const keyframes = [...document.styleSheets[0].cssRules].find((rule) => rule.type === CSSRule.KEYFRAMES_RULE)
      return [...keyframes.cssRules].map((rule) => rule.style.getPropertyValue('width'))
    })
    assert.deepEqual(widths, ['1.3333vw', '2.6667vw'])
  })

  test('@media / @supports / @layer 容器内的规则不被运行时处理', { contract: 'README: 其余 at 规则容器（@media、@supports、@layer 等）不处理' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: `<style>
        .c3-top { width: 200px; }
        @media (min-width: 1px) { .c3-media { width: 200px; } }
        @supports (display: grid) { .c3-supports { width: 200px; } }
        @layer base { .c3-layer { width: 200px; } }
      </style>`
    }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const rules = [...document.styleSheets[0].cssRules]
      const top = rules[0].style.getPropertyValue('width')
      const nested = rules.slice(1).map((container) => ({
        selector: container.cssRules[0].selectorText,
        width: container.cssRules[0].style.getPropertyValue('width')
      }))
      return { top, nested }
    })
    assert.equal(result.top, '26.6667vw')
    assert.deepEqual(result.nested, [
      { selector: '.c3-media', width: '200px' },
      { selector: '.c3-supports', width: '200px' },
      { selector: '.c3-layer', width: '200px' }
    ])
  })

  test('跨域样式表被跳过且不抛错，同源样式表仍正常转换', { contract: 'README: 跨域样式表无法被脚本读取，会被跳过；同源样式表正常读取' }, async () => {
    const cross = await startRouteServer(new Map([
      ['/cross.css', { body: '.c3-cross { width: 100px; }', type: 'text/css; charset=utf-8' }]
    ]))
    try {
      await fixture.gotoHtml(htmlDocument({
        head: `<link rel="stylesheet" href="${cross.origin}/cross.css"><style>.c3-local { width: 75px; }</style>`,
        body: '<div class="c3-cross">x</div>'
      }))
      const result = await fixture.page.evaluate(async () => {
        const mod = await import('/px-adapt.js')
        mod.initPxAdapt({ basis: 750, name: 'c3' })
        const local = [...document.styleSheets[1].cssRules].find((rule) => rule.selectorText === '.c3-local')
        const crossElement = document.querySelector('.c3-cross')
        return {
          local: local.style.getPropertyValue('width'),
          crossWidth: getComputedStyle(crossElement).width,
          sheets: document.styleSheets.length
        }
      })
      assert.equal(result.sheets, 2)
      assert.equal(result.local, '10vw')
      assert.equal(result.crossWidth, '100px')
      assert.deepEqual(fixture.page.errors, [])
    } finally {
      await cross.close()
    }
  })

  test('refresh 立即重新执行转换，可转换新增样式表', { contract: 'README: 新增或修改样式表后调用 handle.refresh()' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-first { width: 75px; }</style>' }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ basis: 750, name: 'c3' })
      const style = document.createElement('style')
      style.textContent = '.c3-late { width: 150px; } .other { width: 150px; }'
      document.head.appendChild(style)
      const before = style.sheet.cssRules[0].style.getPropertyValue('width')
      handle.refresh()
      const after = style.sheet.cssRules[0].style.getPropertyValue('width')
      const other = style.sheet.cssRules[1].style.getPropertyValue('width')
      return { before, after, other }
    })
    assert.deepEqual(result, { before: '150px', after: '20vw', other: '150px' })
  })

  test('refresh 可转换通过 insertRule 新增的规则', { contract: 'README: 新增或修改样式表后调用 handle.refresh()' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-first { width: 75px; }</style>' }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ basis: 750, name: 'c3' })
      const sheet = document.styleSheets[0]
      sheet.insertRule('.c3-inserted { width: 300px; }', sheet.cssRules.length)
      handle.refresh()
      return sheet.cssRules[1].style.getPropertyValue('width')
    })
    assert.equal(result, '40vw')
  })

  test('refresh 可转换已存在样式表中新写入的 px 值', { contract: 'README: 新增或修改样式表后调用 handle.refresh()' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-box { width: 75px; }</style>' }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ basis: 750, name: 'c3' })
      const rule = document.styleSheets[0].cssRules[0]
      rule.style.setProperty('width', '150px')
      const before = rule.style.getPropertyValue('width')
      handle.refresh()
      const after = rule.style.getPropertyValue('width')
      return { before, after }
    })
    assert.deepEqual(result, { before: '150px', after: '20vw' })
  })

  test('refresh 重复调用幂等，不二次改写', { contract: 'README: 结果固定 4 位小数；vw 值不含 px' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-box { width: 200px; margin: -10px 20px !important; }</style>' }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const handle = mod.initPxAdapt({ basis: 750, name: 'c3' })
      handle.refresh()
      handle.refresh()
      const style = document.styleSheets[0].cssRules[0].style
      return {
        width: style.getPropertyValue('width'),
        marginTop: style.getPropertyValue('margin-top'),
        marginLeft: style.getPropertyValue('margin-left'),
        priority: style.getPropertyPriority('margin-top')
      }
    })
    assert.deepEqual(result, {
      width: '26.6667vw',
      marginTop: '-1.3333vw',
      marginLeft: '2.6667vw',
      priority: 'important'
    })
  })

  test('多个前缀运行时按各自 basis 独立转换', { contract: 'README: 一个运行时对应一个前缀；按各自的 name 与对应 basis 分别调用一次' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-box { width: 75px; } .d4-box { width: 75px; } .other { width: 75px; }</style>'
    }))
    const widths = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      mod.initPxAdapt({ basis: 375, name: 'd4' })
      return [...document.styleSheets[0].cssRules].map((rule) => rule.style.getPropertyValue('width'))
    })
    assert.deepEqual(widths, ['10vw', '20vw', '75px'])
  })

  test('同一前缀重复调用返回各自的句柄并再次执行转换（幂等）', { contract: 'README: 浏览器运行时就地转换已加载的样式表；vw 模式调用为幂等' }, async () => {
    await fixture.gotoHtml(htmlDocument({ head: '<style>.c3-box { width: 200px; }</style>' }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      const first = mod.initPxAdapt({ basis: 750, name: 'c3' })
      const second = mod.initPxAdapt({ basis: 750, name: 'c3' })
      return {
        firstMode: first.mode,
        secondMode: second.mode,
        width: document.styleSheets[0].cssRules[0].style.getPropertyValue('width')
      }
    })
    assert.deepEqual(result, { firstMode: 'vw', secondMode: 'vw', width: '26.6667vw' })
  })

  test('转换时保留规则的样式表归属与优先级，页面无脚本异常', { contract: 'README: 读取同源样式表与 <html> style 属性；错误用法抛错' }, async () => {
    await fixture.gotoHtml(htmlDocument({
      head: '<style>.c3-a { width: 75px !important; } .c3-b { color: red; }</style>',
      body: '<div class="c3-a">x</div>'
    }))
    const result = await fixture.page.evaluate(async () => {
      const mod = await import('/px-adapt.js')
      mod.initPxAdapt({ basis: 750, name: 'c3' })
      const rules = document.styleSheets[0].cssRules
      return {
        width: rules[0].style.getPropertyValue('width'),
        priority: rules[0].style.getPropertyPriority('width'),
        color: rules[1].style.getPropertyValue('color')
      }
    })
    assert.deepEqual(result, { width: '10vw', priority: 'important', color: 'red' })
    assert.deepEqual(fixture.page.errors, [])
  })

  test('文档仍在加载时等待 DOMContentLoaded，触发后才转换', { contract: 'README: 页面就绪后执行一次（文档仍在加载时等待 DOMContentLoaded）' }, async () => {
    await fixture.gotoHtml(`<!doctype html><html><head><meta charset="utf-8">
<style>:root { --c3-a: 16px; } .c3-box { width: 200px; }</style>
<script src="/px-adapt-global.js"></script>
<script>
  window.__readyStateAtInit = document.readyState;
  window.__handle = window.__pxAdapt.initPxAdapt({ basis: 750, name: 'c3' });
  window.__beforeDCL1 = document.styleSheets[0].cssRules[0].style.getPropertyValue('--c3-a');
</script>
</head><body>
<div class="c3-box">x</div>
<script>
  window.__beforeDCL2 = document.styleSheets[0].cssRules[0].style.getPropertyValue('--c3-a');
</script>
</body></html>`)
    const result = await fixture.page.evaluate(() => ({
      readyStateAtInit: window.__readyStateAtInit,
      beforeDCL1: window.__beforeDCL1,
      beforeDCL2: window.__beforeDCL2,
      afterDCL: document.styleSheets[0].cssRules[0].style.getPropertyValue('--c3-a'),
      boxWidth: document.styleSheets[0].cssRules[1].style.getPropertyValue('width'),
      mode: window.__handle.mode,
      refresh: typeof window.__handle.refresh
    }))
    assert.deepEqual(result, {
      readyStateAtInit: 'loading',
      beforeDCL1: '16px',
      beforeDCL2: '16px',
      afterDCL: '2.1333vw',
      boxWidth: '26.6667vw',
      mode: 'vw',
      refresh: 'function'
    })
    assert.deepEqual(fixture.page.errors, [])
  })
})
