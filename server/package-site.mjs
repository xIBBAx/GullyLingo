import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { lessonFiles, publicVoices } from '../scripts/lesson-files.mjs'
import { SCENE_IDS } from '../src/scenes.js'
import { duration } from './benchmark.mjs'

const root = 'dist-site'
const site = new URL(process.env.PAGES_URL || 'https://xibbax.github.io/GullyLingo/')
if (site.protocol !== 'https:' || site.href !== site.origin + site.pathname || !site.href.endsWith('/') || !/^[A-Za-z0-9./_-]+$/.test(site.pathname)) {
  throw Error('Provide a public HTTPS URL with a trailing slash.')
}
const out = path.join(root, 'voices')
fs.mkdirSync(out, { recursive: true })

const published = process.argv.includes('--public') ? await publicVoices() : null
for (const name of lessonFiles) {
  const filename = path.basename(name)
  let wav = published?.get(name)
  if (!wav) {
    const file = path.join('.private/release-audio', filename)
    if (!fs.existsSync(file)) throw Error('Missing ' + filename + '. Run npm run site:public to use the verified public clips.')
    wav = fs.readFileSync(file)
  }
  const stats = duration(wav)
  if (stats.clipMs > 16000 || stats.spanMs < 150) throw Error('Check ' + filename)
  fs.writeFileSync(path.join(out, filename), wav)
}
const count = lessonFiles.length

const index = path.join(root, 'index.html')
let html = fs.readFileSync(index, 'utf8')
  .replace(/content="(?:\.|)\/share\.png"/g, 'content="' + site.href + 'share.png"')
  .replace('</head>', '<link rel="canonical" href="' + site.href + '"><meta property="og:url" content="' + site.href + '"></head>')
  .replace('href="/icon.svg"', 'href="./icon.svg"')
if (!html.includes(site.href + 'share.png')) throw Error('Missing preview')
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const schema = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
const app = schema && JSON.parse(schema[1])['@graph']?.find(entry => entry.softwareVersion)
if (app?.softwareVersion !== version) throw Error('Check the software version in the app metadata.')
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
include('mohan/index.html')
// Street practice renders inside Voice Lab. Start its fixed, hashed resources
// while the main bundle downloads and let Vite apply the style when ready.
const labAssets = [...files].filter(file => /^assets\/(?:VoiceLabPanel|study-audio)-[\w-]+\.(?:js|css)$/.test(file))
const warmLab = `<script>
  if (['agent','fare'].includes(new URLSearchParams(location.search).get('scene'))) {
    for (const href of ${JSON.stringify(labAssets.map(file => './' + file))}) {
      const link = document.createElement('link')
      const style = href.endsWith('.css')
      link.rel = style ? 'preload' : 'modulepreload'
      if (style) link.as = 'style'
      link.crossOrigin = 'anonymous'
      link.href = href
      document.head.append(link)
    }
  }
</script>`
html = html.replace('</head>', warmLab + '</head>')
fs.writeFileSync(index, html)
for (const file of fs.readdirSync(path.join(root, 'assets'))) {
  if (file.endsWith('.woff2')) files.add('assets/' + file)
}
if (![...files].some(f => f.includes('PocketPanel')) || [...files].some(f => /(?:SceneEngine|\.(mp4|webm|wav)$)/.test(f))) {
  throw Error('Check offline asset graph')
}
// The opt-in practice recordings have stable URLs. A changed recording or
// cache policy must get its own shell, even if the front-end bundle is unchanged.
const worker = fs.readFileSync(swPath, 'utf8')
const worksheet = fs.readFileSync(path.join(root, 'mohan/index.html'))
const fingerprint = createHash('sha256').update(worker).update(html).update(worksheet).update([...files].join('|'))
const practiceDir = path.join(root, 'practice')
const exercises = [
  'ask', 'change', 'confirm', 'total', 'source-hi', 'dub-ta',
  'split-ask', 'split-change', 'split-confirm', 'both-ask', 'both-change', 'both-confirm', 'check-bill'
].map(key => 'chai-' + key + '.wav')
const found = fs.readdirSync(practiceDir).filter(name => /^chai-.*\.wav$/i.test(name))
if (found.length !== exercises.length || exercises.some(name => !found.includes(name))) {
  throw Error('Expected eleven conversation clips and two dubbing clips in practice/')
}
const practiceHashes = {}
for (const name of exercises) {
  const bytes = fs.readFileSync(path.join(practiceDir, name))
  if (bytes.length <= 44 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE' ||
      bytes.readUInt32LE(4) + 8 !== bytes.length) throw Error('Check practice/' + name)
  fingerprint.update(name).update(bytes)
  practiceHashes[name] = createHash('sha256').update(bytes).digest('hex')
}
const revision = fingerprint.digest('hex').slice(0, 16)
const swSrc = worker
  .replace('__SHELL_VERSION__', revision)
  .replace('/*__PRACTICE_HASHES__*/', JSON.stringify(practiceHashes).slice(1, -1))
  .replace('/*__PRECACHE_ASSETS__*/', [...files].map(f => JSON.stringify('./' + f)).join(',\n  '))
fs.writeFileSync(swPath, swSrc)
fs.unlinkSync(manifestPath)

fs.mkdirSync(path.join(root, 'licenses'), { recursive: true })
for (const f of ['Newsreader-OFL.txt', 'AtkinsonHyperlegibleNext-OFL.txt', 'PixiJS-MIT.txt', 'React-MIT.txt', 'GSAP-LICENSE.txt']) {
  const src = path.join('licenses', f)
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(root, 'licenses', f))
}
// Ship the upstream notice alongside each Indic script subset.
for (const name of fs.readdirSync(path.join(root, 'assets'))) {
  const family = name.match(/^noto-sans-([a-z]+)-\1-wght-normal-.*\.woff2$/)?.[1]
  if (!family) continue
  const pkg = path.join('node_modules', '@fontsource-variable', 'noto-sans-' + family)
  fs.copyFileSync(path.join(pkg, 'LICENSE'), path.join(root, 'licenses', 'noto-sans-' + family + '-OFL.txt'))
}
console.log('Static release ready with', count, 'verified clips across', SCENE_IDS.length, 'scenes.')
