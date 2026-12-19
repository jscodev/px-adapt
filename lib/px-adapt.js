// src/index.ts
var e = "PxAdapt", t = /\/\*[\s\S]*?\*\/|url\(\s*(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[^)]*)\s*\)|(["'])(?:\\[\s\S]|(?!\1)[^\\])*\1|(-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)px/gi, n = /\s*!important\s*$/i, r = /(?:^|,)\s*:root(?=\s*(?:,|$)|[.:\[])/i, i = /(?:^|,)\s*html(?=\s*(?:,|$)|[.#\[:])/i, a = (e, t) => `${Math.round(parseFloat(e) / t * 100 * 1e4) / 1e4}vw`, o = (e) => {
	if (!Array.isArray(e)) return /* @__PURE__ */ new Set();
	let t = /* @__PURE__ */ new Set();
	for (let n of e) {
		if (typeof n != "string") continue;
		let e = n.trim().match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)(?:px)?$/i);
		if (!e) continue;
		let r = parseFloat(e[1]);
		isNaN(r) || t.add(Math.abs(r));
	}
	return t;
}, s = (e, t, n) => !!e && !n.has(e) && (e.startsWith(`--${t}-`) || e.startsWith(`--${t}_`)), c = (e, t) => {
	let n = e[t];
	for (let r = t + 1; r < e.length; r++) if (e[r] === "\\") r++;
	else if (e[r] === n) return r;
	return e.length;
}, l = (e) => {
	let t = "";
	for (let n = 0; n < e.length; n++) {
		let r = e[n];
		if (r === "\\") t += e.slice(n, n + 2), n++;
		else if (r === "\"" || r === "'") n = c(e, n), t += " ";
		else if (r === "/" && e[n + 1] === "*") {
			let r = e.indexOf("*/", n + 2);
			n = r === -1 ? e.length : r + 1, t += " ";
		} else if (r === "[") {
			for (n++; n < e.length;) if (e[n] === "\\") n += 2;
			else if (e[n] === "\"" || e[n] === "'") n = c(e, n) + 1;
			else {
				if (e[n] === "]") break;
				n++;
			}
			t += " ";
		} else if (r === ":" && /^:not\s*\(/i.test(e.slice(n))) {
			let r = 0, i = n;
			for (; i < e.length;) {
				let t = e[i];
				if (t === "\\") i += 2;
				else if (t === "\"" || t === "'") i = c(e, i) + 1;
				else {
					if (t === "(") r++;
					else if (t === ")" && --r === 0) {
						i++;
						break;
					}
					i++;
				}
			}
			n = i - 1, t += " ";
		} else t += r;
	}
	return t;
}, u = (e, t, n) => {
	if (!e || !e.includes(t)) return !1;
	let r = l(e);
	return r.includes(t) ? r.split(",").some((e) => {
		let r = e.match(/\.(?:\\[\s\S]|[a-zA-Z_-])(?:\\[\s\S]|[a-zA-Z0-9_-])*/g);
		return (r == null ? void 0 : r.some((e) => {
			let r = e.slice(1);
			return n.has(r) ? !1 : r === t || r.startsWith(`${t}-`) || r.startsWith(`${t}_`);
		})) === !0;
	}) : !1;
}, d = (e) => {
	let t = e ? l(e) : "";
	return r.test(t) || i.test(t);
}, f = (e, r, i) => {
	if (!e) return null;
	let o = e.replace(n, ""), s = o !== e, c = !1, l = o.replace(t, (e, t, n) => {
		if (n === void 0) return e;
		let o = parseFloat(n);
		return !isNaN(o) && r.has(Math.abs(o)) ? e : (c = !0, a(n, i));
	});
	return c ? s ? `${l} !important` : l : null;
}, p = (e, n, r) => {
	if (!e || e.includes(`var(--${n}-px`)) return null;
	let i = !1, a = e.replace(t, (e, t, a) => {
		if (a === void 0) return e;
		let o = parseFloat(a);
		return !isNaN(o) && r.has(Math.abs(o)) ? e : (i = !0, `calc(${a} * var(--${n}-px, 1px))`);
	});
	return i ? a : null;
}, m = (t) => {
	if (typeof t != "string" || !t.trim()) throw Error(`${e}: name is required and must be a non-empty string`);
	return t.trim();
}, h = (t) => {
	if (typeof t != "number" || !Number.isFinite(t) || !(t > 0)) throw Error(`${e}: basis must be a positive number (the design width)`);
}, g = (t) => {
	if (t !== "vw" && t !== "scale") throw Error(`${e}: mode must be "vw" or "scale"`);
	return t;
}, _ = () => {
	if (typeof window > "u" || typeof document > "u") throw Error(`${e}: the browser runtime requires a browser environment`);
}, v = (e, t, n) => {
	let { excludeVariables: r = [], excludeClasses: i = [], excludePxValues: a = [] } = n, c = Array.isArray(r) ? new Set(r) : /* @__PURE__ */ new Set(), l = Array.isArray(i) ? new Set(i) : /* @__PURE__ */ new Set(), p = o(a), m = [], h = (t, n) => {
		if (t) for (let r = 0; r < t.length; r++) {
			let i = t[r];
			if (n && !n(i)) continue;
			let a = f(t.getPropertyValue(i), p, e);
			a && m.push([
				t,
				i,
				a,
				t.getPropertyPriority(i)
			]);
		}
	}, g = (e, n = 0) => {
		if (!(!e || n > 10)) for (let r of e) try {
			if (r.type === 7 && r.cssRules) g(r.cssRules, n + 1);
			else if (r.type === 8 && r.style) h(r.style);
			else if (r.type === 1 && r.style) {
				let e = r.selectorText;
				e && d(e) && h(r.style, (e) => s(e, t, c)), u(e || "", t, l) && h(r.style);
			}
		} catch (e) {}
	}, _ = () => {
		m.length = 0;
		let e = document.documentElement;
		if (!e) return;
		for (let e of document.styleSheets) try {
			let t = e.cssRules || e.rules;
			t && g(t);
		} catch (e) {}
		let n = document.adoptedStyleSheets;
		if (n) for (let e of n) {
			let t = e.cssRules || e.rules;
			t && g(t);
		}
		h(e.style, (e) => s(e, t, c));
		for (let [e, t, n, r] of m) e.setProperty(t, n, r);
	};
	return document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", _, { once: !0 }) : _(), {
		mode: "vw",
		refresh: _
	};
}, y = (e) => `${e}-scale-style`, b = (e) => {
	if (document.getElementById(y(e))) return;
	let t = document.createElement("style");
	t.id = y(e);
	let n = [
		":root",
		`[class^="${e}-"]`,
		`[class*=" ${e}-"]`,
		`[class^="${e}_"]`,
		`[class*=" ${e}_"]`,
		`.${e}`
	].join(", ");
	t.textContent = `
    ${n}, ${n.split(", ").map((e) => `${e} *`).join(", ")} {
      --${e}-px: calc(1px * var(--${e}-scale, 1));
    }
  `, document.head.appendChild(t);
}, x = (e, t) => {
	let n = window.innerWidth / e;
	document.documentElement.style.setProperty(`--${t}-scale`, n.toFixed(3));
}, S = /* @__PURE__ */ new Map(), C = (e, t) => {
	let n = S.get(t);
	if (n) return n.refs++, n.handle;
	b(t), x(e, t);
	let r = 0, i = () => {
		let n = S.get(t);
		n && n.handle === o && x(e, t);
	}, a = () => {
		cancelAnimationFrame(r), r = requestAnimationFrame(i);
	};
	window.addEventListener("resize", a);
	let o = {
		mode: "scale",
		refresh: i,
		destroy() {
			var e;
			let n = S.get(t);
			n && (n.refs--, n.refs > 0 || (cancelAnimationFrame(r), window.removeEventListener("resize", a), (e = document.getElementById(y(t))) == null || e.remove(), document.documentElement.style.removeProperty(`--${t}-scale`), S.delete(t)));
		}
	};
	return S.set(t, {
		refs: 1,
		handle: o
	}), o;
};
function w(t) {
	if (!t || typeof t != "object") throw Error(`${e}: options are required`);
	let n = g(t.mode === void 0 ? "vw" : t.mode);
	h(t.basis);
	let r = m(t.name);
	if (_(), n === "scale") return C(t.basis, r);
	let i = t;
	return v(t.basis, r, i);
}
var T = (e) => e, E = (e) => {
	let { basis: t, name: n, excludeVariables: r = [], excludeClasses: i = [], excludePxValues: a = [] } = e;
	h(t);
	let c = m(n), l = Array.isArray(r) ? new Set(r) : /* @__PURE__ */ new Set(), p = Array.isArray(i) ? new Set(i) : /* @__PURE__ */ new Set(), g = o(a);
	return T({
		postcssPlugin: "px-adapt",
		Once(e) {
			e.walkRules((e) => {
				let n = e.selector, r = d(n), i = u(n, c, p);
				(r || i) && e.walkDecls((e) => {
					if (r && !s(e.prop, c, l) && !i) return;
					let n = f(e.value, g, t);
					n && (e.value = n);
				});
			});
		}
	});
}, D = (e) => {
	let t = m(e.name), { cssVarPxMap: n = [], excludePxValues: r = ["1px"], excludeClasses: i = [] } = e, a = Array.isArray(n) ? new Set(n) : /* @__PURE__ */ new Set(), s = o(r), c = Array.isArray(i) ? new Set(i) : /* @__PURE__ */ new Set();
	return T({
		postcssPlugin: "px-adapt",
		Rule(e) {
			let n = e.selector || "", r = u(n, t, c), i = d(n);
			(r || i) && e.walkDecls((e) => {
				if (a.size > 0 && a.has(e.prop) && (i || r)) {
					let n = p(e.value, t, /* @__PURE__ */ new Set());
					n !== null && (e.value = n);
					return;
				}
				if (!r) return;
				let n = p(e.value, t, s);
				n !== null && (e.value = n);
			});
		}
	});
}, O = (t) => {
	if (!t || typeof t != "object") throw Error(`${e}: options are required`);
	return g(t.mode === void 0 ? "vw" : t.mode), t.mode === "scale" ? D(t) : E(t);
};
export { w as initPxAdapt, O as pxAdaptPlugin };
