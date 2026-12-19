/*
 * PxAdapt — lightweight CSS px adaptation plugin.
 *
 * Two modes share one scope contract:
 * - vw: px values become vw values (browser runtime or build-time PostCSS plugin)
 * - scale: px values become scale expressions and the browser runtime publishes the width ratio
 */

export type PxAdaptMode = 'vw' | 'scale'

export interface PxAdaptCommonOptions {
  /** class names that never count as the prefix class, even if they carry the prefix */
  excludeClasses?: string[]
}

export interface PxAdaptVwOptions extends PxAdaptCommonOptions {
  /** CSS variable names that keep their original value */
  excludeVariables?: string[]
  /** px values that keep their original size, e.g. ['1px'] for hairline borders */
  excludePxValues?: string[]
}

export interface PxAdaptScaleOptions extends PxAdaptCommonOptions {
  /**
   * CSS variables whose px definitions should scale with the screen width.
   * The variable itself must be declared in a `:root` / `html` rule or in a rule
   * whose selector carries the prefix class; its value is rewritten from
   * `NNNpx` to a scale expression, so every `var()` usage scales with it.
   */
  cssVarPxMap?: string[]
  /** px values that keep their original size (hairline borders etc.). Default: ['1px'] */
  excludePxValues?: string[]
}

export interface PxAdaptVwPluginOptions extends PxAdaptVwOptions {
  mode?: 'vw'
  /** design width in px, e.g. 750 or 1920 */
  basis: number
  /** prefix name used by the prefix class and prefix variable family */
  name: string
}

export interface PxAdaptScalePluginOptions extends PxAdaptScaleOptions {
  mode: 'scale'
  /** prefix name used by the prefix class */
  name: string
}

export type PxAdaptPluginOptions = PxAdaptVwPluginOptions | PxAdaptScalePluginOptions

export type PxAdaptRuntimeOptions =
  | ({ mode?: 'vw'; basis: number; name: string } & PxAdaptVwOptions)
  | { mode: 'scale'; basis: number; name: string }

export interface PxVwRuntimeHandle {
  readonly mode: 'vw'
  /** Re-run the conversion, e.g. after stylesheets were added or changed on the fly */
  refresh(): void
}

export interface PxScaleRuntimeHandle {
  readonly mode: 'scale'
  /** Recompute the current width ratio immediately */
  refresh(): void
  /** Remove the resize listener and the injected style rule once every caller has called destroy() */
  destroy(): void
}

export type PxAdaptHandle = PxVwRuntimeHandle | PxScaleRuntimeHandle

/** Minimal structural types for PostCSS nodes (the plugin receives them from the host build chain) */
export interface PxAdaptDeclLike {
  prop: string
  value: string
}

export interface PxAdaptRuleLike {
  selector: string
  walkDecls(callback: (decl: PxAdaptDeclLike) => void): void
}

export interface PxAdaptRootLike {
  walkRules(callback: (rule: PxAdaptRuleLike) => void): void
}

export interface PxAdaptPostcssPlugin {
  postcssPlugin: string
  Once?: (root: PxAdaptRootLike) => void
  Rule?: (rule: PxAdaptRuleLike) => void
}

const ERROR_PREFIX = 'PxAdapt'

/** Matches quoted strings, comments, url() tokens, or px values; only the captured number is rewritten */
const PX_VALUE_TOKEN_RE = /\/\*[\s\S]*?\*\/|url\(\s*(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[^)]*)\s*\)|(["'])(?:\\[\s\S]|(?!\1)[^\\])*\1|(-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)px/gi
/** Matches !important at the end of a value */
const IMPORTANT_RE = /\s*!important\s*$/i
/** Matches a selector whose subject is :root / html, avoiding lookalikes and descendant selectors */
const ROOT_SELECTOR_RE = /(?:^|,)\s*:root(?=\s*(?:,|$)|[.:\[])/i
const HTML_SELECTOR_RE = /(?:^|,)\s*html(?=\s*(?:,|$)|[.#\[:])/i
const KEYFRAMES_RULE_TYPE = 7
const KEYFRAME_RULE_TYPE = 8
const STYLE_RULE_TYPE = 1

/** Convert a px number string to a vw value against the design width basis (4 decimals) */
const toVw = (numStr: string, basis: number): string => {
  return `${Math.round((parseFloat(numStr) / basis) * 100 * 10000) / 10000}vw`
}

/** Parse ['1px', '0.5px'] into an absolute numeric exclusion set; non-px entries are ignored */
const buildExcludePxSet = (list?: string[]): Set<number> => {
  if (!Array.isArray(list)) return new Set()
  const set = new Set<number>()
  for (const item of list) {
    if (typeof item !== 'string') continue
    const match = item.trim().match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)(?:px)?$/i)
    if (!match) continue
    const n = parseFloat(match[1])
    if (!isNaN(n)) set.add(Math.abs(n))
  }
  return set
}

/** True when a custom property belongs to the prefix family: --<name>-* or --<name>_* */
const isPrefixVariable = (prop: string, prefix: string, excludeVarSet: Set<string>): boolean => {
  return !!prop && !excludeVarSet.has(prop) &&
    (prop.startsWith(`--${prefix}-`) || prop.startsWith(`--${prefix}_`))
}

/** Return the index of the closing quote of a selector string starting at start */
const skipSelectorString = (text: string, start: number): number => {
  const quote = text[start]
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++
    else if (text[i] === quote) return i
  }
  return text.length
}

/** Strip strings, attribute selectors, comments and :not() arguments so only candidate class tokens remain */
const stripNonClassSelectorText = (selector: string): string => {
  let out = ''
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]
    if (ch === '\\') {
      out += selector.slice(i, i + 2)
      i++
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipSelectorString(selector, i)
      out += ' '
      continue
    }
    if (ch === '/' && selector[i + 1] === '*') {
      const end = selector.indexOf('*/', i + 2)
      i = end === -1 ? selector.length : end + 1
      out += ' '
      continue
    }
    if (ch === '[') {
      i++
      while (i < selector.length) {
        if (selector[i] === '\\') { i += 2; continue }
        if (selector[i] === '"' || selector[i] === "'") { i = skipSelectorString(selector, i) + 1; continue }
        if (selector[i] === ']') break
        i++
      }
      out += ' '
      continue
    }
    if (ch === ':' && /^:not\s*\(/i.test(selector.slice(i))) {
      let depth = 0
      let j = i
      while (j < selector.length) {
        const c = selector[j]
        if (c === '\\') { j += 2; continue }
        if (c === '"' || c === "'") { j = skipSelectorString(selector, j) + 1; continue }
        if (c === '(') depth++
        else if (c === ')') {
          depth--
          if (depth === 0) { j++; break }
        }
        j++
      }
      i = j - 1
      out += ' '
      continue
    }
    out += ch
  }
  return out
}

/** True when one of the comma-separated selectors carries the prefix class (".name", ".name-foo", ".name_foo") */
const isPrefixClassSelector = (selector: string, prefix: string, excludeClassSet: Set<string>): boolean => {
  if (!selector || !selector.includes(prefix)) return false
  const cleaned = stripNonClassSelectorText(selector)
  if (!cleaned.includes(prefix)) return false
  return cleaned.split(',').some((part) => {
    const matches = part.match(/\.(?:\\[\s\S]|[a-zA-Z_-])(?:\\[\s\S]|[a-zA-Z0-9_-])*/g)
    return matches?.some((m) => {
      const cls = m.slice(1)
      if (excludeClassSet.has(cls)) return false
      return cls === prefix || cls.startsWith(`${prefix}-`) || cls.startsWith(`${prefix}_`)
    }) === true
  })
}

/** True when a selector targets :root or html (possibly among other selectors) */
const isRootOrHtmlSelector = (selector: string): boolean => {
  const cleaned = selector ? stripNonClassSelectorText(selector) : ''
  return ROOT_SELECTOR_RE.test(cleaned) || HTML_SELECTOR_RE.test(cleaned)
}

/** Convert a declaration value: each non-excluded px becomes vw; null when nothing changed */
const convertVwInValue = (value: string, excludePxSet: Set<number>, basis: number): string | null => {
  if (!value) return null
  const clean = value.replace(IMPORTANT_RE, '')
  const hasImportant = clean !== value
  let changed = false
  const result = clean.replace(PX_VALUE_TOKEN_RE, (match, _quote, num) => {
    if (num === undefined) return match
    const n = parseFloat(num)
    if (!isNaN(n) && excludePxSet.has(Math.abs(n))) return match
    changed = true
    return toVw(num, basis)
  })
  if (!changed) return null
  return hasImportant ? `${result} !important` : result
}

/** Convert a declaration value: each non-excluded px becomes `calc(N * var(--name-px, 1px))`; null when nothing changed */
const convertScaleInValue = (value: string, prefix: string, excludePxSet: Set<number>): string | null => {
  if (!value) return null
  // Already rewritten by a previous pass: never touch scale expressions twice
  if (value.includes(`var(--${prefix}-px`)) return null
  let changed = false
  const result = value.replace(PX_VALUE_TOKEN_RE, (match, _quote, num) => {
    if (num === undefined) return match
    const n = parseFloat(num)
    if (!isNaN(n) && excludePxSet.has(Math.abs(n))) return match
    changed = true
    return `calc(${num} * var(--${prefix}-px, 1px))`
  })
  return changed ? result : null
}

const assertName = (name: string): string => {
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error(`${ERROR_PREFIX}: name is required and must be a non-empty string`)
  }
  return name.trim()
}

const assertBasis = (basis: number): void => {
  if (typeof basis !== 'number' || !Number.isFinite(basis) || !(basis > 0)) {
    throw new Error(`${ERROR_PREFIX}: basis must be a positive number (the design width)`)
  }
}

const assertMode = (mode: string): PxAdaptMode => {
  if (mode !== 'vw' && mode !== 'scale') {
    throw new Error(`${ERROR_PREFIX}: mode must be "vw" or "scale"`)
  }
  return mode
}

const assertBrowserRuntime = (): void => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error(`${ERROR_PREFIX}: the browser runtime requires a browser environment`)
  }
}

/*
 * Browser runtime — vw mode
 */

interface CSSRuleLike {
  type: number
  selectorText?: string
  style?: CSSStyleDeclaration
  cssRules?: CSSRuleList
}
interface StyleSheetLike {
  cssRules?: CSSRuleList
  rules?: CSSRuleList
}

const startVwRuntime = (basis: number, prefix: string, options: PxAdaptVwOptions): PxVwRuntimeHandle => {
  const {
    excludeVariables = [],
    excludeClasses = [],
    excludePxValues = []
  } = options

  const excludeVarSet = Array.isArray(excludeVariables) ? new Set(excludeVariables) : new Set<string>()
  const excludeClassSet = Array.isArray(excludeClasses) ? new Set(excludeClasses) : new Set<string>()
  const excludePxSet = buildExcludePxSet(excludePxValues)

  const batch: [CSSStyleDeclaration, string, string, string][] = []

  const collect = (style: CSSStyleDeclaration | undefined, filter?: (prop: string) => boolean) => {
    if (!style) return
    for (let i = 0; i < style.length; i++) {
      const prop = style[i]
      if (filter && !filter(prop)) continue
      const converted = convertVwInValue(style.getPropertyValue(prop), excludePxSet, basis)
      if (converted) batch.push([style, prop, converted, style.getPropertyPriority(prop)])
    }
  }

  const processRules = (ruleList: CSSRuleList | undefined, depth = 0) => {
    if (!ruleList || depth > 10) return
    for (const rule of ruleList as unknown as CSSRuleLike[]) {
      try {
        if (rule.type === KEYFRAMES_RULE_TYPE && rule.cssRules) {
          processRules(rule.cssRules, depth + 1)
        } else if (rule.type === KEYFRAME_RULE_TYPE && rule.style) {
          collect(rule.style)
        } else if (rule.type === STYLE_RULE_TYPE && rule.style) {
          const sel = rule.selectorText
          if (sel && isRootOrHtmlSelector(sel)) {
            collect(rule.style, prop => isPrefixVariable(prop, prefix, excludeVarSet))
          }
          if (isPrefixClassSelector(sel || '', prefix, excludeClassSet)) {
            collect(rule.style)
          }
        }
      } catch (_) { /* a rule the browser refuses to expose is skipped */ }
    }
  }

  const convert = () => {
    batch.length = 0
    const root = document.documentElement
    if (!root) return
    for (const sheet of document.styleSheets as unknown as StyleSheetLike[]) {
      try {
        const rules = sheet.cssRules || sheet.rules
        if (rules) processRules(rules)
      } catch (_) { /* cross-origin stylesheet: not readable, skipped */ }
    }
    // Stylesheets attached via the adoptedStyleSheets API
    const adopted = (document as unknown as { adoptedStyleSheets?: StyleSheetLike[] }).adoptedStyleSheets
    if (adopted) {
      for (const sheet of adopted) {
        const rules = sheet.cssRules || sheet.rules
        if (rules) processRules(rules)
      }
    }
    // Variables set through the style attribute of <html>
    collect(root.style, prop => isPrefixVariable(prop, prefix, excludeVarSet))
    for (const [style, prop, value, priority] of batch) {
      style.setProperty(prop, value, priority)
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', convert, { once: true })
  } else {
    convert()
  }

  return { mode: 'vw', refresh: convert }
}

/*
 * Browser runtime — scale mode
 */

const scaleStyleId = (prefix: string) => `${prefix}-scale-style`

/** Inject the cascading scale-variable rule once per name; token-boundary matching keeps unrelated classes untouched */
const injectScaleStyle = (prefix: string) => {
  if (document.getElementById(scaleStyleId(prefix))) return
  const style = document.createElement('style')
  style.id = scaleStyleId(prefix)
  // `:root` keeps root-level cssVarPxMap definitions (which expand at the root
  // element) scaling; prefix-class scopes still cover their own subtrees.
  const scope = [
    ':root',
    `[class^="${prefix}-"]`,
    `[class*=" ${prefix}-"]`,
    `[class^="${prefix}_"]`,
    `[class*=" ${prefix}_"]`,
    `.${prefix}`
  ].join(', ')
  const descendants = scope.split(', ').map(s => `${s} *`).join(', ')
  style.textContent = `
    ${scope}, ${descendants} {
      --${prefix}-px: calc(1px * var(--${prefix}-scale, 1));
    }
  `
  document.head.appendChild(style)
}

/** Compute the width ratio for the current viewport and publish it as --<name>-scale on <html> */
const computeScale = (basis: number, prefix: string) => {
  const scale = window.innerWidth / basis
  document.documentElement.style.setProperty(`--${prefix}-scale`, scale.toFixed(3))
}

interface ScaleRuntimeEntry {
  refs: number
  handle: PxScaleRuntimeHandle
}

const scaleRuntimes = new Map<string, ScaleRuntimeEntry>()

const startScaleRuntime = (basis: number, prefix: string): PxScaleRuntimeHandle => {
  const existing = scaleRuntimes.get(prefix)
  if (existing) {
    existing.refs++
    return existing.handle
  }

  injectScaleStyle(prefix)
  computeScale(basis, prefix)

  let frame = 0

  const refresh = () => {
    const active = scaleRuntimes.get(prefix)
    if (!active || active.handle !== handle) return
    computeScale(basis, prefix)
  }
  const onResize = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(refresh)
  }
  window.addEventListener('resize', onResize)

  const handle: PxScaleRuntimeHandle = {
    mode: 'scale',
    refresh,
    destroy() {
      const active = scaleRuntimes.get(prefix)
      if (!active) return
      active.refs--
      if (active.refs > 0) return
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      document.getElementById(scaleStyleId(prefix))?.remove()
      document.documentElement.style.removeProperty(`--${prefix}-scale`)
      scaleRuntimes.delete(prefix)
    }
  }
  scaleRuntimes.set(prefix, { refs: 1, handle })
  return handle
}

/*
 * Public runtime entry
 */

/**
 * Start the browser runtime for one prefix name and mode.
 *
 * - `vw` mode (default): converts the page's stylesheets in place; returns `{ mode, refresh }`.
 * - `scale` mode: publishes `--<name>-scale`, cascades `--<name>-px`, and tracks viewport width;
 *   returns `{ mode, refresh, destroy }`.
 *
 * Calls with the same prefix name and mode are idempotent in vw mode (each call re-runs conversion);
 * scale mode shares one listener and style rule, removed once every handle calls `destroy()`.
 */
export function initPxAdapt(options: Extract<PxAdaptRuntimeOptions, { mode: 'scale' }>): PxScaleRuntimeHandle
export function initPxAdapt(options: Extract<PxAdaptRuntimeOptions, { mode?: 'vw' }>): PxVwRuntimeHandle
export function initPxAdapt(options: PxAdaptRuntimeOptions): PxAdaptHandle
export function initPxAdapt(options: PxAdaptRuntimeOptions): PxAdaptHandle {
  if (!options || typeof options !== 'object') {
    throw new Error(`${ERROR_PREFIX}: options are required`)
  }
  const mode = assertMode(options.mode === undefined ? 'vw' : options.mode)
  assertBasis(options.basis)
  const prefix = assertName(options.name)
  assertBrowserRuntime()

  if (mode === 'scale') {
    return startScaleRuntime(options.basis, prefix)
  }
  const vwOptions = options as Extract<PxAdaptRuntimeOptions, { mode?: 'vw' }>
  return startVwRuntime(options.basis, prefix, vwOptions)
}

/*
 * Build-time PostCSS plugin
 */

const markPostcss = <T extends PxAdaptPostcssPlugin>(plugin: T): T => {
  // PostCSS treats `postcss === true` as a plugin creator function; a ready-made
  // plugin object must only carry `postcssPlugin` (normalize() accepts it as-is).
  return plugin
}

const createVwPlugin = (options: PxAdaptVwPluginOptions): PxAdaptPostcssPlugin => {
  const { basis, name, excludeVariables = [], excludeClasses = [], excludePxValues = [] } = options
  assertBasis(basis)
  const prefix = assertName(name)

  const excludeVarSet = Array.isArray(excludeVariables) ? new Set(excludeVariables) : new Set<string>()
  const excludeClassSet = Array.isArray(excludeClasses) ? new Set(excludeClasses) : new Set<string>()
  const excludePxSet = buildExcludePxSet(excludePxValues)

  return markPostcss({
    postcssPlugin: 'px-adapt',
    Once(root: PxAdaptRootLike) {
      root.walkRules((rule) => {
        const selector = rule.selector

        const isRootOrHtml = isRootOrHtmlSelector(selector)
        const isNameClass = isPrefixClassSelector(selector, prefix, excludeClassSet)

        if (!isRootOrHtml && !isNameClass) return

        rule.walkDecls((decl) => {
          if (isRootOrHtml && !isPrefixVariable(decl.prop, prefix, excludeVarSet)) {
            if (!isNameClass) return
          }

          const converted = convertVwInValue(decl.value, excludePxSet, basis)
          if (converted) {
            decl.value = converted
          }
        })
      })
    }
  })
}

const createScalePlugin = (options: PxAdaptScalePluginOptions): PxAdaptPostcssPlugin => {
  const prefix = assertName(options.name)
  const {
    cssVarPxMap = [],
    excludePxValues = ['1px'],
    excludeClasses = []
  } = options

  const varSet = Array.isArray(cssVarPxMap) ? new Set(cssVarPxMap) : new Set<string>()
  const excludePxSet = buildExcludePxSet(excludePxValues)
  const excludeClassSet = Array.isArray(excludeClasses) ? new Set(excludeClasses) : new Set<string>()

  return markPostcss({
    postcssPlugin: 'px-adapt',
    Rule(rule: PxAdaptRuleLike) {
      const selector = rule.selector || ''
      const isPrefixClass = isPrefixClassSelector(selector, prefix, excludeClassSet)
      const isRootOrHtml = isRootOrHtmlSelector(selector)
      if (!isPrefixClass && !isRootOrHtml) return

      rule.walkDecls((decl) => {
        // Scoped variable declaration from the map: rewrite the definition itself
        // (explicit opt-in, so the px exclusions do not apply here)
        if (varSet.size > 0 && varSet.has(decl.prop) && (isRootOrHtml || isPrefixClass)) {
          const converted = convertScaleInValue(decl.value, prefix, new Set())
          if (converted !== null) decl.value = converted
          return
        }
        if (!isPrefixClass) return
        const converted = convertScaleInValue(decl.value, prefix, excludePxSet)
        if (converted !== null) decl.value = converted
      })
    }
  })
}

/**
 * Build-time PostCSS plugin. The explicit mode decides the rewritten value:
 *
 * - `vw` (default): `px` → `vw` against `basis`; converts scoped rules and prefix variables in `:root` / `html`.
 * - `scale`: `px` → `calc(N * var(--name-px, 1px))`; converts scoped rules and variables listed in `cssVarPxMap`.
 */
export const pxAdaptPlugin = (options: PxAdaptPluginOptions): PxAdaptPostcssPlugin => {
  if (!options || typeof options !== 'object') {
    throw new Error(`${ERROR_PREFIX}: options are required`)
  }
  assertMode(options.mode === undefined ? 'vw' : options.mode)
  if (options.mode === 'scale') {
    return createScalePlugin(options)
  }
  return createVwPlugin(options as PxAdaptVwPluginOptions)
}
