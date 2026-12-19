export type PxAdaptMode = 'vw' | 'scale';
export interface PxAdaptCommonOptions {
    /** class names that never count as the prefix class, even if they carry the prefix */
    excludeClasses?: string[];
}
export interface PxAdaptVwOptions extends PxAdaptCommonOptions {
    /** CSS variable names that keep their original value */
    excludeVariables?: string[];
    /** px values that keep their original size, e.g. ['1px'] for hairline borders */
    excludePxValues?: string[];
}
export interface PxAdaptScaleOptions extends PxAdaptCommonOptions {
    /**
     * CSS variables whose px definitions should scale with the screen width.
     * The variable itself must be declared in a `:root` / `html` rule or in a rule
     * whose selector carries the prefix class; its value is rewritten from
     * `NNNpx` to a scale expression, so every `var()` usage scales with it.
     */
    cssVarPxMap?: string[];
    /** px values that keep their original size (hairline borders etc.). Default: ['1px'] */
    excludePxValues?: string[];
}
export interface PxAdaptVwPluginOptions extends PxAdaptVwOptions {
    mode?: 'vw';
    /** design width in px, e.g. 750 or 1920 */
    basis: number;
    /** prefix name used by the prefix class and prefix variable family */
    name: string;
}
export interface PxAdaptScalePluginOptions extends PxAdaptScaleOptions {
    mode: 'scale';
    /** prefix name used by the prefix class */
    name: string;
}
export type PxAdaptPluginOptions = PxAdaptVwPluginOptions | PxAdaptScalePluginOptions;
export type PxAdaptRuntimeOptions = ({
    mode?: 'vw';
    basis: number;
    name: string;
} & PxAdaptVwOptions) | {
    mode: 'scale';
    basis: number;
    name: string;
};
export interface PxVwRuntimeHandle {
    readonly mode: 'vw';
    /** Re-run the conversion, e.g. after stylesheets were added or changed on the fly */
    refresh(): void;
}
export interface PxScaleRuntimeHandle {
    readonly mode: 'scale';
    /** Recompute the current width ratio immediately */
    refresh(): void;
    /** Remove the resize listener and the injected style rule once every caller has called destroy() */
    destroy(): void;
}
export type PxAdaptHandle = PxVwRuntimeHandle | PxScaleRuntimeHandle;
/** Minimal structural types for PostCSS nodes (the plugin receives them from the host build chain) */
export interface PxAdaptDeclLike {
    prop: string;
    value: string;
}
export interface PxAdaptRuleLike {
    selector: string;
    walkDecls(callback: (decl: PxAdaptDeclLike) => void): void;
}
export interface PxAdaptRootLike {
    walkRules(callback: (rule: PxAdaptRuleLike) => void): void;
}
export interface PxAdaptPostcssPlugin {
    postcssPlugin: string;
    Once?: (root: PxAdaptRootLike) => void;
    Rule?: (rule: PxAdaptRuleLike) => void;
}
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
export declare function initPxAdapt(options: Extract<PxAdaptRuntimeOptions, {
    mode: 'scale';
}>): PxScaleRuntimeHandle;
export declare function initPxAdapt(options: Extract<PxAdaptRuntimeOptions, {
    mode?: 'vw';
}>): PxVwRuntimeHandle;
export declare function initPxAdapt(options: PxAdaptRuntimeOptions): PxAdaptHandle;
/**
 * Build-time PostCSS plugin. The explicit mode decides the rewritten value:
 *
 * - `vw` (default): `px` → `vw` against `basis`; converts scoped rules and prefix variables in `:root` / `html`.
 * - `scale`: `px` → `calc(N * var(--name-px, 1px))`; converts scoped rules and variables listed in `cssVarPxMap`.
 */
export declare const pxAdaptPlugin: (options: PxAdaptPluginOptions) => PxAdaptPostcssPlugin;
