import { assert, describe, test } from '../lib/test-kit.mjs'
import { mod } from '../lib/source.mjs'
import { atRule, getValue, makeRoot, rule, runPlugin } from '../lib/postcss-host.mjs'

const run = (options, ...nodes) => {
  const plugin = mod.pxAdaptPlugin({ mode: 'vw', basis: 750, name: 'c3', ...options })
  const root = makeRoot(...nodes)
  runPlugin(plugin, root)
  return root
}

describe('PostCSS 插件 · vw 模式', () => {
  test('插件标记与钩子形态', { contract: 'README: pxAdaptPlugin 在任何接受 PostCSS 插件的构建链可用' }, () => {
    const plugin = mod.pxAdaptPlugin({ basis: 750, name: 'c3' })
    assert.equal(plugin.postcss, undefined)
    assert.equal(plugin.postcssPlugin, 'px-adapt')
    assert.typeOf(plugin.Once, 'function')
  })

  test('省略 mode 时按 vw 模式工作', { contract: 'README: 省略 mode 等同于 vw' }, () => {
    const plugin = mod.pxAdaptPlugin({ basis: 750, name: 'c3' })
    const root = makeRoot(rule('.c3-box', ['width', '200px']))
    runPlugin(plugin, root)
    assert.equal(getValue(root, '.c3-box', 'width'), '26.6667vw')
  })

  test('显式 mode: vw 与省略 mode 结果一致', { contract: 'README: mode 默认 vw，可显式传入' }, () => {
    const plugin = mod.pxAdaptPlugin({ mode: 'vw', basis: 750, name: 'c3' })
    const root = makeRoot(rule('.c3-box', ['width', '200px']))
    runPlugin(plugin, root)
    assert.equal(getValue(root, '.c3-box', 'width'), '26.6667vw')
  })

  test('basis 750：px 按设计宽度换算为 vw', { contract: 'README: 按 basis 计算出的 vw，结果固定 4 位小数' }, () => {
    const root = run({ basis: 750 }, rule('.c3-box',
      ['--a', '16px'],
      ['--b', '375px'],
      ['--c', '750px'],
      ['--d', '1px'],
      ['--e', '0.5px']
    ))
    assert.equal(getValue(root, '.c3-box', '--a'), '2.1333vw')
    assert.equal(getValue(root, '.c3-box', '--b'), '50vw')
    assert.equal(getValue(root, '.c3-box', '--c'), '100vw')
    assert.equal(getValue(root, '.c3-box', '--d'), '0.1333vw')
    assert.equal(getValue(root, '.c3-box', '--e'), '0.0667vw')
  })

  test('basis 375：同一 px 值按 375 设计宽度换算', { contract: 'README: basis 为设计稿宽度，如 375、750、1920' }, () => {
    const root = run({ basis: 375 }, rule('.c3-box',
      ['width', '375px'],
      ['height', '16px'],
      ['padding', '200px']
    ))
    assert.equal(getValue(root, '.c3-box', 'width'), '100vw')
    assert.equal(getValue(root, '.c3-box', 'height'), '4.2667vw')
    assert.equal(getValue(root, '.c3-box', 'padding'), '53.3333vw')
  })

  test('basis 1920：同一 px 值按 1920 设计宽度换算', { contract: 'README: basis 为设计稿宽度，如 375、750、1920' }, () => {
    const root = run({ basis: 1920 }, rule('.c3-box',
      ['width', '192px'],
      ['height', '10px']
    ))
    assert.equal(getValue(root, '.c3-box', 'width'), '10vw')
    assert.equal(getValue(root, '.c3-box', 'height'), '0.5208vw')
  })

  test('舍入固定 4 位小数（含负数、小数、零）', { contract: 'README: 结果固定 4 位小数，不可配置' }, () => {
    const root = run({}, rule('.c3-box',
      ['a', '2px'],
      ['b', '4px'],
      ['c', '-0.5px'],
      ['d', '0.05px'],
      ['e', '0px']
    ))
    assert.equal(getValue(root, '.c3-box', 'a'), '0.2667vw')
    assert.equal(getValue(root, '.c3-box', 'b'), '0.5333vw')
    assert.equal(getValue(root, '.c3-box', 'c'), '-0.0667vw')
    assert.equal(getValue(root, '.c3-box', 'd'), '0.0067vw')
    assert.equal(getValue(root, '.c3-box', 'e'), '0vw')
  })

  test('复合值逐值转换，非 px 片段保持原样', { contract: 'README: 复合值逐值转换' }, () => {
    const root = run({}, rule('.c3-box',
      ['border', '1px solid #ccc'],
      ['box-shadow', '0 2px 4px rgba(0, 0, 0, 0.1)'],
      ['transform', 'translate(10px, 20px)']
    ))
    assert.equal(getValue(root, '.c3-box', 'border'), '0.1333vw solid #ccc')
    assert.equal(getValue(root, '.c3-box', 'box-shadow'), '0 0.2667vw 0.5333vw rgba(0, 0, 0, 0.1)')
    assert.equal(getValue(root, '.c3-box', 'transform'), 'translate(1.3333vw, 2.6667vw)')
  })

  test('px 单位按 CSS 规则大小写不敏感', { contract: 'README: 按 basis 计算出的 vw，px 值按 CSS 长度单位处理' }, () => {
    const root = run({}, rule('.c3-box', ['width', '75PX'], ['height', '10Px']))
    assert.equal(getValue(root, '.c3-box', 'width'), '10vw')
    assert.equal(getValue(root, '.c3-box', 'height'), '1.3333vw')
  })

  test('引号字符串与 url() 中的 px 保持原样', { contract: 'README: 复合值逐值转换，非 px 值保持原样' }, () => {
    const root = run({}, rule('.c3-box',
      ['content', '"16px"'],
      ['quotes', "'10px '"],
      ['background-image', 'url(16px.png)'],
      ['background', 'url("16px.png") 16px'],
      ['padding', '16px /* 20px */'],
      ['width', '16px']
    ))
    assert.equal(getValue(root, '.c3-box', 'content'), '"16px"')
    assert.equal(getValue(root, '.c3-box', 'quotes'), "'10px '")
    assert.equal(getValue(root, '.c3-box', 'background-image'), 'url(16px.png)')
    assert.equal(getValue(root, '.c3-box', 'background'), 'url("16px.png") 2.1333vw')
    assert.equal(getValue(root, '.c3-box', 'padding'), '2.1333vw /* 20px */')
    assert.equal(getValue(root, '.c3-box', 'width'), '2.1333vw')
  })

  test('属性选择器、注释与 :not() 中的 .c3 不算前缀类', { contract: 'README: 规则选择器之一带前缀类名时处于范围内' }, () => {
    const escaped = String.raw`.foo\.c3`
    const escapedBracket = String.raw`.foo\[.c3`
    const root = run({},
      rule('[data-x=".c3"]', ['width', '16px']),
      rule('.other:not(.c3)', ['width', '16px']),
      rule('.other/* .c3 */', ['width', '16px']),
      rule(escaped, ['width', '16px']),
      rule(escapedBracket, ['width', '16px']),
      rule('.c3:not(.other)', ['width', '16px']),
      rule('.other:not(.c3), .c3-ok', ['width', '20px'])
    )
    assert.equal(getValue(root, '[data-x=".c3"]', 'width'), '16px')
    assert.equal(getValue(root, '.other:not(.c3)', 'width'), '16px')
    assert.equal(getValue(root, '.other/* .c3 */', 'width'), '16px')
    assert.equal(getValue(root, escaped, 'width'), '16px')
    assert.equal(getValue(root, escapedBracket, 'width'), '2.1333vw')
    assert.equal(getValue(root, '.c3:not(.other)', 'width'), '2.1333vw')
    assert.equal(getValue(root, '.other:not(.c3), .c3-ok', 'width'), '2.6667vw')
  })

  test(':root / html 选择器大小写不敏感', { contract: 'README: vw 模式在 :root / html 规则中只转换前缀家族变量' }, () => {
    const root = run({},
      rule('HTML', ['--c3-a', '16px'], ['--brand', '16px'], ['width', '16px']),
      rule(':ROOT', ['--c3-b', '16px'], ['--brand', '16px'], ['width', '16px']),
      rule('html /* root */', ['--c3-c', '16px'], ['--brand', '16px'], ['width', '16px'])
    )
    assert.equal(getValue(root, 'HTML', '--c3-a'), '2.1333vw')
    assert.equal(getValue(root, 'HTML', '--brand'), '16px')
    assert.equal(getValue(root, 'HTML', 'width'), '16px')
    assert.equal(getValue(root, ':ROOT', '--c3-b'), '2.1333vw')
    assert.equal(getValue(root, ':ROOT', '--brand'), '16px')
    assert.equal(getValue(root, ':ROOT', 'width'), '16px')
    assert.equal(getValue(root, 'html /* root */', '--c3-c'), '2.1333vw')
    assert.equal(getValue(root, 'html /* root */', '--brand'), '16px')
    assert.equal(getValue(root, 'html /* root */', 'width'), '16px')
  })

  test('负值与无前导零的小数可用', { contract: 'README: 复合值逐值转换，px 值可有符号与小数' }, () => {
    const root = run({}, rule('.c3-box',
      ['margin', '-10px 20px'],
      ['width', '.5px']
    ))
    assert.equal(getValue(root, '.c3-box', 'margin'), '-1.3333vw 2.6667vw')
    assert.equal(getValue(root, '.c3-box', 'width'), '0.0667vw')
  })

  test('科学计数法 px 值可转换', { contract: 'README: px 值按数值换算' }, () => {
    const root = run({}, rule('.c3-box', ['width', '1e2px'], ['height', '1.5e1PX']))
    assert.equal(getValue(root, '.c3-box', 'width'), '13.3333vw')
    assert.equal(getValue(root, '.c3-box', 'height'), '2vw')
  })

  test('!important 保留', { contract: 'README: !important 保留' }, () => {
    const root = run({}, rule('.c3-box', ['margin', '-10px 20px !important']))
    assert.equal(getValue(root, '.c3-box', 'margin'), '-1.3333vw 2.6667vw !important')
  })

  test('不含 px 的值保持原样', { contract: 'README: 只改写 px 值' }, () => {
    const root = run({}, rule('.c3-box',
      ['width', 'auto'],
      ['line-height', '1.5'],
      ['margin', '1rem'],
      ['padding', '10%'],
      ['color', '#333'],
      ['height', '10vw']
    ))
    assert.equal(getValue(root, '.c3-box', 'width'), 'auto')
    assert.equal(getValue(root, '.c3-box', 'line-height'), '1.5')
    assert.equal(getValue(root, '.c3-box', 'margin'), '1rem')
    assert.equal(getValue(root, '.c3-box', 'padding'), '10%')
    assert.equal(getValue(root, '.c3-box', 'color'), '#333')
    assert.equal(getValue(root, '.c3-box', 'height'), '10vw')
  })

  test('excludePxValues 默认是空数组：1px 会被转换', { contract: 'README: vw 插件 excludePxValues 默认 []' }, () => {
    const root = run({}, rule('.c3-box', ['border', '1px solid red']))
    assert.equal(getValue(root, '.c3-box', 'border'), '0.1333vw solid red')
  })

  test('excludePxValues 显式空数组同样转换 1px', { contract: 'README: excludePxValues 默认 []，可显式传入' }, () => {
    const root = run({ excludePxValues: [] }, rule('.c3-box', ['border', '1px solid red']))
    assert.equal(getValue(root, '.c3-box', 'border'), '0.1333vw solid red')
  })

  test('excludePxValues 按绝对数值排除正负值', { contract: 'README: 按绝对数值匹配，因此 -1px 也被 1px 覆盖' }, () => {
    const root = run({ excludePxValues: ['1px', '0.5px'] }, rule('.c3-box',
      ['border', '1px solid red'],
      ['margin', '-1px 2px'],
      ['width', '0.5px'],
      ['height', '-0.5px'],
      ['padding', '1.0px']
    ))
    assert.equal(getValue(root, '.c3-box', 'border'), '1px solid red')
    assert.equal(getValue(root, '.c3-box', 'margin'), '-1px 0.2667vw')
    assert.equal(getValue(root, '.c3-box', 'width'), '0.5px')
    assert.equal(getValue(root, '.c3-box', 'height'), '-0.5px')
    assert.equal(getValue(root, '.c3-box', 'padding'), '1.0px')
  })

  test('excludePxValues 只排除列出的数值，其他值照常转换', { contract: 'README: 列在 excludePxValues 里的值保持原尺寸' }, () => {
    const root = run({ excludePxValues: ['2px'] }, rule('.c3-box',
      ['border', '1px solid red'],
      ['width', '2px'],
      ['height', '20px']
    ))
    assert.equal(getValue(root, '.c3-box', 'border'), '0.1333vw solid red')
    assert.equal(getValue(root, '.c3-box', 'width'), '2px')
    assert.equal(getValue(root, '.c3-box', 'height'), '2.6667vw')
  })

  test('excludePxValues 负值按绝对值排除，非 px 条目忽略', { contract: 'README: excludePxValues 条目是 px 字符串并按绝对数值匹配' }, () => {
    const root = run({ excludePxValues: ['-1px', '10%', ' 2px '] }, rule('.c3-box',
      ['border', '1px solid red'],
      ['margin', '-1px 10px'],
      ['width', '2px'],
      ['height', '20px']
    ))
    assert.equal(getValue(root, '.c3-box', 'border'), '1px solid red')
    assert.equal(getValue(root, '.c3-box', 'margin'), '-1px 1.3333vw')
    assert.equal(getValue(root, '.c3-box', 'width'), '2px')
    assert.equal(getValue(root, '.c3-box', 'height'), '2.6667vw')
  })

  test('前缀类范围：.name、.name-*、.name_*、伪类、后代、逗号选择器', { contract: 'README: 规则选择器之一带前缀类名时处于范围内' }, () => {
    const root = run({},
      rule('.c3', ['width', '10px']),
      rule('.c3-box', ['width', '20px']),
      rule('.c3_box', ['width', '30px']),
      rule('.c3-box:hover', ['width', '40px']),
      rule('.parent .c3-box', ['width', '50px']),
      rule('.other, .c3-box', ['width', '60px']),
      rule('.c3-box .child', ['width', '70px'])
    )
    assert.equal(getValue(root, '.c3', 'width'), '1.3333vw')
    assert.equal(getValue(root, '.c3-box', 'width'), '2.6667vw')
    assert.equal(getValue(root, '.c3_box', 'width'), '4vw')
    assert.equal(getValue(root, '.c3-box:hover', 'width'), '5.3333vw')
    assert.equal(getValue(root, '.parent .c3-box', 'width'), '6.6667vw')
    assert.equal(getValue(root, '.other, .c3-box', 'width'), '8vw')
    assert.equal(getValue(root, '.c3-box .child', 'width'), '9.3333vw')
  })

  test('前缀相似但不算前缀类的选择器保持原样', { contract: 'README: 前缀类为 .name、.name-*、.name_*' }, () => {
    const root = run({},
      rule('.c30-box', ['width', '10px']),
      rule('.c3x', ['width', '20px']),
      rule('.x-c3-box', ['width', '30px']),
      rule('.other', ['width', '40px']),
      rule('[data-x="c3"]', ['width', '50px'])
    )
    assert.equal(getValue(root, '.c30-box', 'width'), '10px')
    assert.equal(getValue(root, '.c3x', 'width'), '20px')
    assert.equal(getValue(root, '.x-c3-box', 'width'), '30px')
    assert.equal(getValue(root, '.other', 'width'), '40px')
    assert.equal(getValue(root, '[data-x="c3"]', 'width'), '50px')
  })

  test('excludeClasses 精确排除类名，不排除同前缀的其他类', { contract: 'README: 列在 excludeClasses 里的类名永不算作前缀类' }, () => {
    const root = run({ excludeClasses: ['c3-skip'] },
      rule('.c3-skip', ['width', '10px']),
      rule('.c3-skip-more', ['width', '20px']),
      rule('.c3-box', ['width', '30px'])
    )
    assert.equal(getValue(root, '.c3-skip', 'width'), '10px')
    assert.equal(getValue(root, '.c3-skip-more', 'width'), '2.6667vw')
    assert.equal(getValue(root, '.c3-box', 'width'), '4vw')
  })

  test(':root 只转换前缀家族变量，其他变量与普通属性不动', { contract: 'README: vw 模式只转换前缀家族的变量（--c3-*、--c3_*）' }, () => {
    const root = run({}, rule(':root',
      ['--c3-a', '16px'],
      ['--c3_a', '20px'],
      ['--brand', '16px'],
      ['font-size', '16px']
    ))
    assert.equal(getValue(root, ':root', '--c3-a'), '2.1333vw')
    assert.equal(getValue(root, ':root', '--c3_a'), '2.6667vw')
    assert.equal(getValue(root, ':root', '--brand'), '16px')
    assert.equal(getValue(root, ':root', 'font-size'), '16px')
  })

  test('html 规则与 :root 一样只转换前缀家族变量', { contract: 'README: 对于 :root / html 规则，vw 模式只转换前缀家族的变量' }, () => {
    const root = run({}, rule('html',
      ['--c3-a', '16px'],
      ['--c3_a', '20px'],
      ['--brand', '16px'],
      ['font-size', '16px']
    ))
    assert.equal(getValue(root, 'html', '--c3-a'), '2.1333vw')
    assert.equal(getValue(root, 'html', '--c3_a'), '2.6667vw')
    assert.equal(getValue(root, 'html', '--brand'), '16px')
    assert.equal(getValue(root, 'html', 'font-size'), '16px')
  })

  test('excludeVariables 在 :root 规则中排除指定变量', { contract: 'README: 列在 excludeVariables 里的变量在 :root / html 规则中保持原值' }, () => {
    const root = run({ excludeVariables: ['--c3-skip'] }, rule(':root',
      ['--c3-skip', '16px'],
      ['--c3-keep', '16px'],
      ['--c3_skip', '20px']
    ))
    assert.equal(getValue(root, ':root', '--c3-skip'), '16px')
    assert.equal(getValue(root, ':root', '--c3-keep'), '2.1333vw')
    assert.equal(getValue(root, ':root', '--c3_skip'), '2.6667vw')
  })

  test('excludeVariables 在 html 规则中同样排除指定变量', { contract: 'README: 列在 excludeVariables 里的变量在 :root / html 规则中保持原值' }, () => {
    const root = run({ excludeVariables: ['--c3-skip'] }, rule('html',
      ['--c3-skip', '16px'],
      ['--c3-keep', '16px']
    ))
    assert.equal(getValue(root, 'html', '--c3-skip'), '16px')
    assert.equal(getValue(root, 'html', '--c3-keep'), '2.1333vw')
  })

  test('html.dark 等带限定的 html 选择器同样命中', { contract: 'README: 对于 :root / html 规则' }, () => {
    const root = run({}, rule('html.dark', ['--c3-a', '16px'], ['--brand', '16px']))
    assert.equal(getValue(root, 'html.dark', '--c3-a'), '2.1333vw')
    assert.equal(getValue(root, 'html.dark', '--brand'), '16px')
  })

  test(':root / html 的形似选择器不触发根规则', { contract: 'README: 转换范围限定为 :root / html 规则' }, () => {
    const root = run({},
      rule(':rootful', ['--c3-a', '16px']),
      rule('html5', ['--c3-a', '16px']),
      rule('.root', ['--c3-a', '16px'])
    )
    assert.equal(getValue(root, ':rootful', '--c3-a'), '16px')
    assert.equal(getValue(root, 'html5', '--c3-a'), '16px')
    assert.equal(getValue(root, '.root', '--c3-a'), '16px')
  })

  test('以 html / :root 为祖先的选择器不触发根规则', { contract: 'README: 转换范围限定为 :root / html 规则' }, () => {
    const root = run({},
      rule('html body', ['--c3-a', '16px']),
      rule(':root .child', ['--c3-b', '16px']),
      rule('.theme-html', ['--c3-c', '16px'])
    )
    assert.equal(getValue(root, 'html body', '--c3-a'), '16px')
    assert.equal(getValue(root, ':root .child', '--c3-b'), '16px')
    assert.equal(getValue(root, '.theme-html', '--c3-c'), '16px')
  })

  test('同时带前缀类的 :root 规则按前缀类范围转换整条规则', { contract: 'README: 规则选择器之一带前缀类名时处于范围内' }, () => {
    const root = run({}, rule(':root.c3-theme',
      ['--c3-a', '16px'],
      ['--other', '8px'],
      ['font-size', '16px']
    ))
    assert.equal(getValue(root, ':root.c3-theme', '--c3-a'), '2.1333vw')
    assert.equal(getValue(root, ':root.c3-theme', '--other'), '1.0667vw')
    assert.equal(getValue(root, ':root.c3-theme', 'font-size'), '2.1333vw')
  })

  test('前缀类规则内的 CSS 变量声明同样被转换', { contract: 'README: 规则内声明在范围内时全部转换' }, () => {
    const root = run({ excludeVariables: ['--c3-skip'] }, rule('.c3-box',
      ['--c3-x', '10px'],
      ['--brand', '20px'],
      ['--c3-skip', '16px']
    ))
    assert.equal(getValue(root, '.c3-box', '--c3-x'), '1.3333vw')
    assert.equal(getValue(root, '.c3-box', '--brand'), '2.6667vw')
    assert.equal(getValue(root, '.c3-box', '--c3-skip'), '2.1333vw')
  })

  test('@media / @supports / @layer 内的匹配规则同样转换', { contract: 'README: @media / @supports / @layer 块内的规则同样会被转换' }, () => {
    const root = run({},
      atRule('media', '(min-width: 1px)', rule('.c3-media', ['width', '200px'])),
      atRule('supports', '(display: grid)', rule('.c3-supports', ['width', '100px'])),
      atRule('layer', 'base', rule('.c3-layer', ['width', '75px']))
    )
    assert.equal(getValue(root, '.c3-media', 'width'), '26.6667vw')
    assert.equal(getValue(root, '.c3-supports', 'width'), '13.3333vw')
    assert.equal(getValue(root, '.c3-layer', 'width'), '10vw')
  })

  test('重复运行插件不会二次改写', { contract: 'README: 重复运行不会改写已转换的 vw 值' }, () => {
    const plugin = mod.pxAdaptPlugin({ basis: 750, name: 'c3' })
    const root = makeRoot(rule('.c3-box', ['width', '200px']))
    runPlugin(plugin, root)
    runPlugin(plugin, root)
    assert.equal(getValue(root, '.c3-box', 'width'), '26.6667vw')
  })

  test('未命中的规则保持原有声明不变', { contract: 'README: 范围外保持原样' }, () => {
    const root = run({}, rule('.other', ['width', '200px'], ['margin', '10px !important']))
    assert.equal(getValue(root, '.other', 'width'), '200px')
    assert.equal(getValue(root, '.other', 'margin'), '10px !important')
  })
})
