import { copyFileSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { defineConfig } from 'vite'

// Emit src/index.d.ts as lib/px-adapt.d.ts verbatim (alongside the JS output, shipped with the npm package).
// That declaration is generated from src/index.ts: build:types runs tsc -p tsconfig.json first, and its output is src/index.d.ts
const emitTypes = () => ({
  name: 'px-adapt:emit-types',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'px-adapt.d.ts',
      source: readFileSync(resolve(import.meta.dirname, 'src/index.d.ts'), 'utf8')
    })
  }
})

// Copy the UMD build to .cjs so require() consumers resolve the main entry in this "type": "module" package
const copyRequireEntry = () => ({
  name: 'px-adapt:copy-require-entry',
  writeBundle(_outputOptions, bundle) {
    if (!bundle['px-adapt.umd.js']) return
    const umdPath = resolve(import.meta.dirname, 'lib/px-adapt.umd.js')
    copyFileSync(umdPath, resolve(import.meta.dirname, 'lib/px-adapt.umd.cjs'))
  }
})

// Library build: zero runtime dependencies; minified ES lib/px-adapt.js + UMD lib/px-adapt.umd.js + require entry lib/px-adapt.umd.cjs + types lib/px-adapt.d.ts
export default defineConfig({
  publicDir: false,
  plugins: [emitTypes(), copyRequireEntry()],
  build: {
    target: 'es2018',
    outDir: './lib/',
    sourcemap: false,
    minify: 'oxc',
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      name: 'PxAdapt',
      formats: ['es', 'umd'],
      // File names and extensions are set explicitly: ES -> px-adapt.js, UMD -> px-adapt.umd.js
      fileName: (format) => (format === 'es' ? 'px-adapt.js' : 'px-adapt.umd.js')
    }
  }
})
