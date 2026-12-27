import { test } from 'node:test'
import { createHash, webcrypto } from 'node:crypto'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { createApiClient } from '../src/api.js'
import { getScene } from '../src/scenes.js'
import { canRestorePocket, firstCompletePack, getPocketPack, POCKET_CITIES } from '../src/pocket-packs.js'

test('a delayed status response cannot bring back Live after going offline', async t => {
  const api = createApiClient('https://example.org')
  let finish
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { finish = resolve }))
  const slow = api.probe()
  api.markOffline()
  finish(Response.json({ ready: true, mode: 'live', budget: { remainingPct: 95 } }))
  assert.deepEqual(await slow, { ready: false, mode: 'offline', budgetPct: null })
  assert.equal(api.isLive(), false)
  assert.equal(api.budgetRemainingPct(), null)
})

test('the most recent status wins even if a previous probe times out later', async t => {
  const api = createApiClient('https://example.org')
  const pending = []
  t.mock.method(globalThis, 'fetch', (_url, { cache }) => {
    assert.equal(cache, 'no-store')
    return new Promise((resolve, reject) => pending.push({ resolve, reject }))
  })
  const first = api.probe()
  const second = api.probe()
  pending[1].resolve(Response.json({ ready: true, mode: 'worker', budget: { remainingPct: 91 } }))
  await second
  pending[0].reject(new Error('timed out'))
  await first
  assert.equal(api.isLive(), true)
  assert.equal(api.mode(), 'worker')
  assert.equal(api.budgetRemainingPct(), 91)
})

test('each saved reply has its own vendor prompt, matching translation and distinct audio', () => {
  const all = new Set()
  for (const { id } of POCKET_CITIES) {
    const pack = getPocketPack(id)
    for (const item of pack.phrases) {
      assert.equal(item.english, getScene(item.scene).englishMeaning[item.step])
      const base = (item.scene === 'chai' ? '' : item.scene + '-') + pack.lang + '-' + item.step
      assert.equal(item.vendorClip, './voices/' + base + '-line-street.wav')
      assert.equal(item.modelClip, './voices/' + base + '-model-clear.wav')
      assert.ok(item.vendorLine && item.vendorLatin && item.vendorMeaning && item.sayNative && item.sayPhonetic)
      all.add(item.vendorClip)
      all.add(item.modelClip)
    }
  }
  assert.equal(all.size, 120)
})

test('saved pharmacy exchanges use the same indirect timing cue as the main lesson', () => {
  const guides = JSON.parse(readFileSync('src/scene-guides.json', 'utf8'))
  const timing = POCKET_CITIES.flatMap(city => getPocketPack(city.id).phrases)
    .filter(item => item.scene === 'pharmacy' && item.step === 1)
  assert.ok(timing.length)
  for (const item of timing) {
    assert.equal(item.vendorMeaning, guides.pharmacy.en[3])
    assert.doesNotMatch(item.vendorMeaning, /tablet|twice|daily|dose|\d/i)
  }
})

test('only the home and generic Pocket shortcuts can select a saved pack automatically', () => {
  const allowed = path => canRestorePocket(new URL(path, 'https://example.org/'))
  assert.equal(allowed('/'), true)
  assert.equal(allowed('/?scene=pocket'), true)
  for (const search of ['?scene=lab', '?scene=auto&speak=kn', '?speak=te', '#help', '?scene=pocket#review',
    '?scene=pocket&speak=kn', '?city=mumbai', '?scene=pocket&hints=hi', '?scene=pocket&city=kochi',
    '?scene=pocket&practice=recall', '?scene=pocket&scene=chai']) {
    assert.equal(allowed('/' + search), false, search)
  }
})

test('a cold offline start chooses the preferred complete city, then a working fallback', async () => {
  const saved = new Set([...getPocketPack('chennai').clipUrls, ...getPocketPack('pune').clipUrls])
  const count = async urls => urls.filter(url => saved.has(url)).length
  assert.equal((await firstCompletePack('pune', count)).id, 'pune')
  saved.delete(getPocketPack('pune').clipUrls[0])
  for (const id of ['pune', 'mumbai', 'bad-link', '']) {
    assert.equal((await firstCompletePack(id, count)).id, 'chennai')
  }
  saved.clear()
  assert.equal(await firstCompletePack('chennai', count), null)
})

const practicePath = name => 'practice/chai-' + name + '.wav'
const original = ['ask', 'change', 'confirm', 'total', 'source-hi', 'dub-ta'].map(practicePath)
const additions = ['split-ask', 'split-change', 'split-confirm', 'both-ask', 'both-change', 'both-confirm', 'check-bill'].map(practicePath)
const clips = [...original, ...additions]
const recordings = new Map(clips.map(path => [path, readFileSync('public/' + path)]))
const bills = new Map(readdirSync('public/practice').filter(name => /^bill-(?:mr|ta)-/.test(name))
  .map(name => ['practice/' + name, readFileSync('public/practice/' + name)]))
const expectedHashes = Object.fromEntries([...recordings, ...bills].map(([path, bytes]) => [
  path.split('/').pop(), createHash('sha256').update(bytes).digest('hex')
]))

function setupWorker({ broken = false, prior = new Map(), faults = new Map(), active, connection } = {}) {
  const events = {}
  const log = { skipped: false, claimed: false, removed: [], precached: [], fetched: [] }
  const root = 'https://example.org/GullyLingo/'
  const saved = new Map()
  const present = new Set()
  const cache = {
    async addAll(requests) {
      log.precached = requests.map(req => req.url)
      if (broken) throw new Error('interrupted')
      for (const request of requests) present.add(request.url)
    },
    async put(key, response) {
      saved.set(key.slice(root.length), Buffer.from(await response.arrayBuffer()))
    },
    async match(key) {
      if (typeof key === 'string' && saved.has(key.slice(root.length))) return new Response(saved.get(key.slice(root.length)))
      if (present.has(key)) return new Response('cached ' + key)
      if (key === './index.html') return new Response('working release')
      if (key === './mohan/index.html') return new Response('listening worksheet')
      if (key?.url?.endsWith('saved.wav')) return new Response('saved clip')
    }
  }
  const caches = {
    open: async name => name === 'gullylingo-shell-v1' ? {
      async keys() { return [...prior.keys()].map(path => new Request(new URL(path, root))) },
      async match(key) {
        const bytes = prior.get((key.url || key).slice(root.length))
        if (bytes) return new Response(bytes)
      }
    } : cache,
    keys: async () => ['gullylingo-shell-v1', 'gullylingo-shell-current', 'gullylingo-pocket-v1', 'unrelated'],
    delete: async key => { log.removed.push(key) }
  }
  const self = {
    location: new URL('sw.js', root),
    navigator: { connection },
    registration: { active },
    addEventListener: (name, handler) => { events[name] = handler },
    clients: { claim: async () => { log.claimed = true } },
    skipWaiting: async () => { log.skipped = true }
  }
  const code = readFileSync('public/sw.js', 'utf8')
    .replace('__SHELL_VERSION__', 'current')
    .replace('/*__PRACTICE_HASHES__*/', JSON.stringify(expectedHashes).slice(1, -1))
    .replace('/*__PRECACHE_ASSETS__*/', "'./assets/index-current.js', './assets/PocketPanel-current.js'")
  const fetch = async request => {
    const path = request.url.slice(root.length)
    if (!(recordings.has(path) || bills.has(path)) || request.cache !== 'reload') throw new Error('offline')
    log.fetched.push(path)
    if (faults.has(path)) return faults.get(path)()
    return new Response(recordings.get(path) ?? bills.get(path))
  }
  runInNewContext(code, { self, caches, URL, Request, Response, fetch, crypto: webcrypto })
  const dispatch = (name, request, ports) => {
    let result
    events[name]({ request, data: request, ports, waitUntil: task => { result = task }, respondWith: task => { result = task } })
    return result
  }
  const get = (path, mode = 'cors') => dispatch('fetch', { method: 'GET', mode, url: new URL(path, root).href })
  return { dispatch, log, get, saved }
}

test('an incomplete replacement shell never activates or removes the installed release', async () => {
  const { dispatch, log } = setupWorker({ broken: true })
  await assert.rejects(dispatch('install'), /interrupted/)
  assert.equal(log.skipped, false)
  assert.equal(log.claimed, false)
  assert.deepEqual(log.removed, [])
})

test('the app installs a matching entry point and Pocket panel without automatically saving media', async () => {
  const { dispatch, log } = setupWorker()
  await dispatch('install')
  assert.ok(log.skipped)
  assert.ok(log.precached.some(u => u.endsWith('PocketPanel-current.js')))
  assert.ok(log.precached.some(u => u.endsWith('index-current.js')))
  assert.ok(!log.precached.some(u => /\.(?:wav|webm|mp4)$/.test(u)))
  await dispatch('activate')
  assert.ok(log.claimed)
  assert.deepEqual(log.removed, ['gullylingo-shell-v1'])
})

test('offline navigation and saved audio work without intercepting reviews, media streams or unrelated apps', async () => {
  const { get } = setupWorker()
  assert.equal(await (await get('?scene=pocket&city=chennai', 'navigate')).text(), 'working release')
  assert.equal(await (await get('voices/saved.wav')).text(), 'saved clip')
  for (const path of ['api/status', 'scenes/chai/idle-mobile.mp4', 'practice/voice-lab-hindi.mp4', 'https://example.net/test.js', '../another-app/']) {
    assert.equal(get(path), undefined)
  }
  assert.equal(get('missing-page', 'navigate'), undefined)
})

test('opening an exercise saves only its thirteen recordings and preserves the matched release', async () => {
  const { dispatch, log, get } = setupWorker()
  await dispatch('install')
  assert.equal(dispatch('message', 'irrelevant'), undefined)
  assert.equal(log.precached.some(path => path.includes('/practice/')), false)
  await Promise.all([dispatch('message', 'save-practice'), dispatch('message', 'save-practice')])
  assert.deepEqual(log.fetched, clips)
  for (const path of clips) {
    assert.deepEqual(Buffer.from(await (await get(path)).arrayBuffer()), recordings.get(path))
    assert.equal(recordings.get(path).toString('ascii', 0, 4), 'RIFF')
  }
  assert.equal(get('practice/chai-unknown.wav'), undefined)
  assert.equal(get('practice/study/hi.wav'), undefined)
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, clips)
})

test('a bill in another language saves that language alone and survives the next release', async () => {
  const { dispatch, log, get, saved } = setupWorker()
  await dispatch('message', 'save-bill-ta')
  const tamil = [...bills.keys()].filter(path => path.includes('bill-ta-'))
  assert.equal(tamil.length, 11)
  assert.deepEqual([...log.fetched].sort(), tamil.sort())
  for (const path of tamil) assert.deepEqual(Buffer.from(await (await get(path)).arrayBuffer()), bills.get(path))
  assert.equal(dispatch('message', 'save-bill-tamil'), undefined)
  // The next release has the same eleven files, so nothing downloads twice.
  const next = setupWorker({ prior: new Map(saved) })
  await next.dispatch('activate')
  await next.dispatch('message', 'save-bill-ta')
  assert.deepEqual(next.log.fetched, [])
  assert.equal(next.saved.size, 11)
})

test('open tabs can still load the previous Pocket and Voice Lab bundles after an update', async () => {
  const prior = new Map([
    ['assets/index-old.js', 'old entry'],
    ['assets/VoiceLabPanel-older.js?previous', 'expired'],
    ['assets/PocketPanel-current.js', 'superseded'],
    ['assets/PocketPanel-old.js', 'old Pocket'],
    ['assets/VoiceLabPanel-old.js', 'old studio'],
    ['assets/VoiceLabPanel-old.css', 'old style'],
    ['assets/watch-old.js?random=1', 'query'],
    ['assets/cover-old.jpg', 'poster'],
    ['https://elsewhere.example/assets/Panel.js', 'outside']
  ])
  const { dispatch, get, saved, log } = setupWorker({ prior })
  await dispatch('install')
  await dispatch('activate')
  for (const [file, contents] of prior) {
    if (/Panel-old\.(?:js|css)$/.test(file)) assert.equal(await (await get(file)).text(), contents)
  }
  assert.equal(saved.size, 3)
  assert.match(await (await get('assets/PocketPanel-current.js')).text(), /^cached /)
  assert.equal(get('assets/index-old.js'), undefined)
  assert.equal(get('assets/VoiceLabPanel-older.js?previous'), undefined)
  assert.equal(get('https://elsewhere.example/assets/Panel.js'), undefined)
  assert.deepEqual(log.fetched, [])
})

test('a shell upgrade keeps matching practice clips without downloading anything', async () => {
  const { dispatch, saved, log } = setupWorker({ prior: recordings })
  await dispatch('install')
  await dispatch('activate')
  assert.deepEqual(saved, recordings)
  assert.ok(log.claimed)
  assert.deepEqual(log.removed, ['gullylingo-shell-v1'])
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, [])
})

test('an open practice page can request audio before the new worker finishes activating', async () => {
  const { dispatch, saved, log } = setupWorker({ prior: recordings })
  await dispatch('install')
  await Promise.all([dispatch('activate'), dispatch('message', 'save-practice')])
  assert.deepEqual(log.fetched, [])
  assert.deepEqual(saved, recordings)
})

test('a release replaces only changed or missing recordings on the next practice visit', async () => {
  const prior = new Map(recordings)
  prior.set(clips[0], Buffer.from('a different take'))
  prior.delete(clips[3])
  prior.set('practice/chai-extra.wav', recordings.get(clips[0]))
  const { dispatch, saved, log } = setupWorker({ prior })
  await dispatch('activate')
  assert.equal(saved.size, clips.length - 2)
  assert.equal(saved.has(clips[0]), false)
  assert.equal(saved.has(clips[3]), false)
  assert.deepEqual(log.fetched, [])
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, [clips[0], clips[3]])
  assert.deepEqual(saved, recordings)
})

test('a missing dub leaves every spoken order playable and retries just the dub', async () => {
  const failed = practicePath('dub-ta')
  const faults = new Map([[failed, () => new Response('unavailable', { status: 503 })]])
  const { dispatch, log, get, saved } = setupWorker({ faults })
  await dispatch('message', 'save-practice')
  assert.equal(saved.size, clips.length - 1)
  for (const path of clips.filter(path => path !== failed)) {
    assert.deepEqual(Buffer.from(await (await get(path)).arrayBuffer()), recordings.get(path))
  }
  faults.clear()
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, [...clips, failed])
  assert.deepEqual(saved, recordings)
})

test('a captive portal, truncated audio and a network failure cannot poison offline playback', async () => {
  const faults = new Map([
    [clips[0], () => new Response('<h1>Sign in</h1>')],
    [clips[1], () => new Response(recordings.get(clips[1]).subarray(0, 2048), { status: 206 })],
    [clips[2], () => { throw new Error('connection lost') }]
  ])
  const { dispatch, saved, log } = setupWorker({ faults })
  await dispatch('message', 'save-practice')
  assert.deepEqual([...saved.keys()].sort(), clips.slice(3).sort())
  faults.clear()
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, [...clips, ...clips.slice(0, 3)])
  assert.deepEqual(saved, recordings)
})

test('unreachable coaching, quota limits and bad input have distinct recovery paths', async () => {
  const { coachUnavailable } = await import('../src/api.js')
  for (const status of [401, 403, 404, 408, 429, 500, 503]) {
    assert.equal(coachUnavailable({ status }), true, String(status))
  }
  assert.equal(coachUnavailable(new TypeError('Failed to fetch')), true)
  for (const status of [400, 413, 415, 422]) {
    assert.equal(coachUnavailable({ status }), false, String(status))
  }
})

test('a controller message before activation reuses all existing clips without downloading again', async () => {
  const active = Object.assign(new EventTarget(), { state: 'activating' })
  const { dispatch, log, saved } = setupWorker({ prior: recordings, active })
  await dispatch('install')
  const loading = dispatch('message', 'save-practice')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(log.fetched, [])
  await dispatch('activate')
  active.state = 'activated'
  active.dispatchEvent(new Event('statechange'))
  await loading
  assert.deepEqual(saved, recordings)
  assert.deepEqual(log.fetched, [])
})

test('an abort during activation does not start an extra exercise download', async () => {
  const active = Object.assign(new EventTarget(), { state: 'activating' })
  const { dispatch, log } = setupWorker({ active })
  const loading = dispatch('message', 'save-practice')
  active.state = 'redundant'
  active.dispatchEvent(new Event('statechange'))
  await loading
  assert.deepEqual(log.fetched, [])
})

test('a delayed worker keeps the original six clips and fetches the seven additions once', async () => {
  const prior = new Map(original.map(path => [path, recordings.get(path)]))
  const active = Object.assign(new EventTarget(), { state: 'activating' })
  const { dispatch, log, saved } = setupWorker({ prior, active })
  await dispatch('install')
  const loading = dispatch('message', 'save-practice')
  await dispatch('activate')
  assert.deepEqual(saved, prior)
  assert.deepEqual(log.fetched, [])
  active.state = 'activated'
  active.dispatchEvent(new Event('statechange'))
  await Promise.all([loading, dispatch('message', 'save-practice')])
  assert.deepEqual(log.fetched, additions)
  assert.deepEqual(saved, recordings)
})

test('data saver leaves the original six available without fetching new recordings', async () => {
  const prior = new Map(original.map(path => [path, recordings.get(path)]))
  const connection = { saveData: true }
  const { dispatch, log, saved } = setupWorker({ prior, connection })
  await dispatch('activate')
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, [])
  assert.deepEqual(saved, prior)
  connection.saveData = false
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, additions)
  assert.deepEqual(saved, recordings)
})

test('a wrong recording and a missing bill leave the other practice turns available', async () => {
  const wrong = practicePath('split-change')
  const missing = practicePath('check-bill')
  const faults = new Map([
    [wrong, () => new Response(recordings.get(practicePath('split-ask')))],
    [missing, () => new Response('', { status: 404 })]
  ])
  const { dispatch, saved, log } = setupWorker({ faults })
  await dispatch('message', 'save-practice')
  assert.equal(saved.size, clips.length - 2)
  assert.ok(!saved.has(wrong) && !saved.has(missing))
  faults.clear()
  await dispatch('message', 'save-practice')
  assert.deepEqual(log.fetched, [...clips, wrong, missing])
  assert.deepEqual(saved, recordings)
})

test('offline navigation opens the worksheet in its own directory and leaves other pages alone', async () => {
  const { dispatch, log, get } = setupWorker()
  await dispatch('install')
  assert.ok(log.precached.some(url => url.endsWith('/mohan/index.html')))
  for (const target of ['mohan/', 'mohan/?source=chai', 'mohan/index.html']) {
    assert.equal(await (await get(target, 'navigate')).text(), 'listening worksheet')
  }
  const redirect = await get('mohan?q=7', 'navigate')
  assert.match(redirect.headers.get('Location'), /mohan\/\?q=7$/)
  assert.equal(get('mohan/unknown', 'navigate'), undefined)
  assert.equal(get('watch/order/', 'navigate'), undefined)
})

test('the worksheet saves its seven exact clips, shares simultaneous requests and honours Data Saver', async () => {
  const connection = { saveData: true }
  const { dispatch, log, saved } = setupWorker({ connection })
  await dispatch('message', 'save-worksheet')
  assert.equal(log.fetched.length, 0)
  connection.saveData = false
  await Promise.all([dispatch('message', 'save-worksheet'), dispatch('message', 'save-worksheet')])
  const worksheet = ['change', 'total', 'split-change', 'split-confirm', 'both-change', 'both-confirm', 'check-bill'].map(practicePath)
  assert.deepEqual(log.fetched, worksheet)
  assert.equal(saved.size, 7)
  await Promise.all([dispatch('message', 'save-practice'), dispatch('message', 'save-worksheet')])
  assert.equal(log.fetched.length, 13)
  assert.deepEqual(saved, recordings)
  const sync = setupWorker()
  await Promise.all([sync.dispatch('message', 'save-worksheet'), sync.dispatch('message', 'save-practice')])
  assert.equal(sync.log.fetched.length, 13)
  assert.deepEqual(sync.saved, recordings)
})

test('playing a worksheet clip shares its pending download and retries only on failure', async () => {
  const path = practicePath('change')
  for (const outcome of ['saved', 'unavailable', 'interrupted']) {
    const pending = Promise.withResolvers()
    const faults = new Map([[path, () => pending.promise]])
    const { dispatch, log } = setupWorker({ faults })
    const requests = () => log.fetched.filter(file => file === path).length
    const saving = dispatch('message', 'save-worksheet')
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(requests(), 1)
    faults.delete(path)
    const playing = dispatch('fetch', new Request('https://example.org/GullyLingo/' + path, {
      cache: 'reload', headers: { Range: 'bytes=0-' }
    }))
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(requests(), 1, 'playback started a duplicate download')
    if (outcome === 'interrupted') pending.reject(new Error('connection lost'))
    else pending.resolve(outcome === 'saved' ? new Response(recordings.get(path)) : new Response(null, { status: 503 }))
    const [, response] = await Promise.all([saving, playing])
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), recordings.get(path))
    assert.equal(requests(), outcome === 'saved' ? 1 : 2, outcome)
  }
})

test('an explicit worksheet download verifies all eleven turns and retries only missing or damaged audio', async () => {
  const connection = { saveData: true }
  const failed = practicePath('both-ask')
  const faults = new Map([[failed, () => new Response(null, { status: 503 })]])
  const { dispatch, log, saved } = setupWorker({ connection, faults })
  const count = async message => {
    let result
    await dispatch('message', message, [{ postMessage: data => { result = data } }])
    assert.equal(result.total, 11)
    return result.saved
  }
  assert.equal(await count('save-worksheet'), 0)
  assert.deepEqual(log.fetched, [])
  connection.saveData = false
  assert.equal(await count('save-worksheet'), 7)
  assert.equal(log.fetched.length, 7)
  assert.equal(await count('save-orders'), 10)
  assert.equal(log.fetched.length, 11)
  assert.ok(!log.fetched.some(path => /source-hi|dub-ta/.test(path)))
  const damaged = practicePath('total')
  saved.set(damaged, Buffer.from('damaged'))
  faults.clear()
  connection.saveData = true
  assert.equal(await count('save-worksheet'), 9)
  assert.equal(await count('save-orders'), 11)
  assert.deepEqual(log.fetched.slice(11).sort(), [damaged, failed].sort())
  for (const [name, bytes] of saved) assert.deepEqual(bytes, recordings.get(name))
  assert.equal(await count('save-orders'), 11)
  assert.equal(log.fetched.length, 13)
})
