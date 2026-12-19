import { assert, describe, test } from '../lib/test-kit.mjs'
import { mod } from '../lib/source.mjs'
import { atRule, getValue, makeRoot, rule, runPlugin } from '../lib/postcss-host.mjs'

const run = (options, ...nodes) => {
  const plugin = mod.pxAdaptPlugin({ mode: 'scale', name: 's1', ...options })
  const root = makeRoot(...nodes)
  runPlugin(plugin, root)
  return root
}

describe('PostCSS 插件 · scale 模式', () => {
  test('插件标记与 Rule 钩子形态', { contract: 'README: scale 模式 PostCSS 插件' }, () => {
    const plugin = mod.pxAdaptPlugin({ mode: 'scale', name: 's1' })
    assert.equal(plugin.postcss, undefined)
    assert.equal(plugin.postcssPlugin, 'px-adapt')
    assert.typeOf(plugin.Rule, 'function')
  })

  test('scale 插件不要求 basis，传不同 basis 结果一致', { contract: 'README: scale 插件不使用 basis；插件仅在 vw 模式校验' }, () => {
    const make = (options) => {
      const plugin = mod.pxAdaptPlugin({ mode: 'scale', name: 's1', ...options })
      const root = makeRoot(rule('.s1-box', ['width', '200px']))
      runPlugin(plugin, root)
      return getValue(root, '.s1-box', 'width')
    }
    assert.equal(make({}), 'calc(200 * var(--s1-px, 1px))')
    assert.equal(make({ basis: 375 }), 'calc(200 * var(--s1-px, 1px))')
    assert.equal(make({ basis: 750 }), 'calc(200 * var(--s1-px, 1px))')
  })

  test('基本改写：px 变为 calc(N * var(--name-px, 1px))', { contract: 'README: 把 px 值改写为 calc(N * var(--name-px, 1px))' }, () => {
    const root = run({}, rule('.s1-box',
      ['width', '200px'],
      ['height', '20px'],
      ['padding', '10px']
    ))
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(200 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'height'), 'calc(20 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'padding'), 'calc(10 * var(--s1-px, 1px))')
  })

  test('负数、小数、零值保留原始数字形态', { contract: 'README: 每个未被排除的 px 值改写为 calc(N * var(--name-px, 1px))' }, () => {
    const root = run({ excludePxValues: [] }, rule('.s1-box',
      ['margin', '-10px 20px'],
      ['width', '0.5px'],
      ['height', '.5px'],
      ['top', '0px']
    ))
    assert.equal(getValue(root, '.s1-box', 'margin'), 'calc(-10 * var(--s1-px, 1px)) calc(20 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(0.5 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'height'), 'calc(.5 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'top'), 'calc(0 * var(--s1-px, 1px))')
  })

  test('复合值与函数内 px 逐值改写', { contract: 'README: 范围内规则中每个未被排除的 px 值改写' }, () => {
    const root = run({}, rule('.s1-box',
      ['margin', '10px 20px'],
      ['box-shadow', '0 2px 4px rgba(0, 0, 0, 0.1)'],
      ['transform', 'translate(10px, 20px)']
    ))
    assert.equal(getValue(root, '.s1-box', 'margin'), 'calc(10 * var(--s1-px, 1px)) calc(20 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'box-shadow'), '0 calc(2 * var(--s1-px, 1px)) calc(4 * var(--s1-px, 1px)) rgba(0, 0, 0, 0.1)')
    assert.equal(getValue(root, '.s1-box', 'transform'), 'translate(calc(10 * var(--s1-px, 1px)), calc(20 * var(--s1-px, 1px)))')
  })

  test('px 单位按 CSS 规则大小写不敏感', { contract: 'README: 每个未被排除的 px 值改写（CSS 单位大小写不敏感）' }, () => {
    const root = run({ excludePxValues: [] }, rule('.s1-box', ['width', '10PX']))
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(10 * var(--s1-px, 1px))')
  })

  test('科学计数法 px 值可改写', { contract: 'README: 每个未被排除的 px 值改写' }, () => {
    const root = run({ excludePxValues: [] }, rule('.s1-box', ['width', '1e2px'], ['height', '1.5e1PX']))
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(1e2 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'height'), 'calc(1.5e1 * var(--s1-px, 1px))')
  })

  test('引号字符串与 url() 中的 px 保持原样', { contract: 'README: 复合值逐值改写，非 px 值保持原样' }, () => {
    const root = run({}, rule('.s1-box',
      ['content', '"16px"'],
      ['quotes', "'10px '"],
      ['background-image', 'url(16px.png)'],
      ['background', 'url("16px.png") 16px'],
      ['padding', '16px /* 20px */'],
      ['width', '16px']
    ))
    assert.equal(getValue(root, '.s1-box', 'content'), '"16px"')
    assert.equal(getValue(root, '.s1-box', 'quotes'), "'10px '")
    assert.equal(getValue(root, '.s1-box', 'background-image'), 'url(16px.png)')
    assert.equal(getValue(root, '.s1-box', 'background'), 'url("16px.png") calc(16 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'padding'), 'calc(16 * var(--s1-px, 1px)) /* 20px */')
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(16 * var(--s1-px, 1px))')
  })

  test('属性选择器、注释与 :not() 中的 .s1 不算前缀类', { contract: 'README: 规则选择器之一带前缀类名时处于范围内' }, () => {
    const escaped = String.raw`.foo\.s1`
    const escapedBracket = String.raw`.foo\[.s1`
    const root = run({},
      rule('[data-x=".s1"]', ['width', '16px']),
      rule('.other:not(.s1)', ['width', '16px']),
      rule('.other/* .s1 */', ['width', '16px']),
      rule(escaped, ['width', '16px']),
      rule(escapedBracket, ['width', '16px']),
      rule('.s1:not(.other)', ['width', '16px']),
      rule('.other:not(.s1), .s1-ok', ['width', '20px'])
    )
    assert.equal(getValue(root, '[data-x=".s1"]', 'width'), '16px')
    assert.equal(getValue(root, '.other:not(.s1)', 'width'), '16px')
    assert.equal(getValue(root, '.other/* .s1 */', 'width'), '16px')
    assert.equal(getValue(root, escaped, 'width'), '16px')
    assert.equal(getValue(root, escapedBracket, 'width'), 'calc(16 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1:not(.other)', 'width'), 'calc(16 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.other:not(.s1), .s1-ok', 'width'), 'calc(20 * var(--s1-px, 1px))')
  })

  test(':root / html 选择器大小写不敏感', { contract: 'README: scale 模式在 :root / html 规则中改写 cssVarPxMap 变量' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap'] },
      rule('HTML', ['--s1-gap', '16px'], ['--s1-radius', '8px']),
      rule(':ROOT', ['--s1-gap', '20px']),
      rule('html /* root */', ['--s1-gap', '24px'])
    )
    assert.equal(getValue(root, 'HTML', '--s1-gap'), 'calc(16 * var(--s1-px, 1px))')
    assert.equal(getValue(root, 'HTML', '--s1-radius'), '8px')
    assert.equal(getValue(root, ':ROOT', '--s1-gap'), 'calc(20 * var(--s1-px, 1px))')
    assert.equal(getValue(root, 'html /* root */', '--s1-gap'), 'calc(24 * var(--s1-px, 1px))')
  })

  test('!important 保留', { contract: 'README: margin: -10px 20px !important 改写后保留 !important' }, () => {
    const root = run({}, rule('.s1-box', ['margin', '-10px 20px !important']))
    assert.equal(getValue(root, '.s1-box', 'margin'), 'calc(-10 * var(--s1-px, 1px)) calc(20 * var(--s1-px, 1px)) !important')
  })

  test('excludePxValues 默认是 [1px]：1px 与 -1px 保持原样', { contract: "README: scale excludePxValues 默认 ['1px']，按绝对数值匹配" }, () => {
    const root = run({}, rule('.s1-box',
      ['border', '1px solid #ccc'],
      ['margin', '-1px 2px'],
      ['outline', '1PX solid red']
    ))
    assert.equal(getValue(root, '.s1-box', 'border'), '1px solid #ccc')
    assert.equal(getValue(root, '.s1-box', 'margin'), '-1px calc(2 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'outline'), '1PX solid red')
  })

  test('excludePxValues 显式空数组：1px 会被改写', { contract: 'README: 可传入 options.excludePxValues 覆盖默认值' }, () => {
    const root = run({ excludePxValues: [] }, rule('.s1-box', ['border', '1px solid #ccc']))
    assert.equal(getValue(root, '.s1-box', 'border'), 'calc(1 * var(--s1-px, 1px)) solid #ccc')
  })

  test('excludePxValues 自定义列表按绝对数值匹配', { contract: 'README: excludePxValues 按绝对数值匹配' }, () => {
    const root = run({ excludePxValues: ['0.5px', '2px'] }, rule('.s1-box',
      ['border', '0.5px solid'],
      ['margin', '-2px 1px'],
      ['height', '2.0px']
    ))
    assert.equal(getValue(root, '.s1-box', 'border'), '0.5px solid')
    assert.equal(getValue(root, '.s1-box', 'margin'), '-2px calc(1 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'height'), '2.0px')
  })

  test('excludePxValues 负值按绝对值排除，非 px 条目忽略', { contract: 'README: excludePxValues 条目是 px 字符串并按绝对数值匹配' }, () => {
    const root = run({ excludePxValues: ['-1px', '10%', ' 2px '] }, rule('.s1-box',
      ['border', '1px solid red'],
      ['margin', '-1px 10px'],
      ['width', '2px'],
      ['height', '20px']
    ))
    assert.equal(getValue(root, '.s1-box', 'border'), '1px solid red')
    assert.equal(getValue(root, '.s1-box', 'margin'), '-1px calc(10 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'width'), '2px')
    assert.equal(getValue(root, '.s1-box', 'height'), 'calc(20 * var(--s1-px, 1px))')
  })

  test('不含 px 的值保持原样', { contract: 'README: 只改写 px 值' }, () => {
    const root = run({}, rule('.s1-box',
      ['width', 'auto'],
      ['line-height', '1.5'],
      ['margin', '1rem'],
      ['padding', '10%'],
      ['color', '#333']
    ))
    assert.equal(getValue(root, '.s1-box', 'width'), 'auto')
    assert.equal(getValue(root, '.s1-box', 'line-height'), '1.5')
    assert.equal(getValue(root, '.s1-box', 'margin'), '1rem')
    assert.equal(getValue(root, '.s1-box', 'padding'), '10%')
    assert.equal(getValue(root, '.s1-box', 'color'), '#333')
  })

  test('已引用 var(--name-px...) 的声明整条跳过', { contract: 'README: 已经引用 var(--name-px...) 的声明不会被再次改写' }, () => {
    const root = run({ excludePxValues: [] }, rule('.s1-box',
      ['width', 'calc(200 * var(--s1-px, 1px))'],
      ['height', 'calc(10px + var(--s1-px, 1px))']
    ))
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(200 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'height'), 'calc(10px + var(--s1-px, 1px))')
  })

  test('引用其他前缀的 var 不触发跳过', { contract: 'README: 只有 var(--name-px...) 不重复改写' }, () => {
    const root = run({}, rule('.s1-box', ['width', 'calc(10px + var(--s2-px, 1px))']))
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(calc(10 * var(--s1-px, 1px)) + var(--s2-px, 1px))')
  })

  test('重复运行插件不会二次改写', { contract: 'README: 重复运行插件不会改写两遍' }, () => {
    const plugin = mod.pxAdaptPlugin({ mode: 'scale', name: 's1' })
    const root = makeRoot(rule('.s1-box', ['width', '200px'], ['margin', '-10px 20px']))
    runPlugin(plugin, root)
    const first = getValue(root, '.s1-box', 'width')
    const firstMargin = getValue(root, '.s1-box', 'margin')
    runPlugin(plugin, root)
    assert.equal(getValue(root, '.s1-box', 'width'), first)
    assert.equal(getValue(root, '.s1-box', 'margin'), firstMargin)
  })

  test('前缀类范围：.name、.name-*、.name_*、伪类、后代、逗号选择器', { contract: 'README: 规则选择器之一带前缀类名时处于范围内' }, () => {
    const root = run({ excludePxValues: [] },
      rule('.s1', ['width', '10px']),
      rule('.s1-box', ['width', '20px']),
      rule('.s1_box', ['width', '30px']),
      rule('.s1-box:hover', ['width', '40px']),
      rule('.parent .s1-box', ['width', '50px']),
      rule('.other, .s1-box', ['width', '60px']),
      rule('.s1-box .child', ['width', '70px'])
    )
    assert.equal(getValue(root, '.s1', 'width'), 'calc(10 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(20 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1_box', 'width'), 'calc(30 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box:hover', 'width'), 'calc(40 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.parent .s1-box', 'width'), 'calc(50 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.other, .s1-box', 'width'), 'calc(60 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box .child', 'width'), 'calc(70 * var(--s1-px, 1px))')
  })

  test('前缀相似但不算前缀类的选择器保持原样', { contract: 'README: 前缀类为 .name、.name-*、.name_*' }, () => {
    const root = run({ excludePxValues: [] },
      rule('.s10-box', ['width', '10px']),
      rule('.s1x', ['width', '20px']),
      rule('.x-s1-box', ['width', '30px']),
      rule('.other', ['width', '40px']),
      rule('[data-x="s1"]', ['width', '50px'])
    )
    assert.equal(getValue(root, '.s10-box', 'width'), '10px')
    assert.equal(getValue(root, '.s1x', 'width'), '20px')
    assert.equal(getValue(root, '.x-s1-box', 'width'), '30px')
    assert.equal(getValue(root, '.other', 'width'), '40px')
    assert.equal(getValue(root, '[data-x="s1"]', 'width'), '50px')
  })

  test('excludeClasses 精确排除类名，不排除同前缀的其他类', { contract: 'README: 列在 excludeClasses 里的类名永不算作前缀类' }, () => {
    const root = run({ excludeClasses: ['s1-skip'] },
      rule('.s1-skip', ['width', '10px']),
      rule('.s1-skip-more', ['width', '20px']),
      rule('.s1-box', ['width', '30px'])
    )
    assert.equal(getValue(root, '.s1-skip', 'width'), '10px')
    assert.equal(getValue(root, '.s1-skip-more', 'width'), 'calc(20 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'width'), 'calc(30 * var(--s1-px, 1px))')
  })

  test(':root 只改写 cssVarPxMap 列出的变量，其他声明保持原样', { contract: 'README: scale 模式只转换属性名列在 cssVarPxMap 里的声明' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap'] }, rule(':root',
      ['--s1-gap', '12px'],
      ['--s1-radius', '8px'],
      ['font-size', '16px']
    ))
    assert.equal(getValue(root, ':root', '--s1-gap'), 'calc(12 * var(--s1-px, 1px))')
    assert.equal(getValue(root, ':root', '--s1-radius'), '8px')
    assert.equal(getValue(root, ':root', 'font-size'), '16px')
  })

  test('cssVarPxMap 未列出变量时 :root 不转换', { contract: 'README: cssVarPxMap 是显式选择加入的变量列表' }, () => {
    const root = run({}, rule(':root', ['--s1-gap', '12px']))
    assert.equal(getValue(root, ':root', '--s1-gap'), '12px')
  })

  test('html 与 html.dark 规则中的 cssVarPxMap 变量同样改写', { contract: 'README: 变量需声明在 :root / html 规则或带前缀类名的规则中' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap'] },
      rule('html', ['--s1-gap', '12px']),
      rule('html.dark', ['--s1-gap', '20px'])
    )
    assert.equal(getValue(root, 'html', '--s1-gap'), 'calc(12 * var(--s1-px, 1px))')
    assert.equal(getValue(root, 'html.dark', '--s1-gap'), 'calc(20 * var(--s1-px, 1px))')
  })

  test('cssVarPxMap 变量不受 excludePxValues 限制', { contract: 'README: 显式列出的变量不受 px 排除项限制' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap'] }, rule(':root', ['--s1-gap', '1px']))
    assert.equal(getValue(root, ':root', '--s1-gap'), 'calc(1 * var(--s1-px, 1px))')
  })

  test('cssVarPxMap 支持多个变量与多值声明，且均不受 excludePxValues 限制', { contract: 'README: cssVarPxMap 是显式选择加入的变量列表；显式列出的变量不受 px 排除项限制' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap', '--s1-pad'] }, rule(':root',
      ['--s1-gap', '1px'],
      ['--s1-pad', '1px 2px'],
      ['--s1-other', '1px']
    ))
    assert.equal(getValue(root, ':root', '--s1-gap'), 'calc(1 * var(--s1-px, 1px))')
    assert.equal(getValue(root, ':root', '--s1-pad'), 'calc(1 * var(--s1-px, 1px)) calc(2 * var(--s1-px, 1px))')
    assert.equal(getValue(root, ':root', '--s1-other'), '1px')
  })

  test('cssVarPxMap 变量在带前缀类名的规则中同样改写且不受排除项限制', { contract: 'README: 变量需声明在 :root / html 规则或带前缀类名的规则中；显式列出的变量不受 px 排除项限制' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap'] }, rule('.s1-box',
      ['--s1-gap', '1px'],
      ['width', '1px'],
      ['height', '20px']
    ))
    assert.equal(getValue(root, '.s1-box', '--s1-gap'), 'calc(1 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-box', 'width'), '1px')
    assert.equal(getValue(root, '.s1-box', 'height'), 'calc(20 * var(--s1-px, 1px))')
  })

  test('cssVarPxMap 变量声明在范围外规则时不改写', { contract: 'README: 变量需声明在 :root / html 规则或带前缀类名的规则中' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap'] }, rule('.other', ['--s1-gap', '12px']))
    assert.equal(getValue(root, '.other', '--s1-gap'), '12px')
  })

  test('cssVarPxMap 的形似根选择器不触发', { contract: 'README: 变量需声明在 :root / html 规则中' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap'] },
      rule(':rootful', ['--s1-gap', '12px']),
      rule('html5', ['--s1-gap', '12px'])
    )
    assert.equal(getValue(root, ':rootful', '--s1-gap'), '12px')
    assert.equal(getValue(root, 'html5', '--s1-gap'), '12px')
  })

  test('cssVarPxMap 值与已改写表达式或非 px 值保持原样', { contract: 'README: 已经引用 var(--name-px...) 的声明不会被再次改写' }, () => {
    const root = run({ cssVarPxMap: ['--s1-gap', '--s1-size'] }, rule(':root',
      ['--s1-gap', 'calc(12 * var(--s1-px, 1px))'],
      ['--s1-size', 'auto']
    ))
    assert.equal(getValue(root, ':root', '--s1-gap'), 'calc(12 * var(--s1-px, 1px))')
    assert.equal(getValue(root, ':root', '--s1-size'), 'auto')
  })

  test('@media / @supports / @layer 内的匹配规则同样转换', { contract: 'README: 规则选择器命中时，@media / @supports / @layer 块内的规则同样会被转换' }, () => {
    const root = run({},
      atRule('media', '(min-width: 1px)', rule('.s1-media', ['width', '200px'])),
      atRule('supports', '(display: grid)', rule('.s1-supports', ['width', '100px'])),
      atRule('layer', 'base', rule('.s1-layer', ['width', '75px']))
    )
    assert.equal(getValue(root, '.s1-media', 'width'), 'calc(200 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-supports', 'width'), 'calc(100 * var(--s1-px, 1px))')
    assert.equal(getValue(root, '.s1-layer', 'width'), 'calc(75 * var(--s1-px, 1px))')
  })

  test('未命中的规则保持原有声明不变', { contract: 'README: 范围外保持原样' }, () => {
    const root = run({}, rule('.other', ['width', '200px'], ['margin', '10px !important']))
    assert.equal(getValue(root, '.other', 'width'), '200px')
    assert.equal(getValue(root, '.other', 'margin'), '10px !important')
  })
})
