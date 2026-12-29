import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { once } from 'node:events'
import { languages } from '../src/languages.js'
import { SCENE_IDS } from '../src/scenes.js'
import { plateStill } from '../src/stage/lens-scenes.js'

process.env.SARVAM_ENV_FILE = 'tests/absent.test.env'
for (const k of Object.keys(process.env)) if (k.startsWith('SARVAM_') && k !== 'SARVAM_ENV_FILE') delete process.env[k]

const { createServer } = await import('../server/index.mjs')

test('precomputed genuine PCM waveforms cover all 3 scenes × 10 languages × 3 steps × 2 deliveries', () => {
  const wf = JSON.parse(readFileSync('src/media/waveforms.json', 'utf8'))
  assert.equal(Object.keys(wf).length, 180)
  for (const sId of SCENE_IDS) {
    for (const code of Object.keys(languages)) {
      for (let step = 0; step < 3; step++) {
        for (const mode of ['clear', 'street']) {
          const entry = wf[`${sId}/${code}/${step}/${mode}`]
          assert.ok(entry, `Missing waveform for ${sId}/${code}/${step}/${mode}`)
          assert.ok(entry.c >= 300 && entry.c <= 16000)
          assert.ok(entry.s >= 150 && entry.s <= entry.c)
          assert.equal(entry.p.length, 36)
          assert.ok(entry.p.some(v => v > 20))
        }
      }
    }
  }
})

test('all five streets have a finished drawing in every format and a painting to draw from', () => {
  const worlds = ['chai', 'auto', 'pharmacy', 'lab', 'pocket']
  for (const w of worlds) {
    const dir = `public/scenes/${w}`
    for (const ext of ['avif', 'webp', 'jpg']) {
      const dp = `${dir}/poster-desktop.${ext}`
      const mp = `${dir}/poster-mobile.${ext}`
      assert.ok(existsSync(dp), `Missing ${dp}`)
      assert.ok(existsSync(mp), `Missing ${mp}`)
      assert.ok(statSync(dp).size <= 500 * 1024, `${dp} exceeds 500 KB budget`)
      assert.ok(statSync(mp).size <= 250 * 1024, `${mp} exceeds 250 KB budget`)
    }
    // The painting, who stands in front of it and how near everything is, in one picture.
    for (const [form, most] of [['mobile', 130], ['desktop', 260]]) assert.ok(statSync('public/' + plateStill(w, form)).size < most * 1024, w + ' ' + form)
  }
})

test('the pages search engines need are there, and films are never saved for offline use', () => {
  for (const seo of ['public/robots.txt', 'public/sitemap.xml', 'public/llms.txt']) {
    assert.ok(existsSync(seo), `Missing SEO file ${seo}`)
  }
  const sw = readFileSync('public/sw.js', 'utf8')
  assert.match(sw, /\.webm/)
  assert.match(sw, /gullylingo-pocket-v1/)
})

test('local server serves scene artwork cleanly while blocking private files', async t => {
  // Use the checked-in static assets, so a fresh clone exercises the same
  // loopback handler before Vite has created dist.
  const server = createServer({ assetRoot: new URL('../public/', import.meta.url) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const okRes = await fetch(base + '/scenes/chai/poster-desktop.webp')
  assert.equal(okRes.status, 200)
  assert.equal(okRes.headers.get('content-type'), 'image/webp')
  for (const [path, type] of [
    ['practice/study/hi-p100-t65.wav', 'audio/wav'],
    ['voices/hi-1-model-clear.wav', 'audio/wav'],
    ['practice/voice-lab-hindi.vtt', 'text/vtt; charset=utf-8'],
    ['practice/voice-lab-hindi.mp4', 'video/mp4']
  ]) {
    const clip = await fetch(base + '/' + path)
    assert.equal(clip.status, 200, path)
    assert.equal(clip.headers.get('content-type'), type)
    assert.deepEqual(Buffer.from(await clip.arrayBuffer()), readFileSync('public/' + path))
  }
  const blocked = await fetch(base + '/scenes/../.private/.env.local')
  assert.equal(blocked.status, 404)
})
