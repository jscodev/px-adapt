import {
  AssertionError,
  assert,
  describe,
  test
} from '../lib/test-kit.mjs'

const capture = (fn) => {
  try {
    fn()
  } catch (error) {
    return error
  }
  throw new Error('期望抛出错误，但调用正常返回')
}

describe('测试框架自检', () => {
  test('assert.ok：真值通过、假值抛 AssertionError', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.ok(true, 'true'))
    const error = capture(() => assert.ok(false, 'false'))
    assert.ok(error instanceof AssertionError)
    assert.includes(error.message, 'false')
  })

  test('assert.equal：严格相等通过、类型不同失败', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.equal('vw', 'vw'))
    assert.doesNotThrow(() => assert.equal(1, 1))
    const error = capture(() => assert.equal(1, '1'))
    assert.ok(error instanceof AssertionError)
    assert.includes(error.message, '期望')
  })

  test('assert.notEqual：不等通过、相等失败', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.notEqual(1, 2))
    assert.ok(capture(() => assert.notEqual(1, 1)) instanceof AssertionError)
  })

  test('assert.deepEqual：数组与对象按内容比较', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.deepEqual({ a: 1, b: [2, 3] }, { b: [2, 3], a: 1 }))
    const error = capture(() => assert.deepEqual({ a: [1, 2] }, { a: [1, 3] }))
    assert.ok(error instanceof AssertionError)
    assert.includes(error.message, '深度比较不相等')
  })

  test('assert.includes：字符串与数组包含通过、缺失失败', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.includes('px-adapt', 'adapt'))
    assert.doesNotThrow(() => assert.includes(['a', 'b'], 'b'))
    assert.ok(capture(() => assert.includes('px-adapt', 'missing')) instanceof AssertionError)
    assert.ok(capture(() => assert.includes(['a'], 'b')) instanceof AssertionError)
  })

  test('assert.match：匹配通过、不匹配失败', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.match('26.6667vw', /^\d+\.\d{4}vw$/))
    assert.ok(capture(() => assert.match('26.6667vw', /px$/)) instanceof AssertionError)
  })

  test('assert.typeOf：类型一致通过、不一致失败', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.typeOf('c3', 'string'))
    assert.ok(capture(() => assert.typeOf(1, 'string')) instanceof AssertionError)
  })

  test('assert.approx：容差内通过、容差外失败', { contract: '测试框架自检' }, () => {
    assert.doesNotThrow(() => assert.approx(10.01, 10, 0.02))
    const error = capture(() => assert.approx(10.05, 10, 0.02))
    assert.ok(error instanceof AssertionError)
    assert.includes(error.message, '± 0.02')
  })

  test('assert.throws：字符串、正则、构造函数判据均可用', { contract: '测试框架自检' }, () => {
    const thrower = () => { throw new Error('PxAdapt: boom') }
    const fromString = assert.throws(thrower, 'boom')
    assert.equal(fromString.message, 'PxAdapt: boom')
    assert.doesNotThrow(() => assert.throws(thrower, /PxAdapt/))
    assert.doesNotThrow(() => assert.throws(thrower, Error))
    assert.ok(capture(() => assert.throws(() => {}, 'boom')) instanceof AssertionError)
    assert.ok(capture(() => assert.throws(thrower, 'other')) instanceof AssertionError)
  })

  test('assert.doesNotThrow：不抛通过、抛出失败', { contract: '测试框架自检' }, () => {
    assert.equal(assert.doesNotThrow(() => 42), 42)
    const error = capture(() => assert.doesNotThrow(() => { throw new Error('boom') }))
    assert.ok(error instanceof AssertionError)
    assert.includes(error.message, 'boom')
  })
})
