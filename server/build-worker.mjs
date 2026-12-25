// Bundles worker/index.mjs + shared scene/language modules into a standalone ES module
// ready for Cloudflare Workers upload (zero external runtime dependencies, zero secrets bundled).
import fs from 'node:fs'
import path from 'node:path'
import { build } from 'vite'

await build({
  configFile: false,
  logLevel: 'warn',
  build: {
    lib: {
      entry: path.resolve('worker/index.mjs'),
      formats: ['es'],
      fileName: () => 'worker.mjs'
    },
    outDir: path.resolve('dist-worker'),
    emptyOutDir: true,
    minify: false,
    target: 'es2022',
    rollupOptions: {
      external: [/^node:/]
    }
  }
})

const outFile = path.resolve('dist-worker/worker.mjs')
const sizeKb = (fs.statSync(outFile).size / 1024).toFixed(1)
console.log(`Bundled Cloudflare Worker -> dist-worker/worker.mjs (${sizeKb} kB)`)
