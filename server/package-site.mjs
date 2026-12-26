import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { languages } from '../src/languages.js'
import { SCENE_IDS } from '../src/scenes.js'
import { duration } from './benchmark.mjs'

const root = 'dist-site'
const site = new URL(process.env.PAGES_URL || 'https://xibbax.github.io/GullyLingo/')
if (site.protocol !== 'https:' || site.href !== site.origin + site.pathname || !site.href.endsWith('/') || !/^[A-Za-z0-9./_-]+$/.test(site.pathname)) {
  throw Error('Provide a public HTTPS URL with a trailing slash.')
}
const out = path.join(root, 'voices')
fs.mkdirSync(out, { recursive: true })

let count = 0
for (const sceneId of SCENE_IDS) {
  for (const code of Object.keys(languages)) {
    for (let step = 0; step < 3; step++) {
      for (const kind of ['line-clear', 'line-street', 'model-clear', 'response-street']) {
        const name = sceneId === 'chai'
          ? [code, step, kind].join('-') + '.wav'
          : [sceneId, code, step, kind].join('-') + '.wav'
        const file = path.join('.private/release-audio', name)
        if (!fs.existsSync(file)) throw Error('Missing ' + name + '. Run npm run voices on the authorized build machine.')
        const wav = fs.readFileSync(file)
        const stats = duration(wav)
        if (stats.clipMs > 16000 || stats.spanMs < 150) throw Error('Check ' + name)
        fs.writeFileSync(path.join(out, name), wav)
        count++
      }
    }
  }
}

const index = path.join(root, 'index.html')
let html = fs.readFileSync(index, 'utf8')
  .replace(/content="(?:\.|)\/share\.png"/g, 'content="' + site.href + 'share.png"')
  .replace('</head>', '<link rel="canonical" href="' + site.href + '"><meta property="og:url" content="' + site.href + '"></head>')
  .replace('href="/icon.svg"', 'href="./icon.svg"')
if (!html.includes(site.href + 'share.png')) throw Error('Missing preview')
fs.writeFileSync(index, html)
fs.writeFileSync(path.join(root, '.nojekyll'), '')

// Walk the built application graph. Optional drawing engines are large and the
// offline stage uses its poster, so they never belong to the critical shell.
const swPath = path.join(root, 'sw.js')
const manifestPath = path.join(root, 'app-manifest.json')
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
const files = new Set()
function include(key) {
  const chunk = manifest[key]
  if (!chunk) throw Error('Missing app chunk ' + key)
  if (files.has(chunk.file)) return
  files.add(chunk.file)
  for (const css of chunk.css || []) files.add(css)
  for (const child of chunk.imports || []) include(child)
  for (const child of chunk.dynamicImports || []) {
    if (!child.startsWith('src/stage/')) include(child)
  }
}
include('index.html')
for (const file of fs.readdirSync(path.join(root, 'assets'))) {
  if (file.endsWith('.woff2')) files.add('assets/' + file)
}
if (![...files].some(f => f.includes('PocketPanel')) || [...files].some(f => /(?:SceneEngine|\.(mp4|webm|wav)$)/.test(f))) {
  throw Error('Check offline asset graph')
}
const revision = createHash('sha256').update(html).update([...files].join('|')).digest('hex').slice(0, 16)
const swSrc = fs.readFileSync(swPath, 'utf8')
  .replace('__SHELL_VERSION__', revision)
  .replace('/*__PRECACHE_ASSETS__*/', [...files].map(f => JSON.stringify('./' + f)).join(',\n  '))
fs.writeFileSync(swPath, swSrc)
fs.unlinkSync(manifestPath)

fs.mkdirSync(path.join(root, 'licenses'), { recursive: true })
for (const f of ['Newsreader-OFL.txt', 'AtkinsonHyperlegibleNext-OFL.txt', 'PixiJS-MIT.txt', 'React-MIT.txt', 'GSAP-LICENSE.txt']) {
  const src = path.join('licenses', f)
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(root, 'licenses', f))
}
console.log('Static release ready with', count, 'verified clips across', SCENE_IDS.length, 'scenes.')
