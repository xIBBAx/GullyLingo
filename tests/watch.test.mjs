import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { once } from 'node:events'
import { createHash } from 'node:crypto'

process.env.SARVAM_ENV_FILE = 'tests/absent.test.env'
for (const key of Object.keys(process.env)) {
  if (key.startsWith('SARVAM_') && key !== 'SARVAM_ENV_FILE') delete process.env[key]
}
const { createServer } = await import('../server/index.mjs')
const root = 'https://gullylingo.ibrahimsultan.com/'
const movie = 'practice/two-teas.mp4'
const watch = readFileSync('watch/index.html', 'utf8')
const graph = JSON.parse(watch.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph']
const video = graph.find(item => item['@type'] === 'VideoObject')
const size = statSync('public/' + movie).size

async function serve(t) {
  const server = createServer({ assetRoot: new URL('../public/', import.meta.url) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port + '/'
}

test('the watch page offers one on-demand film and the three chapters go to real exercises', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8')
  assert.equal(video.url, root + 'watch/')
  assert.equal(video.contentUrl, root + movie)
  assert.equal(video.duration, 'PT1M')
  assert.ok(sitemap.includes('<video:content_loc>' + video.contentUrl + '</video:content_loc>'))
  assert.ok(sitemap.includes('<video:thumbnail_loc>' + video.thumbnailUrl + '</video:thumbnail_loc>'))
  assert.ok(watch.includes('poster="/' + video.thumbnailUrl.slice(root.length) + '"'))
  assert.equal(watch.match(/<video\b/g)?.length, 1)
  assert.match(watch, /controls playsinline preload="none"/)
  assert.doesNotMatch(watch, /autoplay|\u2014/i)
  assert.match(watch, /href="\.\.\/practice\/two-teas\.mp4" download/)
  assert.doesNotMatch(readFileSync('public/sw.js', 'utf8'), /two-teas/)
  assert.match(watch, /<details id="transcript">/)
  assert.deepEqual(video.hasPart.map(part => part.startOffset), [0, 22, 38])
  for (const [index, part] of video.hasPart.entries()) {
    assert.equal(part.url, video.url + '?t=' + part.startOffset)
    assert.equal(part.endOffset, video.hasPart[index + 1]?.startOffset ?? 60)
    assert.ok(watch.includes('data-start="' + part.startOffset + '"'))
  }
  for (const scene of ['agent', 'report', 'pocket']) assert.ok(watch.includes('../?scene=' + scene))
  const data = readFileSync('public/' + movie)
  assert.equal(createHash('sha256').update(data).digest('hex'), '5283a6453e661ae8b2577a75895744062891ea4aca6931e96af947e0b1c5ec02')
  assert.ok(data.indexOf('moov') > 0 && data.indexOf('moov') < data.indexOf('mdat'), 'seek index must be first')
})

test('the English, Hindi and Kannada captions have the same 23 ordered cues inside the film', () => {
  const time = text => text.split(':').reduce((n, p) => n * 60 + Number(p), 0)
  let expected
  for (const lang of ['en', 'hi', 'kn']) {
    const path = 'practice/two-teas.' + lang + '.vtt'
    assert.ok(watch.includes('src="/' + path + '" srclang="' + lang + '"'))
    const [header, ...cues] = readFileSync('public/' + path, 'utf8').trim().split(/\r?\n\r?\n/)
    assert.equal(header, 'WEBVTT')
    assert.equal(cues.length, 23)
    let previous = 0
    const times = cues.map(cue => {
      const [row, ...lines] = cue.split(/\r?\n/)
      assert.ok(lines.length > 0 && lines.length <= 2 && lines.every(line => line.trim()))
      const [a, b] = row.split(/\s+-->\s+/).map(part => time(part.split(' ')[0]))
      assert.ok(a >= previous && b > a && b <= 60)
      previous = b
      return [a, b]
    })
    if (expected) assert.deepEqual(times, expected)
    expected = times
  }
})

test('video playback supports seeking, last bytes and metadata-only requests', async t => {
  const base = await serve(t)
  const src = readFileSync('public/' + movie)
  const head = await fetch(base + movie, { method: 'HEAD', headers: { Range: 'bytes=1-2' } })
  assert.equal(head.status, 200)
  assert.equal(Number(head.headers.get('content-length')), size)
  assert.equal(head.headers.get('accept-ranges'), 'bytes')
  assert.equal((await head.arrayBuffer()).byteLength, 0)
  for (const [range, first, last] of [
    ['0-1', 0, 1], ['82-273', 82, 273], ['-48', size - 48, size - 1],
    [(size - 62) + '-', size - 62, size - 1], [(size - 7) + '-' + (size + 73), size - 7, size - 1]
  ]) {
    const res = await fetch(base + movie, { headers: { Range: 'bytes=' + range } })
    assert.equal(res.status, 206)
    assert.equal(res.headers.get('content-range'), 'bytes ' + first + '-' + last + '/' + size)
    assert.equal(res.headers.get('content-type'), 'video/mp4')
    assert.equal(Number(res.headers.get('content-length')), last - first + 1)
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), src.subarray(first, last + 1))
  }
  for (const invalid of [size + '-', '20-11', '-0']) {
    const res = await fetch(base + movie, { headers: { Range: 'bytes=' + invalid } })
    assert.equal(res.status, 416)
    assert.equal(res.headers.get('content-range'), 'bytes */' + size)
  }
})

test('the local preview serves only the published movie files and preserves chapter links', async t => {
  const base = await serve(t)
  const page = await fetch(base + 'watch?t=38', { redirect: 'manual' })
  assert.equal(page.status, 308)
  assert.equal(page.headers.get('location'), '/watch/?t=38')
  for (const lang of ['hi', 'en', 'kn']) {
    const path = 'practice/two-teas.' + lang + '.vtt'
    const res = await fetch(base + path)
    assert.equal(res.headers.get('content-type'), 'text/vtt; charset=utf-8')
    assert.equal(await res.text(), readFileSync('public/' + path, 'utf8'))
  }
  for (const file of ['watch/private.txt', 'practice/two-teas.fr.vtt', 'practice/two-teas.dat']) {
    assert.equal((await fetch(base + file)).status, 404)
  }
})
