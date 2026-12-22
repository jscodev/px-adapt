<h1 align="center">PxAdapt</h1>

<p align="center"><strong>轻量级 CSS px 适配插件，提供显式 vw 与 scale 两种模式</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/px-adapt"><img src="https://img.shields.io/npm/v/px-adapt?color=4f46e5&label=npm" alt="npm 版本" /></a>
  <img src="https://img.shields.io/npm/l/px-adapt?color=4f46e5" alt="MIT 许可" />
</p>

<p align="center"><a href="./README.md">English</a> · <strong>简体中文</strong></p>

---

PxAdapt 把按设计宽度写出的 CSS px 尺寸适配到不同视口宽度。它提供两种显式模式——`vw` 与 `scale`——可作为浏览器运行时与构建期 PostCSS 插件使用，零运行时依赖，并随包提供 TypeScript 类型声明。

## 目录

- [为什么选择 PxAdapt](#为什么选择-pxadapt)
- [功能亮点](#功能亮点)
- [环境要求](#环境要求)
- [快速开始](#快速开始)
- [用法](#用法)
- [API 参考](#api-参考)
- [错误](#错误)
- [注意事项与边界](#注意事项与边界)
- [文档](#文档)
- [许可](#许可)

## 为什么选择 PxAdapt

按设计稿用 px 写样式，再按项目选择适配路线。`vw` 模式把 px 值转换为随视口变化的数值，`scale` 模式则通过共享 CSS 变量与运行时发布的宽度比例让 px 值保持可读。模式始终由你显式选择——不存在模式之间的自动选择或兜底，未传 `mode` 时使用 `vw`。

## 功能亮点

- 两种显式模式——`vw` 与 `scale`——共用同一套范围约定。
- `vw` 模式：按设计宽度基准把 px 值转换为 vw 值；提供浏览器运行时与构建期 PostCSS 插件两种形态。
- `scale` 模式：把 px 值改写为基于 CSS 变量的缩放表达式；构建期 PostCSS 插件负责改写样式，浏览器运行时发布当前宽度比例。
- 按前缀类名与前缀变量家族划定范围，支持显式排除项与选择加入的变量缩放。
- 浏览器运行时句柄支持 `refresh()`；scale 运行时还支持 `destroy()` 以停止跟踪。
- 零运行时依赖；npm 包随附 TypeScript 类型声明。
- 仓库：[github.com/jscodev/px-adapt](https://github.com/jscodev/px-adapt) · 问题反馈：[github.com/jscodev/px-adapt/issues](https://github.com/jscodev/px-adapt/issues)

## 环境要求

- 浏览器运行时：需要浏览器环境；在非浏览器环境调用 `initPxAdapt` 会抛错。
- PostCSS 插件：可用于任何接受 PostCSS 插件的构建链（Vite、webpack postcss-loader、Rollup 等）。
- 零运行时依赖；随包提供 TypeScript 类型声明。

## 快速开始

### 1. 安装

```bash
npm install px-adapt
```

### 2. 启动浏览器运行时

```js
import { initPxAdapt } from 'px-adapt'

// mode 默认为 'vw'
const handle = initPxAdapt({ basis: 1920, name: 'c3' })
// 之后注入新样式时：
handle.refresh()
```

### 3. 可选：通过 CDN 加载

用于浏览器快速试用时，可从 CDN 加载浏览器构建（仅浏览器运行时），全局入口为 `PxAdapt`。

```html
<script src="https://your-cdn.example/px-adapt.umd.js"></script>
<script>
  PxAdapt.initPxAdapt({ mode: 'vw', basis: 1920, name: 'c3' })
</script>
```

## 用法

### 浏览器运行时 —— vw 模式

```js
import { initPxAdapt } from 'px-adapt'

// mode 默认为 'vw'
const handle = initPxAdapt({ basis: 1920, name: 'c3' })
// 之后注入新样式时：
handle.refresh()
```

### 构建期 PostCSS 插件 —— vw 模式

可用于任何接受 PostCSS 插件的构建链（Vite、webpack postcss-loader、Rollup 等）：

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

### 浏览器运行时 —— scale 模式

```js
import { initPxAdapt } from 'px-adapt'

const handle = initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
// 停止跟踪并移除运行时添加的内容：
handle.destroy()
```

scale 运行时需要搭配已由 scale PostCSS 插件（或手工）改写好的样式才会生效：它把宽度比例作为 `--s1-scale` 发布到 `<html>`，并让根元素以及带前缀类名的元素及其后代上的 `--s1-px` 解析为 `1px × 比例`。没有启动运行时，`--s1-px` 回退为 `1px`。

### 构建期 PostCSS 插件 —— scale 模式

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

然后在页面入口启动对应的运行时：

```js
import { initPxAdapt } from 'px-adapt'

initPxAdapt({ mode: 'scale', basis: 375, name: 's1' })
```

### 如何选择模式

| | `vw` 模式 | `scale` 模式 |
| --- | --- | --- |
| 改写结果 | 按 `basis` 计算出的 `vw` | `calc(N * var(--name-px, 1px))` |
| 缩放来源 | CSS 值直接随视口宽度变化 | 运行时发布的宽度比例 |
| 构建期插件 | 支持 | 支持 |
| 浏览器运行时 | 就地转换已加载的样式表 | 发布比例并向下传递缩放变量 |
| 是否需要 `basis` | 运行时与插件都需要 | 仅运行时需要（插件不使用 `basis`） |
| `excludePxValues` 默认值 | `[]` | `['1px']` |

想要单一 CSS 路线（运行时或构建插件皆可）、且不需要运行时计算宽度比例时选 `vw`；想让 px 值通过共享的缩放变量保持可读、由运行时发布宽度比例、并能随时停止或重启缩放时选 `scale`。

两种模式不会根据场景自动切换。建议显式传入 `mode: 'vw'` 或 `mode: 'scale'`；省略 `mode` 等同于 `'vw'`。

### 范围：哪些规则会被转换

两种模式对样式声明的范围规则一致：当一条规则的选择器之一带有前缀类名时，该规则处于范围内——`.c3`、`.c3-任意`、`.c3_任意`：

```css
.c3-box { width: 200px }        /* 范围内 */
.c3_container { padding: 15px } /* 范围内 */
.other-box { width: 200px }     /* 范围外：保持原样 */
```

前缀来自 `name` 选项。列在 `excludeClasses` 里的类名即使以该前缀开头，也永不算作前缀类。

对于 `:root` / `html` 规则：

- **vw 模式**只转换前缀家族的变量（`--c3-*`、`--c3_*`），你的其他设计令牌不受影响。
- **scale 模式**只转换属性名列在 `cssVarPxMap` 里的声明（显式选择加入）；这些规则里的其他声明保持原样，未列入 `cssVarPxMap` 的规则仍需带前缀类名才转换。

### vw 模式细节

```css
/* 转换前 */
:root {
  --c3-font-size: 16px;
  --c3_padding: 20px;
  --brand-color: #333;   /* 非前缀家族变量：不受影响 */
}
.c3-box {
  border: 1px solid #ccc;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  margin: -10px 20px !important;
}
/* 转换后（basis 750） */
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

- 复合值逐值转换，`!important` 保留。
- 结果固定 4 位小数，不可配置。
- 列在 `excludePxValues` 里的值保持原尺寸——适合发丝边框。条目是 px 字符串（如 `'1px'`）；按绝对数值匹配，因此 `-1px` 也被 `'1px'` 覆盖。
- 列在 `excludeVariables` 里的变量在 `:root` / `html` 规则中保持原值。

浏览器运行时行为：

- 页面就绪后执行一次（文档仍在加载时等待 `DOMContentLoaded`）；新增或修改样式表后调用 `handle.refresh()`。
- 读取同源样式表、通过 `adoptedStyleSheets` 挂载的样式表，以及通过 `<html>` 的 style 属性设置的前缀家族变量。
- 转换 `@keyframes` 块；其余 at 规则容器（`@media`、`@supports`、`@layer` 等）不处理。
- 跨域样式表无法被脚本读取，会被跳过；请同源提供，或改用构建期插件。

构建期插件行为：

- 只要选择器命中范围规则，`@media` / `@supports` / `@layer` 块内的规则同样会被转换。

### scale 模式细节

scale 插件把范围内规则中每个未被排除的 px 值改写为 `calc(N * var(--name-px, 1px))`：

```css
/* 转换前 */
.s1-box {
  width: 200px;
  border: 1px solid #ccc;
  margin: -10px 20px !important;
}
/* 转换后 */
.s1-box {
  width: calc(200 * var(--s1-px, 1px));
  border: 1px solid #ccc;   /* 1px 默认被排除 */
  margin: calc(-10 * var(--s1-px, 1px)) calc(20 * var(--s1-px, 1px)) !important;
}
```

- 已经引用 `var(--name-px...)` 的声明不会被再次改写，所以重复运行插件不会改写两遍。
- 数值通过级联生效；比例发布时保留 3 位小数。
- `excludePxValues` 默认为 `['1px']`，与 vw 模式一样按绝对数值匹配。
- `cssVarPxMap` 是显式选择加入的变量列表，列出需要随屏幕宽度缩放的 px 变量声明。变量需声明在 `:root` / `html` 规则或带前缀类名的规则中；它的定义会被改写为缩放表达式（这些显式列出的变量不受 px 排除项限制），于是所有 `var()` 使用处一起缩放：

```css
/* 转换前 */
:root {
  --s1-gap: 12px;
  --s1-radius: 8px;
}
/* 转换后（cssVarPxMap: ['--s1-gap']） */
:root {
  --s1-gap: calc(12 * var(--s1-px, 1px));
  --s1-radius: 8px;
}
```

浏览器运行时行为：

- 把 `--name-scale` 发布到 `<html>`，值为 `视口宽度 / basis`，保留 3 位小数；窗口缩放时更新（每帧最多一次）。
- 让根元素（`:root`）以及带前缀类名（class 属性中的 `.name`、`.name-*`、`.name_*`）的元素及其后代上的 `--name-px` 解析为 `calc(1px * var(--name-scale, 1))`；因此声明在 `:root` / `html` 上的 `cssVarPxMap` 变量在所有 `var()` 使用处一起缩放。
- 相同 `name` 的重复调用共享一份更新循环与一条样式规则；每次调用返回带 `refresh()` 与 `destroy()` 的句柄。当该 `name` 的所有句柄都调用了 `destroy()` 后，resize 监听、共享样式规则以及 `<html>` 上的 `--name-scale` 一并移除。
- 不改写样式表中的任何 px 值；请搭配 scale PostCSS 插件（或已手工改写的 CSS）。

### 从 px-to-vw-x 迁移

vw 模式是 `px-to-vw-x` 的继任：

| px-to-vw-x | px-adapt |
| --- | --- |
| `pxToVwX(basis, name, options)` | `initPxAdapt({ mode: 'vw', basis, name, ...options })` |
| `pxToVwXPlugin({ basis, name, ...options })` | `pxAdaptPlugin({ mode: 'vw', basis, name, ...options })` |
| 返回的 `{ refresh }` | 返回的句柄，含 `mode: 'vw'` 与 `refresh()` |

新调用可省略 `mode: 'vw'`；范围、排除项、精度与转换规则保持不变。

### 从 px-to-scale 迁移

scale 模式是 `px-to-scale` 的继任：

| px-to-scale | px-adapt |
| --- | --- |
| `pxToScalePlugin(name, options)` | `pxAdaptPlugin({ mode: 'scale', name, ...options })` |
| `initBasis(basis, name)` | `initPxAdapt({ mode: 'scale', basis, name })` |
| 返回的 `{ destroy }` | 返回的句柄，含 `mode: 'scale'`、`refresh()` 与 `destroy()` |
| `computeBasis(basis, name)` | 在已有的 scale 句柄上调用 `handle.refresh()` |

因为默认模式是 `vw`，必须显式传 `mode: 'scale'`。插件不再接收 `basis`；运行时仍然需要 `basis`。范围、`cssVarPxMap`、`['1px']` 默认排除项、3 位小数比例与 `destroy()` 行为保持不变。

## API 参考

> PxAdapt —— 轻量级 CSS px 适配插件，提供显式 vw 与 scale 两种模式。浏览器运行时 + 构建期 PostCSS 插件共享同一套范围约定；零依赖。npm 包随附 TypeScript 类型声明。

| API | 说明 |
| --- | --- |
| [initPxAdapt](#initpxadapt) | 浏览器运行时，支持 vw 或 scale 模式 |
| [pxAdaptPlugin](#pxadaptplugin) | 构建期 PostCSS 插件，支持 vw 或 scale 模式 |

### initPxAdapt

```js
const handle = initPxAdapt(options)
```

为指定模式与前缀名启动浏览器运行时。在非浏览器环境调用会抛错。

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| options.mode | `'vw' \| 'scale'` | `'vw'` | 显式适配模式 |
| options.basis | number | — | 设计稿宽度（px），如 375、750、1920（两种模式都必填） |
| options.name | string | — | 类名与变量的前缀名 |
| options.excludeVariables | string[] | `[]` | 仅 vw 模式：保持原值的变量名 |
| options.excludeClasses | string[] | `[]` | 仅 vw 模式：永不算作前缀类的类名 |
| options.excludePxValues | string[] | `[]` | 仅 vw 模式：保持原尺寸的 px 值 |

返回对象的 `mode` 为 `'vw'` 或 `'scale'`：

| 句柄成员 | vw 模式 | scale 模式 | 说明 |
| --- | --- | --- | --- |
| `mode` | `'vw'` | `'scale'` | 当前模式 |
| `refresh()` | 有 | 有 | vw：重新执行转换；scale：立即重算并发布宽度比例 |
| `destroy()` | — | 有 | 该名字的全部句柄都调用后，移除运行时添加的内容 |

### pxAdaptPlugin

```js
pxAdaptPlugin(options)
```

构建期 PostCSS 插件。`name`、`basis`（vw 模式）或 `mode` 非法，以及缺少 `options` 时，在配置阶段即抛错。

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| options.mode | `'vw' \| 'scale'` | `'vw'` | 显式适配模式 |
| options.basis | number | — | 仅 vw 模式（且必填）：设计稿宽度（px） |
| options.name | string | — | 类名与变量的前缀名 |
| options.excludeClasses | string[] | `[]` | 永不算作前缀类的类名 |
| options.excludeVariables | string[] | `[]` | 仅 vw 模式：保持原值的变量名 |
| options.excludePxValues | string[] | vw：`[]`；scale：`['1px']` | 保持原尺寸的 px 值 |
| options.cssVarPxMap | string[] | `[]` | 仅 scale 模式：定义值被改写为缩放表达式的变量名 |

## 错误

错误用法会抛出指明问题的错误——不会静默失败：

| 情形 | 行为 |
| --- | --- |
| 缺少 `options` | 抛错 |
| `mode` 不是 `'vw'` 或 `'scale'` | 抛错 |
| `basis` 缺失 / 不是正数 | 抛错（运行时两种模式都校验；插件仅在 vw 模式校验） |
| `name` 缺失或为空 | 抛错 |
| `initPxAdapt` 在非浏览器环境调用 | 抛错 |

## 注意事项与边界

- **模式显式指定**：模式之间没有自动选择或兜底。需要另一种模式时，请在调用 `initPxAdapt` / `pxAdaptPlugin` 时显式传入该 `mode`。
- **一个运行时对应一个前缀**：需要适配多个互不相干的前缀时，按各自的 `name`（与模式）及对应 `basis` 分别调用一次 `initPxAdapt`。
- **调用时机（vw 运行时）**：确保样式就位后再调用——放在页面入口文件最自然。
- **scale 运行时是叠加式的**：它发布比例与缩放变量，但不改写 px 值；px 改写交给 scale PostCSS 插件。
- **按选择器文本划范围**：前缀匹配看的是规则的选择器，与 DOM 嵌套关系无关。
- **跨域样式表（vw 运行时）**：浏览器禁止脚本读取，会被跳过；请同源提供，或改用构建期插件。

## 文档

本 README 即完整手册——安装、两种模式、API 参考、选项、迁移、错误与边界都在本文档内；英文原版位于 [README.md](./README.md)，并随 npm 包发布。

- [变更日志](./CHANGELOG.zh-CN.md) — 各版本的发布说明。

代码仓库、问题反馈与更新：<https://github.com/jscodev/px-adapt>

## 许可

MIT
