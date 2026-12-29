import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { getSceneRows } from '../src/scenes.js'

const root = 'https://gullylingo.ibrahimsultan.com/'
const url = root + 'watch/order/'
const stem = 'practice/one-small-tea'
const page = readFileSync('watch/order/index.html', 'utf8')
const graph = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph']
const film = graph.find(item => item['@type'] === 'VideoObject')
const languages = ['en', 'pa', 'or']

test('One Small Tea stays optional and links back to the two directions of the exercise', () => {
  assert.equal(page.match(/<video\b/g)?.length, 1)
  assert.match(page, /controls playsinline preload="none" width="1080" height="1920"/)
  assert.doesNotMatch(page, /autoplay|as="video"|\u2014/i)
  assert.ok(page.includes('poster="/' + stem + '.jpg"'))
  assert.ok(page.includes('<source src="/' + stem + '.mp4" type="video/mp4">'))
  assert.ok(page.includes('href="../../' + stem + '.mp4" download'))
  assert.ok(page.includes('href="../../?scene=report&amp;study=order"'))
  for (const [city, hints] of [['amritsar', 'od'], ['bhubaneswar', 'pa']]) {
    assert.ok(page.includes('?scene=pocket&amp;city=' + city + '&amp;practice=reply&amp;hints=' + hints + '&amp;gap=350'))
  }
  assert.match(readFileSync('watch/index.html', 'utf8'), /href="\.\/order\/"/)
  assert.doesNotMatch(readFileSync('public/sw.js', 'utf8'), /one-small-tea/)
  const data = readFileSync('public/' + stem + '.mp4')
  assert.equal(film.contentSize, data.length + ' bytes')
  assert.equal(createHash('sha256').update(data).digest('hex'), '67ab9515822262b678f1aff647080679b8bde3554c5cfca5037818e75390a41a')
  assert.ok(data.indexOf('moov') > 0 && data.indexOf('moov') < data.indexOf('mdat'))
  const poster = readFileSync('public/' + stem + '.jpg')
  assert.ok(poster.readUInt16BE() === 0xffd8 && poster.length < 150000)
})

test('all five chapter links, the no-script fallback and the transcript match the 25.5-second timeline', () => {
  const sitemap = readFileSync('public/sitemap.xml', 'utf8')
  assert.ok(page.includes('<link rel="canonical" href="' + url + '">'))
  assert.equal(film.url, url)
  assert.equal(film['@id'], graph.find(x => x['@type'] === 'WebPage').mainEntity['@id'])
  assert.equal(film.duration, 'PT25.5S')
  assert.equal(film.contentUrl, root + stem + '.mp4')
  assert.equal(film.thumbnailUrl, root + stem + '.jpg')
  for (const link of [url, film.contentUrl, film.thumbnailUrl]) assert.ok(sitemap.includes('>' + link + '<'))
  const start = [0, 4.708, 11.083, 14.333, 19.042]
  assert.deepEqual(film.hasPart.map(c => c.startOffset), start)
  const buttons = [...page.matchAll(/<button\b[^>]*hidden data-start="([^"]+)">([\s\S]*?)<\/button>/g)]
  assert.equal(buttons.length, start.length)
  for (const [i, part] of film.hasPart.entries()) {
    const clock = '0:' + String(Math.round(start[i])).padStart(2, '0')
    assert.equal(part.url, url + '?t=' + start[i])
    assert.equal(part.endOffset, start[i + 1] ?? 25.5)
    assert.equal(buttons[i][1], String(start[i]))
    assert.equal(buttons[i][2].replace(/<[^>]*>/g, ''), part.name + ' ' + clock)
    assert.ok(page.includes('<noscript>' + part.name + ' · ' + clock + '</noscript>'))
    assert.ok(page.includes('<h3>' + clock + ' · ' + part.name + '</h3>'))
  }
})

test('all three tracks retain the 24 fps edit and both scripts match the lesson recordings', () => {
  const frames = [0, 38, 67, 113, 158, 204, 266, 344, 392, 457, 492, 530, 580, 612]
  const edges = frames.map(f => Math.round(f * 1000 / 24))
  const ms = stamp => Math.round(stamp.split(':').reduce((n, v) => n * 60 + Number(v), 0) * 1000)
  const script = page.match(/<details id="transcript">([\s\S]+?)<\/details>/)[1]
  assert.equal(page.match(/<track kind="captions"/g)?.length, languages.length)
  for (const lang of languages) {
    const file = stem + '.' + lang + '.vtt'
    assert.ok(page.includes('src="/' + file + '" srclang="' + lang + '"'))
    const [header, ...cues] = readFileSync('public/' + file, 'utf8').trim().split(/\r?\n\r?\n/)
    assert.equal(header, 'WEBVTT')
    assert.equal(cues.length, 13)
    let translation = 'One small tea, please.'
    if (lang !== 'en') {
      const request = getSceneRows('chai', lang === 'or' ? 'od' : lang)[0]
      translation = request.model
      assert.ok(script.includes('<span lang="' + lang + '">' + request.model + '</span>'))
      assert.ok(script.includes('<span lang="' + lang + '-Latn">' + request.phonetic + '</span>'))
    }
    for (const [i, cue] of cues.entries()) {
      const [id, row, ...lines] = cue.split(/\r?\n/)
      assert.equal(Number(id), i + 1)
      // The bottom margin is already occupied by the player's controls and the English translation.
      assert.ok(row.endsWith(' line:0%'))
      assert.deepEqual(row.split(' --> ').map(x => ms(x.split(' ')[0])), edges.slice(i, i + 2))
      assert.ok(lines.length >= 1 && lines.length <= 2 && lines.every(line => line.trim()))
      if ([1, 3, 5, 6, 8, 9, 11, 12].includes(i + 1)) {
        assert.equal(lines.at(-1), translation)
      }
    }
  }
})

test('the local server preserves chapter links and serves just the published movie and caption types', async t => {
  process.env.SARVAM_ENV_FILE = 'tests/absent.test.env'
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('SARVAM_') && key !== 'SARVAM_ENV_FILE') delete process.env[key]
  }
  const { createServer } = await import('../server/index.mjs')
  const server = createServer({ assetRoot: new URL('../public/', import.meta.url) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port + '/'
  const link = await fetch(base + 'watch/order?t=14.333', { redirect: 'manual' })
  assert.equal(link.status, 308)
  assert.equal(link.headers.get('location'), '/watch/order/?t=14.333')
  for (const lang of languages) {
    const path = stem + '.' + lang + '.vtt'
    const res = await fetch(base + path)
    assert.equal(res.headers.get('content-type'), 'text/vtt; charset=utf-8')
    assert.equal(await res.text(), readFileSync('public/' + path, 'utf8'))
  }
  const movie = await fetch(base + stem + '.mp4', { headers: { Range: 'bytes=0-15' } })
  assert.equal(movie.status, 206)
  assert.equal((await movie.arrayBuffer()).byteLength, 16)
  assert.equal((await fetch(base + stem + '.od.vtt')).status, 404)
})
