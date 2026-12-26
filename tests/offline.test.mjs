import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

function setupWorker({ broken = false } = {}) {
  const events = {}
  const log = { skipped: false, claimed: false, removed: [], precached: [] }
  const root = 'https://example.org/GullyLingo/'
  const present = new Set()
  const cache = {
    async addAll(requests) {
      log.precached = requests.map(req => req.url)
      if (broken) throw new Error('interrupted')
      for (const request of requests) present.add(request.url)
    },
    async match(key) {
      if (present.has(key)) return new Response('cached ' + key)
      if (key === './index.html') return new Response('working release')
      if (key?.url?.endsWith('saved.wav')) return new Response('saved clip')
    }
  }
  const caches = {
    open: async () => cache,
    keys: async () => ['gullylingo-shell-v1', 'gullylingo-shell-current', 'gullylingo-pocket-v1', 'unrelated'],
    delete: async key => { log.removed.push(key) }
  }
  const self = {
    location: new URL('sw.js', root),
    addEventListener: (name, handler) => { events[name] = handler },
    clients: { claim: async () => { log.claimed = true } },
    skipWaiting: async () => { log.skipped = true }
  }
  const code = readFileSync('public/sw.js', 'utf8')
    .replace('__SHELL_VERSION__', 'current')
    .replace('/*__PRECACHE_ASSETS__*/', "'./assets/index-current.js', './assets/PocketPanel-current.js'")
  runInNewContext(code, { self, caches, URL, Request, Response, fetch: async () => { throw new Error('offline') } })
  const dispatch = (name, request) => {
    let result
    events[name]({ request, data: request, waitUntil: task => { result = task }, respondWith: task => { result = task } })
    return result
  }
  const get = (path, mode = 'cors') => dispatch('fetch', { method: 'GET', mode, url: new URL(path, root).href })
  return { dispatch, log, get }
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

test('opening an exercise saves only its six recordings and preserves the matched release', async () => {
  const { dispatch, log, get } = setupWorker()
  await dispatch('install')
  assert.equal(dispatch('message', 'irrelevant'), undefined)
  assert.equal(log.precached.some(path => path.includes('/practice/')), false)
  await Promise.all([dispatch('message', 'save-practice'), dispatch('message', 'save-practice')])
  const clips = ['ask', 'change', 'confirm', 'total', 'source-hi', 'dub-ta'].map(name => 'practice/chai-' + name + '.wav')
  assert.equal(log.precached.length, clips.length)
  for (const path of clips) {
    assert.ok(log.precached.some(url => url.endsWith('/' + path)))
    assert.ok((await (await get(path)).text()).endsWith(path))
    assert.equal(readFileSync('public/' + path).toString('ascii', 0, 4), 'RIFF')
  }
  assert.equal(get('practice/chai-unknown.wav'), undefined)
  assert.equal(get('practice/study/hi.wav'), undefined)
  const saved = log.precached
  await dispatch('message', 'save-practice')
  assert.equal(log.precached, saved)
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
