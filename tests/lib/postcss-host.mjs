/**
 * Minimal PostCSS-like structural host.
 * `root.walkRules` visits rules recursively (including rules inside at-rules), matching PostCSS.
 * A plugin may provide either `Once`, `Rule`, or both; the host calls the hooks the plugin exposes.
 */

const normalizeDecl = (item) => {
  if (Array.isArray(item)) return { prop: item[0], value: item[1] }
  return { prop: item.prop, value: item.value }
}

export const decl = (prop, value) => ({ prop, value })

export const rule = (selector, ...items) => {
  const decls = items.map(normalizeDecl)
  return {
    kind: 'rule',
    selector,
    decls,
    walkDecls(callback) {
      for (const item of this.decls) callback(item)
    }
  }
}

export const atRule = (name, params, ...children) => ({
  kind: 'atRule',
  name,
  params,
  children
})

export const makeRoot = (...nodes) => {
  const root = {
    kind: 'root',
    nodes,
    walkRules(callback) {
      const visit = (list) => {
        for (const node of list) {
          if (!node) continue
          if (node.kind === 'rule') {
            callback(node)
          } else if (node.kind === 'atRule') {
            visit(node.children)
          }
        }
      }
      visit(nodes)
    }
  }
  return root
}

/** Run a PostCSS plugin against the fake root using the hooks it exposes. */
export const runPlugin = (plugin, root) => {
  if (typeof plugin.Once === 'function') plugin.Once(root)
  if (typeof plugin.Rule === 'function') {
    const rules = []
    root.walkRules((item) => rules.push(item))
    for (const item of rules) plugin.Rule(item)
  }
  return root
}

export const findRule = (root, selector) => {
  let found
  root.walkRules((item) => {
    if (!found && item.selector === selector) found = item
  })
  return found
}

export const getValue = (root, selector, prop) => {
  const found = findRule(root, selector)
  if (!found) return undefined
  const item = found.decls.find((entry) => entry.prop === prop)
  return item ? item.value : undefined
}

export const getValues = (root, selector) => {
  const found = findRule(root, selector)
  if (!found) return undefined
  return Object.fromEntries(found.decls.map((entry) => [entry.prop, entry.value]))
}
