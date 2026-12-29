import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { lessonFiles, publicVoices } from '../scripts/lesson-files.mjs'
import { SCENE_IDS } from '../src/scenes.js'
import { duration } from './benchmark.mjs'

const root = 'dist-site'
const site = new URL(process.env.PAGES_URL || 'https://gullylingo.ibrahimsultan.com/')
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
  .replace('href="/kettle.svg"', 'href="./kettle.svg"')
if (!html.includes(site.href + 'share.png')) throw Error('Missing preview')
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const schema = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
const app = schema && JSON.parse(schema[1])['@graph']?.find(entry => entry.softwareVersion)
if (app?.softwareVersion !== version) throw Error('Check the software version in the app metadata.')
// Put the first lesson in the page itself. It comes from the app's own components,
// so the picture and the words appear before any script has downloaded.
{
  const { build } = await import('vite')
  const out = path.resolve('dist-first-frame')
  // Without renderBuiltUrl Vite names every file here from the root of the domain, and on GitHub the app lives in a folder.
  await build({ mode: 'pages', base: './', logLevel: 'error', experimental: { renderBuiltUrl: file => './' + file }, build: { ssr: 'src/first-frame.tsx', outDir: out, emptyOutDir: true, rolldownOptions: { input: 'src/first-frame.tsx', output: { entryFileNames: 'frame.mjs' } } } })
  // Offline here means "still picture": the page must never start two films.
  const place = { location: new URL(site.href), navigator: { onLine: false }, localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null } }
  for (const [name, value] of Object.entries(place)) Object.defineProperty(globalThis, name, { value, configurable: true })
  const frame = (await import(path.join(out, 'frame.mjs'))).firstFrame()
  fs.rmSync(out, { recursive: true })
  for (const need of ['id="openingTitle"', 'id="start"', 'stage-chai', 'id="reply"', 'id="billChallenge"']) {
    if (!frame.includes(need)) throw Error('The first frame is missing ' + need)
  }
  if (/<video|autoplay/i.test(frame)) throw Error('The first frame must not start a film.')
  const named = [...frame.matchAll(/\.\/(assets\/[\w.-]+)/g)]
  if (!named.length) throw Error('The first frame names no files')
  for (const [, file] of named) if (!fs.existsSync(path.join(root, file))) throw Error('The first frame names a missing file ' + file)
  if (!html.includes('<!--first-frame-->')) throw Error('No place for the first frame')
  html = html.replace('<!--first-frame-->', () => frame)
}
fs.writeFileSync(path.join(root, '.nojekyll'), '')

// Walk the built application graph. The pen is part of it, so the street can be
// drawn without a connection too. Films never are: offline it draws from a still.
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
  for (const child of chunk.dynamicImports || []) include(child)
}
include('index.html')
include('mohan/index.html')
// Street practice renders inside Voice Lab. Start its fixed, hashed resources
// while the main bundle downloads and let Vite apply the style when ready.
const labAssets = [...files].filter(file => /^assets\/(?:VoiceLabPanel|study-audio)-[\w-]+\.(?:js|css)$/.test(file))
const billAssets = [...files].filter(file => /^assets\/BillCheck-[\w-]+\.(?:js|css)$/.test(file))
if (!billAssets.length) throw Error('Missing the bill exercise')
const paths = list => JSON.stringify(list.map(file => './' + file))
const warmLab = `<script>
  {
    const scene = new URLSearchParams(location.search).get('scene')
    const warm = scene === 'bill' ? ${paths(billAssets)} : ['agent','fare'].includes(scene) ? ${paths(labAssets)} : []
    for (const href of warm) {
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
  if (/\.(?:woff2|webp|svg)$/.test(file)) files.add('assets/' + file)
}
if (!['PocketPanel', '/lens-', '/scroll-'].every(part => [...files].some(f => f.includes(part))) || [...files].some(f => /\.(mp4|webm|wav)$/.test(f))) {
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
// Every line Mohan's bill can speak must ship, and nothing else may.
const bills = Object.entries(JSON.parse(fs.readFileSync('server/bill-hashes.json', 'utf8')))
const billFiles = fs.readdirSync(practiceDir).filter(name => /^bill-.*\.wav$/i.test(name))
if (billFiles.length !== bills.length || bills.some(([name]) => !billFiles.includes(name))) {
  throw Error('The bill recordings do not match server/bill-hashes.json')
}
const billHashes = new Map(bills)
// The clips on the walk are checked the same way, but only travel on demand.
const walkHashes = Object.entries({ ...JSON.parse(fs.readFileSync('server/say-hashes.json', 'utf8')), ...JSON.parse(fs.readFileSync('server/sight-hashes.json', 'utf8')) })
walkHashes.push(...Object.entries(JSON.parse(fs.readFileSync('server/meera-hashes.json', 'utf8'))))
for (const [clip, { sha256 }] of Object.entries(JSON.parse(fs.readFileSync('src/one-or-twenty-one.json', 'utf8')).clips)) walkHashes.push(['heard-' + clip + '.wav', sha256])
const walkFiles = fs.readdirSync(practiceDir).filter(name => /^(?:say|sight|heard|meera)-.*\.wav$/i.test(name))
if (walkFiles.length !== walkHashes.length) throw Error('The clips on the walk do not match their hashes')
for (const [name, hash] of walkHashes) {
  if (createHash('sha256').update(fs.readFileSync(path.join(practiceDir, name))).digest('hex') !== hash) throw Error('Changed recording practice/' + name)
}
const practiceHashes = {}
for (const name of [...exercises, ...billHashes.keys()]) {
  const bytes = fs.readFileSync(path.join(practiceDir, name))
  if (bytes.length <= 44 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE' ||
      bytes.readUInt32LE(4) + 8 !== bytes.length) throw Error('Check practice/' + name)
  fingerprint.update(name).update(bytes)
  practiceHashes[name] = createHash('sha256').update(bytes).digest('hex')
  if (billHashes.has(name) && billHashes.get(name) !== practiceHashes[name]) throw Error('Changed recording practice/' + name)
}
const revision = fingerprint.digest('hex').slice(0, 16)
const swSrc = worker
  .replace('__SHELL_VERSION__', revision)
  .replace('/*__PRACTICE_HASHES__*/', JSON.stringify(practiceHashes).slice(1, -1))
  .replace('/*__PRECACHE_ASSETS__*/', [...files].map(f => JSON.stringify('./' + f)).join(',\n  '))
fs.writeFileSync(swPath, swSrc)
fs.unlinkSync(manifestPath)

fs.mkdirSync(path.join(root, 'licenses'), { recursive: true })
for (const f of ['Anek-OFL.txt', 'React-MIT.txt', 'Lenis-MIT.txt']) {
  const src = path.join('licenses', f)
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(root, 'licenses', f))
}
// The app lives in a folder on one address and at the top of another. A page may never name a file from the root.
for (const page of fs.readdirSync(root, { recursive: true })) {
  if (!page.endsWith('.html')) continue
  const lost = /(?:href|src|srcset|poster)="(?:[^"]*, )?\/(?!\/)[^"]*"/i.exec(fs.readFileSync(path.join(root, page), 'utf8'))
  if (lost) throw Error(page + ' names a file from the root of the domain: ' + lost[0])
}
console.log('Static release ready with', count, 'verified clips across', SCENE_IDS.length, 'scenes.')
