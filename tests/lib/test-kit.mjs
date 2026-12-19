/**
 * Shared assertions and thin aliases over Node's built-in test runner.
 * Kept in-repo so `npm test` needs no additional test dependency.
 */
import {
  after as nodeAfter,
  afterEach as nodeAfterEach,
  before as nodeBefore,
  beforeEach as nodeBeforeEach,
  describe as nodeDescribe,
  test as nodeTest
} from 'node:test'

export class AssertionError extends Error {
  constructor(message) {
    super(message)
    this.name = 'AssertionError'
  }
}

const describeValue = (value) => {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean' || value === null || value === undefined) return String(value)
  if (value instanceof RegExp) return String(value)
  if (value instanceof Error) return `${value.name}: ${value.message}`
  try {
    return JSON.stringify(value)
  } catch (_) {
    return String(value)
  }
}

const suffix = (message) => (message ? ` — ${message}` : '')

const deepEqual = (a, b) => {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((item, index) => deepEqual(item, b[index]))
  }
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]))
}

const checkThrown = (error, expected) => {
  const message = String(error && error.message !== undefined ? error.message : error)
  if (expected === undefined) return true
  if (typeof expected === 'string') return message.includes(expected)
  if (expected instanceof RegExp) return expected.test(message)
  if (typeof expected === 'function') return error instanceof expected
  return false
}

export const assert = {
  ok(value, message) {
    if (!value) throw new AssertionError(`期望值为真，实际为 ${describeValue(value)}${suffix(message)}`)
  },

  equal(actual, expected, message) {
    if (!Object.is(actual, expected)) {
      throw new AssertionError(`期望 ${describeValue(expected)}，实际 ${describeValue(actual)}${suffix(message)}`)
    }
  },

  notEqual(actual, expected, message) {
    if (Object.is(actual, expected)) {
      throw new AssertionError(`期望不等于 ${describeValue(expected)}，实际相等${suffix(message)}`)
    }
  },

  deepEqual(actual, expected, message) {
    if (!deepEqual(actual, expected)) {
      throw new AssertionError(`深度比较不相等：期望 ${describeValue(expected)}，实际 ${describeValue(actual)}${suffix(message)}`)
    }
  },

  includes(actual, expected, message) {
    if (typeof actual === 'string') {
      if (!actual.includes(expected)) {
        throw new AssertionError(`期望字符串包含 ${describeValue(expected)}，实际 ${describeValue(actual)}${suffix(message)}`)
      }
      return
    }
    if (Array.isArray(actual)) {
      if (!actual.includes(expected)) {
        throw new AssertionError(`期望数组包含 ${describeValue(expected)}，实际 ${describeValue(actual)}${suffix(message)}`)
      }
      return
    }
    throw new AssertionError(`includes 只支持字符串和数组，实际类型 ${typeof actual}${suffix(message)}`)
  },

  match(value, pattern, message) {
    if (typeof value !== 'string' || !(pattern instanceof RegExp) || !pattern.test(value)) {
      throw new AssertionError(`期望 ${describeValue(value)} 匹配 ${String(pattern)}${suffix(message)}`)
    }
  },

  typeOf(value, expectedType, message) {
    if (typeof value !== expectedType) {
      throw new AssertionError(`期望类型 ${expectedType}，实际 ${typeof value}（${describeValue(value)}）${suffix(message)}`)
    }
  },

  approx(actual, expected, tolerance = 1e-9, message) {
    if (typeof actual !== 'number' || typeof expected !== 'number' || Number.isNaN(actual) || Number.isNaN(expected)) {
      throw new AssertionError(`approx 需要两个数字，实际 ${describeValue(actual)} / ${describeValue(expected)}${suffix(message)}`)
    }
    if (Math.abs(actual - expected) > tolerance) {
      throw new AssertionError(`期望 ${expected} ± ${tolerance}，实际 ${actual}（差 ${Math.abs(actual - expected)}）${suffix(message)}`)
    }
  },

  throws(fn, expected, message) {
    let thrown
    let didThrow = false
    try {
      fn()
    } catch (error) {
      didThrow = true
      thrown = error
    }
    if (!didThrow) {
      throw new AssertionError(`期望抛出错误，但未抛出${message ? ` — ${message}` : ''}`)
    }
    if (!checkThrown(thrown, expected)) {
      throw new AssertionError(`抛出的错误不匹配 ${describeValue(expected)}，实际 ${describeValue(thrown)}${suffix(message)}`)
    }
    return thrown
  },

  doesNotThrow(fn, message) {
    try {
      return fn()
    } catch (error) {
      throw new AssertionError(`期望不抛出错误，实际抛出 ${describeValue(error)}${suffix(message)}`)
    }
  }
}

export const describe = nodeDescribe
export const beforeEach = nodeBeforeEach
export const afterEach = nodeAfterEach
export const beforeAll = nodeBefore
export const afterAll = nodeAfter

export const test = (name, meta, fn) => {
  if (typeof meta === 'function') return nodeTest(name, meta)
  if (typeof fn === 'function') return nodeTest(name, fn)
  throw new Error(`test "${name}" requires a function`)
}

export const it = test
