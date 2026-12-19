import fs from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const sourceUrl = new URL('../../src/index.ts', import.meta.url)

export const sourceText = fs.readFileSync(sourceUrl, 'utf8')
export const sourceJs = stripTypeScriptTypes(sourceText, { mode: 'strip' })
export const mod = await import(`data:text/javascript;base64,${Buffer.from(sourceJs).toString('base64')}`)

// Classic-script form used only to exercise the document-loading branch of the vw runtime.
export const classicBundleJs = `${sourceJs.replace(/^export /gm, '')}
globalThis.__pxAdapt = { initPxAdapt, pxAdaptPlugin };
`
