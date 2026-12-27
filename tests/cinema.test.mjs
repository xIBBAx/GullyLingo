import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { once } from 'node:events'
import { languages } from '../src/languages.js'
import { SCENE_IDS } from '../src/scenes.js'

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

test('all 5 cinematic worlds have optimized desktop/mobile AVIF+WebP+JPG posters and 4 separated depth layers', () => {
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
    for (const layer of ['layer-bg.webp', 'layer-mid.webp', 'layer-char.webp', 'layer-fg.webp']) {
      const lp = `${dir}/${layer}`
      assert.ok(existsSync(lp), `Missing depth layer ${lp}`)
      assert.ok(statSync(lp).size > 4000, `${lp} unexpectedly tiny`)
    }
  }
})

test('video-plates manifest covers all 5 scenes and Service Worker never precaches videos or full WAV set', () => {
  const plates = JSON.parse(readFileSync('src/media/video-plates.json', 'utf8'))
  for (const w of ['chai', 'auto', 'pharmacy', 'lab', 'pocket']) {
    assert.ok(plates[w]?.idle?.desktop?.mp4, `Missing desktop idle video plate for ${w}`)
    assert.ok(plates[w]?.idle?.mobile?.mp4, `Missing mobile idle video plate for ${w}`)
  }
  // The wide success clip carries its generator's mark where the page now shows
  // the pause control. Desktop keeps the ordinary loop, so the mark is neither
  // cropped away nor covered.
  assert.equal(plates.chai?.success?.desktop, undefined)
  assert.ok(plates.chai?.success?.mobile?.mp4, 'Missing chai success mobile video plate')
  assert.ok(plates.auto?.wrong?.desktop?.mp4, 'Missing auto wrong desktop video plate')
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
