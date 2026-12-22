<h1 align="center">PxAdapt</h1>

<p align="center"><strong>Lightweight CSS px adaptation with explicit vw and scale modes</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/px-adapt"><img src="https://img.shields.io/npm/v/px-adapt?color=4f46e5&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/npm/l/px-adapt?color=4f46e5" alt="MIT license" />
</p>

<p align="center"><strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a></p>

---

PxAdapt adapts CSS px sizes written against a design width to different viewport widths. It offers two explicit modes — `vw` and `scale` — available as a browser runtime and a build-time PostCSS plugin, with zero runtime dependencies and bundled TypeScript declarations.

## Contents

- [Why PxAdapt](#why-pxadapt)
- [Highlights](#highlights)
- [Requirements](#requirements)
- [Quick Start](#quick-start)
- [Usage](#usage)
- [API Reference](#api-reference)
- [Errors](#errors)
- [Notes and Boundaries](#notes-and-boundaries)
- [Documentation](#documentation)
- [License](#license)

## Why PxAdapt

Write sizes in px against your design width, then pick the adaptation route that fits your project. `vw` mode converts px values to viewport-relative values, while `scale` mode keeps px values readable through a shared CSS variable and a runtime-published width ratio. The mode is always chosen by you — there is no automatic selection or fallback between modes, and when `mode` is omitted, `vw` is used.

## Highlights

- Two explicit modes — `vw` and `scale` — sharing the same scope contract.
- `vw` mode: converts px values to vw values against a design-width basis; available as a browser runtime or a build-time PostCSS plugin.
- `scale` mode: rewrites px values into scale expressions backed by a CSS variable; the PostCSS plugin rewrites styles, and the browser runtime publishes the current width ratio.
- Scope by prefix class and prefix variable family, with explicit exclusion lists and opt-in variable scaling.
- Browser runtime handles support `refresh()`; the scale runtime also supports `destroy()` to stop tracking.
- Zero runtime dependencies; TypeScript type declarations ship with the package.
- Repository: [github.com/jscodev/px-adapt](https://github.com/jscodev/px-adapt) · Issues: [github.com/jscodev/px-adapt/issues](https://github.com/jscodev/px-adapt/issues)

## Requirements

- Browser runtime: a browser environment; `initPxAdapt` throws in a non-browser environment.
- PostCSS plugin: any build chain that accepts PostCSS plugins (Vite, webpack postcss-loader, Rollup, etc.).
- Zero runtime dependencies; TypeScript type declarations are included.

## Quick Start

### 1. Install

```bash
npm install px-adapt
```

### 2. Start the browser runtime

```js
import { initPxAdapt } from 'px-adapt'

// mode defaults to 'vw'
const handle = initPxAdapt({ basis: 1920, name: 'c3' })
// Later, after injecting new styles:
handle.refresh()
```

### 3. Optional: load from a CDN

For a quick browser trial, load the browser bundle from a CDN (browser runtime only). The global entry is `PxAdapt`.

```html
<script src="https://your-cdn.example/px-adapt.umd.js"></script>
<script>
  PxAdapt.initPxAdapt({ mode: 'vw', basis: 1920, name: 'c3' })
</script>
```

## Usage

### Browser Runtime: vw Mode

```js
import { initPxAdapt } from 'px-adapt'

// mode defaults to 'vw'
const handle = initPxAdapt({ basis: 1920, name: 'c3' })
// Later, after injecting new styles:
handle.refresh()
```

### PostCSS Plugin: vw Mode

Works in any build chain that accepts PostCSS plugins (Vite, webpack postcss-loader, Rollup, etc.):

```js
// vite.config.js
import { pxAdaptPlugin } from 'px-adapt'

export default defineConfig({
  css: {
    postcss: {
      plugins: [pxAdaptPlugin({ mode: 'vw', basis: 750, name: 'c3' })]
    }
  }
})
```

### Browser Runtime: scale Mode

```js
import { initPxAdapt } from 'px-adapt'

const handle = initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
// Stop tracking and remove what the runtime added:
handle.destroy()
```

The scale runtime needs styles already rewritten by the scale PostCSS plugin (or by hand) to take effect: it publishes the width ratio as `--s1-scale` on `<html>` and makes `--s1-px` resolve to `1px × ratio` on the root element, on elements carrying the prefix class, and on their descendants. Without the runtime, `--s1-px` falls back to `1px`.

### PostCSS Plugin: scale Mode

```js
import { pxAdaptPlugin } from 'px-adapt'

export default defineConfig({
  css: {
    postcss: {
      plugins: [pxAdaptPlugin({ mode: 'scale', name: 's1' })]
    }
  }
})
```

Then start the matching runtime in your page entry:

```js
import { initPxAdapt } from 'px-adapt'

initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
```

### Choosing a Mode

| | `vw` mode | `scale` mode |
| --- | --- | --- |
| Rewritten value | `vw`, computed against `basis` | `calc(N * var(--name-px, 1px))` |
| What scales | Viewport-relative directly from the CSS value | Driven by the ratio published by the runtime |
| Build-time plugin | Supported | Supported |
| Browser runtime | Converts loaded stylesheets in place | Publishes the ratio and cascades the scale variable |
| Needs a basis | Runtime and plugin | Runtime only (the plugin does not use `basis`) |
| Default `excludePxValues` | `[]` | `['1px']` |

Pick `vw` when you want a single CSS-only path (runtime or build plugin) with no runtime width calculation. Pick `scale` when you want px values to stay readable in devtools through a shared scale variable and a runtime-published width ratio, and when you may want to stop or restart scaling at runtime.

The two modes do not run automatically based on context. Passing `mode: 'vw'` or `mode: 'scale'` explicitly is recommended; omitting `mode` is equivalent to `'vw'`.

### Scope: Which Rules Are Converted

Both modes use the same scope rule for stylesheet declarations. A rule is in scope when one of its selectors carries the prefix class — `.c3`, `.c3-anything`, `.c3_anything`:

```css
.c3-box { width: 200px }        /* in scope */
.c3_container { padding: 15px } /* in scope */
.other-box { width: 200px }     /* not in scope: untouched */
```

The prefix is the `name` option. A class listed in `excludeClasses` never counts as the prefix class, even when its name starts with the prefix.

For `:root` / `html` rules:

- **vw mode** converts only variables of the prefix family (`--c3-*`, `--c3_*`), so other design tokens stay untouched.
- **scale mode** converts a `:root` / `html` declaration only when its property is listed in `cssVarPxMap` (explicit opt-in); other declarations in those rules stay untouched, and non-`cssVarPxMap` rules need the prefix class.

### vw Mode Details

```css
/* before */
:root {
  --c3-font-size: 16px;
  --c3_padding: 20px;
  --brand-color: #333;   /* not a prefix-family variable: untouched */
}
.c3-box {
  border: 1px solid #ccc;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  margin: -10px 20px !important;
}
/* after (basis 750) */
:root {
  --c3-font-size: 2.1333vw;
  --c3_padding: 2.6667vw;
  --brand-color: #333;
}
.c3-box {
  border: 0.1333vw solid #ccc;
  box-shadow: 0 0.2667vw 0.5333vw rgba(0, 0, 0, 0.1);
  margin: -1.3333vw 2.6667vw !important;
}
```

- Compound values are converted value by value; `!important` is preserved.
- Results use 4 decimals and are not configurable.
- Values listed in `excludePxValues` keep their original size — handy for hairline borders. Entries are px strings (e.g. `'1px'`); a value keeps its size when its absolute number matches, so `-1px` is covered by `'1px'`.
- Variables listed in `excludeVariables` keep their original value in `:root` / `html` rules.

Browser runtime behavior:

- Runs once when the page is ready (`DOMContentLoaded` if the document is still loading); call `handle.refresh()` after adding or changing stylesheets.
- Reads same-origin stylesheets, stylesheets attached via `adoptedStyleSheets`, and prefix-family variables set on `<html>` through its style attribute.
- Converts `@keyframes` blocks; other at-rule containers (`@media`, `@supports`, `@layer`, etc.) are left untouched.
- Cross-origin stylesheets cannot be read from script and are skipped; serve them same-origin or use the build-time plugin.

PostCSS plugin behavior:

- Rules inside `@media` / `@supports` / `@layer` containers are converted as well, as long as the scope rule matches.

### scale Mode Details

The scale plugin rewrites every non-excluded px value in a scoped rule into `calc(N * var(--name-px, 1px))`:

```css
/* before */
.s1-box {
  width: 200px;
  border: 1px solid #ccc;
  margin: -10px 20px !important;
}
/* after */
.s1-box {
  width: calc(200 * var(--s1-px, 1px));
  border: 1px solid #ccc;   /* 1px excluded by default */
  margin: calc(-10 * var(--s1-px, 1px)) calc(20 * var(--s1-px, 1px)) !important;
}
```

- Declarations that already reference `var(--name-px...)` are left untouched, so running the plugin more than once does not rewrite them twice.
- Results are rendered through the cascade; the ratio is published with 3 decimals.
- `excludePxValues` defaults to `['1px']`. Matching is by absolute number, as in vw mode.
- `cssVarPxMap` is an explicit opt-in list of variables whose px definitions should scale. List a variable declared in a `:root` / `html` rule or in a prefix-class rule; its definition is rewritten to a scale expression (the px exclusions do not apply to these explicitly listed variables), so every `var()` usage scales with it:

```css
/* before */
:root {
  --s1-gap: 12px;
  --s1-radius: 8px;
}
/* after with cssVarPxMap: ['--s1-gap'] */
:root {
  --s1-gap: calc(12 * var(--s1-px, 1px));
  --s1-radius: 8px;
}
```

Browser runtime behavior:

- Publishes `--name-scale` on `<html>` as `viewport width / basis`, rounded to 3 decimals, and updates it on window resize (at most one update per animation frame).
- Makes `--name-px` resolve to `calc(1px * var(--name-scale, 1))` on the root element (`:root`), on elements carrying the prefix class (`.name`, `.name-*`, `.name_*` in class attributes), and on their descendants; root-level `cssVarPxMap` variables therefore scale at every `var()` usage.
- Repeated calls with the same `name` share one update loop and one style rule; each call returns a handle with `refresh()` and `destroy()`. When every handle for that name has called `destroy()`, the resize listener, the shared style rule, and `--name-scale` on `<html>` are removed.
- Does not rewrite any px values in stylesheets; pair it with the scale PostCSS plugin (or pre-rewritten CSS).

### Migrating from px-to-vw-x

The vw mode is the successor of `px-to-vw-x`:

| px-to-vw-x | px-adapt |
| --- | --- |
| `pxToVwX(basis, name, options)` | `initPxAdapt({ mode: 'vw', basis, name, ...options })` |
| `pxToVwXPlugin({ basis, name, ...options })` | `pxAdaptPlugin({ mode: 'vw', basis, name, ...options })` |
| returned `{ refresh }` | returned handle with `mode: 'vw'` and `refresh()` |

`mode: 'vw'` may be omitted on the new calls; scope, exclusions, precision, and conversion rules are unchanged.

### Migrating from px-to-scale

The scale mode is the successor of `px-to-scale`:

| px-to-scale | px-adapt |
| --- | --- |
| `pxToScalePlugin(name, options)` | `pxAdaptPlugin({ mode: 'scale', name, ...options })` |
| `initBasis(basis, name)` | `initPxAdapt({ mode: 'scale', basis, name })` |
| returned `{ destroy }` | returned handle with `mode: 'scale'`, `refresh()`, and `destroy()` |
| `computeBasis(basis, name)` | `handle.refresh()` on an existing scale handle |

`mode: 'scale'` is required because `vw` is the default. The plugin no longer takes `basis`; the runtime still does. Scope, `cssVarPxMap`, the `['1px']` default exclusion, the 3-decimal ratio, and `destroy()` behavior are unchanged.

## API Reference

> PxAdapt — lightweight CSS px adaptation plugin with explicit vw and scale modes. Browser runtime + build-time PostCSS plugin sharing one scope contract; zero dependencies. TypeScript type declarations ship with the package.

| API | Description |
| --- | --- |
| [initPxAdapt](#initpxadapt) | Browser runtime for vw or scale mode |
| [pxAdaptPlugin](#pxadaptplugin) | Build-time PostCSS plugin for vw or scale mode |

### initPxAdapt

```js
const handle = initPxAdapt(options)
```

Starts the browser runtime for one mode and prefix name. Throws in a non-browser environment.

| Param | Type | Default | Description |
| --- | --- | --- | --- |
| options.mode | `'vw' \| 'scale'` | `'vw'` | Explicit adaptation mode |
| options.basis | number | — | Design width in px, e.g. 375, 750, 1920 (required in both modes) |
| options.name | string | — | Prefix name for classes and variables |
| options.excludeVariables | string[] | `[]` | vw mode only: variable names that keep their original value |
| options.excludeClasses | string[] | `[]` | vw mode only: class names that never count as the prefix class |
| options.excludePxValues | string[] | `[]` | vw mode only: px values that keep their original size |

Returns an object whose `mode` is `'vw'` or `'scale'`:

| Handle member | vw mode | scale mode | Description |
| --- | --- | --- | --- |
| `mode` | `'vw'` | `'scale'` | The active mode |
| `refresh()` | yes | yes | vw: re-run the conversion. scale: recompute and publish the width ratio immediately |
| `destroy()` | — | yes | Remove what the runtime added once every handle for the name has called it |

### pxAdaptPlugin

```js
pxAdaptPlugin(options)
```

Build-time PostCSS plugin. It throws at configuration time when `name`, `basis` (vw mode), or `mode` is invalid, and when `options` is missing.

| Param | Type | Default | Description |
| --- | --- | --- | --- |
| options.mode | `'vw' \| 'scale'` | `'vw'` | Explicit adaptation mode |
| options.basis | number | — | vw mode only (required there): design width in px |
| options.name | string | — | Prefix name for classes and variables |
| options.excludeClasses | string[] | `[]` | Class names that never count as the prefix class |
| options.excludeVariables | string[] | `[]` | vw mode only: variable names that keep their original value |
| options.excludePxValues | string[] | vw: `[]`; scale: `['1px']` | px values that keep their original size |
| options.cssVarPxMap | string[] | `[]` | scale mode only: variables whose px definitions are rewritten to scale expressions |

## Errors

Invalid usage throws with a message naming the problem — nothing fails silently:

| Situation | Behavior |
| --- | --- |
| `options` missing | Throws |
| `mode` is not `'vw'` or `'scale'` | Throws |
| `basis` missing / not a positive number | Throws (runtime in both modes; plugin in vw mode) |
| `name` missing or empty | Throws |
| `initPxAdapt` called in a non-browser environment | Throws |

## Notes and Boundaries

- **Mode is explicit**: there is no auto-selection or fallback between modes. If you need a different mode, call `initPxAdapt` / `pxAdaptPlugin` with that `mode` explicitly.
- **One prefix per runtime**: to adapt several independent prefixes, call `initPxAdapt` once per `name` (and mode) with the matching `basis`.
- **Call timing (vw runtime)**: call it after your styles are in place — the page entry file is the natural spot.
- **Scale runtime is additive**: it publishes the ratio and the scale variable but does not rewrite px values; use the scale PostCSS plugin for that.
- **Scoping is by selector text**: prefix matching looks at the rule's selector, not at DOM ancestry.
- **Cross-origin stylesheets (vw runtime)**: skipped because the browser blocks script access to them; serve them same-origin or use the build-time plugin.

## Documentation

This README is the complete manual — installation, both modes, API reference, options, migration, errors, and boundaries are all covered in this document. A Chinese translation is available at [README.zh-CN.md](./README.zh-CN.md) and ships with the npm package.

- [Changelog](./CHANGELOG.md) — release notes for each version.

Repository, issues, and updates: <https://github.com/jscodev/px-adapt>

## License

MIT
