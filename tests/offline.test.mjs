import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { createApiClient } from '../src/api.js'
import { getScene } from '../src/scenes.js'
import { getPocketPack, POCKET_CITIES } from '../src/pocket-packs.js'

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
  assert.equal(all.size, 72)
})

function setupWorker({ broken = false } = {}) {
  const events = {}
  const log = { skipped: false, claimed: false, removed: [], precached: [] }
  const root = 'https://example.org/GullyLingo/'
  const cache = {
    async addAll(requests) {
      log.precached = requests.map(req => req.url)
      if (broken) throw new Error('interrupted')
    },
    async match(key) {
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
    events[name]({ request, waitUntil: task => { result = task }, respondWith: task => { result = task } })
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
