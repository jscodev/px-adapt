import { assert, describe, test } from '../lib/test-kit.mjs'
import { mod } from '../lib/source.mjs'
import { getValue, makeRoot, rule, runPlugin } from '../lib/postcss-host.mjs'

const expectError = (fn, needle) => {
  const error = assert.throws(fn)
  assert.includes(error.message, 'PxAdapt')
  if (needle) assert.includes(error.message, needle)
}

describe('入参校验与错误', () => {
  describe('pxAdaptPlugin', () => {
    test('缺少 options 抛错', { contract: 'README: options 缺失时抛错' }, () => {
      expectError(() => mod.pxAdaptPlugin(), 'options are required')
    })

    test('options 为 null / 基本类型时抛错', { contract: 'README: 错误用法会抛出指明问题的错误' }, () => {
      expectError(() => mod.pxAdaptPlugin(null), 'options are required')
      expectError(() => mod.pxAdaptPlugin('scale'), 'options are required')
      expectError(() => mod.pxAdaptPlugin(42), 'options are required')
    })

    test('mode 不是 vw 或 scale 时抛错', { contract: 'README: mode 不是 vw 或 scale 时抛错' }, () => {
      for (const value of ['auto', '', 'VW', 'Scale', null]) {
        expectError(() => mod.pxAdaptPlugin({ mode: value, basis: 750, name: 'c3' }), 'mode must be')
      }
    })

    test('vw 模式缺少 basis 时抛错', { contract: 'README: basis 缺失 / 不是正数时抛错（插件在 vw 模式校验）' }, () => {
      expectError(() => mod.pxAdaptPlugin({ name: 'c3' }), 'basis must be')
      expectError(() => mod.pxAdaptPlugin({ mode: 'vw', name: 'c3' }), 'basis must be')
    })

    test('vw 模式 basis 为 0、负数、NaN、非数字时抛错', { contract: 'README: basis 缺失 / 不是正数时抛错' }, () => {
      for (const value of [0, -1, -750, NaN, Infinity, -Infinity, '750', null, undefined]) {
        expectError(() => mod.pxAdaptPlugin({ basis: value, name: 'c3' }), 'basis must be')
      }
    })

    test('vw 模式 name 缺失、空串、空白串或非字符串时抛错', { contract: 'README: name 缺失或为空时抛错' }, () => {
      for (const value of [undefined, '', '   ', 123, null]) {
        expectError(() => mod.pxAdaptPlugin({ basis: 750, name: value }), 'name is required')
      }
    })

    test('scale 模式 name 缺失、空串、空白串或非字符串时抛错', { contract: 'README: name 缺失或为空时抛错' }, () => {
      for (const value of [undefined, '', '   ', 123, null]) {
        expectError(() => mod.pxAdaptPlugin({ mode: 'scale', name: value }), 'name is required')
      }
    })

    test('scale 模式不校验 basis（插件仅在 vw 模式校验）', { contract: 'README: 插件仅在 vw 模式校验 basis' }, () => {
      assert.doesNotThrow(() => mod.pxAdaptPlugin({ mode: 'scale', name: 's1', basis: 0 }))
      assert.doesNotThrow(() => mod.pxAdaptPlugin({ mode: 'scale', name: 's1', basis: 'bad' }))
    })

    test('省略 mode 时不因存在 scale 专用选项而切换为 scale', { contract: 'README: 两种模式不会根据场景自动切换；省略 mode 等同于 vw' }, () => {
      const plugin = mod.pxAdaptPlugin({ basis: 750, name: 's1', cssVarPxMap: ['--s1-gap'] })
      const root = makeRoot(rule(':root', ['--s1-gap', '10px']))
      runPlugin(plugin, root)
      assert.equal(getValue(root, ':root', '--s1-gap'), '1.3333vw')
    })
  })

  describe('initPxAdapt（Node 非浏览器环境）', () => {
    test('缺少 options 抛错', { contract: 'README: options 缺失时抛错' }, () => {
      expectError(() => mod.initPxAdapt(), 'options are required')
    })

    test('options 为 null / 基本类型时抛错', { contract: 'README: 错误用法会抛出指明问题的错误' }, () => {
      expectError(() => mod.initPxAdapt(null), 'options are required')
      expectError(() => mod.initPxAdapt('vw'), 'options are required')
      expectError(() => mod.initPxAdapt(750), 'options are required')
    })

    test('mode 不是 vw 或 scale 时抛错', { contract: 'README: mode 不是 vw 或 scale 时抛错' }, () => {
      for (const value of ['auto', '', 'VW', 'Scale', null]) {
        expectError(() => mod.initPxAdapt({ mode: value, basis: 750, name: 'c3' }), 'mode must be')
      }
    })

    test('vw 模式 basis 缺失、非正数或非数字时抛错', { contract: 'README: basis 缺失 / 不是正数时抛错（运行时两种模式都校验）' }, () => {
      for (const value of [undefined, 0, -750, NaN, Infinity, -Infinity, '750', null]) {
        expectError(() => mod.initPxAdapt({ basis: value, name: 'c3' }), 'basis must be')
      }
    })

    test('scale 模式 basis 缺失、非正数或非数字时抛错', { contract: 'README: basis 缺失 / 不是正数时抛错（运行时两种模式都校验）' }, () => {
      for (const value of [undefined, 0, -375, NaN, Infinity, -Infinity, '375', null]) {
        expectError(() => mod.initPxAdapt({ mode: 'scale', basis: value, name: 's1' }), 'basis must be')
      }
    })

    test('name 缺失、空串、空白串或非字符串时抛错', { contract: 'README: name 缺失或为空时抛错' }, () => {
      for (const mode of ['vw', 'scale']) {
        for (const value of [undefined, '', '   ', 123, null]) {
          expectError(() => mod.initPxAdapt({ mode, basis: 750, name: value }), 'name is required')
        }
      }
    })

    test('合法 vw 参数在非浏览器环境调用时抛错', { contract: 'README: initPxAdapt 在非浏览器环境调用会抛错' }, () => {
      expectError(() => mod.initPxAdapt({ basis: 750, name: 'c3' }), 'browser environment')
      expectError(() => mod.initPxAdapt({ mode: 'vw', basis: 750, name: 'c3' }), 'browser environment')
    })

    test('合法 scale 参数在非浏览器环境调用时抛错', { contract: 'README: initPxAdapt 在非浏览器环境调用会抛错' }, () => {
      expectError(() => mod.initPxAdapt({ mode: 'scale', basis: 375, name: 's1' }), 'browser environment')
    })

    test('参数校验先于浏览器环境校验', { contract: 'README: 错误用法会抛出指明问题的错误' }, () => {
      expectError(() => mod.initPxAdapt({ name: 'c3' }), 'basis must be')
      expectError(() => mod.initPxAdapt({ mode: 'scale', name: 's1' }), 'basis must be')
    })
  })
})
