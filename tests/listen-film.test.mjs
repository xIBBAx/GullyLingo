import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { crossing, rounds } from '../watch/listen/questions.js'
import orders from '../src/mohan-orders.json' with { type: 'json' }
import { compareFares } from '../src/fare-offers.js'

const text = path => readFileSync(path, 'utf8')
const path = 'watch/listen/'
const page = text(path + 'index.html')
const site = 'https://gullylingo.ibrahimsultan.com/'
const stem = 'practice/listen'
const graph = JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph']
const video = graph.find(node => node['@type'] === 'VideoObject')
const film = readFileSync('public/' + stem + '.mp4')

test('the introductory film is a separate fast-start download and starts without interruptions', () => {
  assert.match(page, /controls playsinline preload="none" width="1920" height="1080"/)
  assert.match(page, /<input id="pause-on-question" type="checkbox" autocomplete="off">/)
  assert.match(page, /<section id="question" hidden/)
  assert.doesNotMatch(page, /autoplay|as="video"|\u2014/)
  assert.ok(!text('public/sw.js').includes(stem))
  assert.equal(createHash('sha256').update(film).digest('hex'), '74a60b2358bc5fa4a60a6eb68103cba701bdf7de10e2f4c0a47017ea3ee5e7e0')
  assert.ok(film.indexOf('moov') > 0 && film.indexOf('moov') < film.indexOf('mdat'))
  assert.ok(film.length < 20000000)
  assert.ok(readFileSync('public/' + stem + '.jpg').length < 150000)
  assert.equal(video.contentSize, film.length + ' bytes')
  assert.equal(video.duration, 'PT1M54S')
  assert.equal(video.width, 1920)
  assert.equal(video.height, 1080)
  assert.equal(video.contentUrl, site + stem + '.mp4')
  assert.equal(video.thumbnailUrl, site + stem + '.jpg')
  assert.ok(page.includes('poster="/' + stem + '.jpg"'))
  assert.ok(page.includes('href="../../' + stem + '.mp4" download'))
  assert.ok(page.includes('src="/' + stem + '.mp4"'))
})

test('the chapter links, transcript and sitemap describe the same film', () => {
  assert.equal(video.url, site + path)
  assert.equal(video['@id'], graph.find(node => node['@type'] === 'WebPage').mainEntity['@id'])
  assert.ok(page.includes('rel="canonical" href="' + video.url + '"'))
  for (const file of ['README.md', 'public/llms.txt', 'public/sitemap.xml']) assert.ok(text(file).includes(video.url))
  assert.ok(text('watch/index.html').includes('href="./listen/"'))
  const sitemap = text('public/sitemap.xml')
  assert.ok(sitemap.includes('<video:content_loc>' + video.contentUrl + '</video:content_loc>'))
  assert.ok(sitemap.includes('<video:thumbnail_loc>' + video.thumbnailUrl + '</video:thumbnail_loc>'))
  assert.match(page, /href="#transcript-text"[\s\S]+<details id="transcript">[\s\S]+id="transcript-text" tabindex="-1"/)
  const starts = [...page.matchAll(/hidden data-start="([.\d]+)"/g)].map(m => Number(m[1]))
  assert.deepEqual(starts, [0, 32, 52.167, 79.5, 85.5, 100.167])
  assert.deepEqual(video.hasPart.map(c => c.startOffset), starts)
  video.hasPart.forEach((part, i) => {
    assert.equal(part.endOffset, starts[i + 1] ?? 114)
    assert.equal(part.url, video.url + '?t=' + starts[i])
    const seconds = Math.round(starts[i])
    const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    assert.ok(page.includes('<noscript>' + part.name + ' · ' + clock + '</noscript>'))
    assert.ok(page.includes('<h3>' + clock + ' · ' + part.name + '</h3>'))
  })
  for (const row of [...orders.both.lines, orders.suggestedReply]) assert.ok(page.includes(row.text))
  assert.match(page, /scripted walkthrough[\s\S]+text simulation[\s\S]+synthetic|scripted walkthrough[\s\S]+text simulation[\s\S]+text-to-speech/)
  for (const scene of ['agent&amp;tea=both', 'turn&amp;speak=mr', 'turn&amp;check=offers&amp;speak=mr', 'pocket&amp;city=pune']) {
    assert.ok(page.includes('href="../../?scene=' + scene + '"'))
  }
})

test('English, Hindi and Marathi captions cover all 114 seconds on one clock', () => {
  let baseline
  for (const lang of ['en', 'hi', 'mr']) {
    const file = stem + '.' + lang + '.vtt'
    assert.ok(page.includes('src="/' + file + '" srclang="' + lang + '"'))
    const [header, ...cues] = text('public/' + file).trim().split(/\r?\n\r?\n/)
    assert.equal(header, 'WEBVTT')
    assert.equal(cues.length, 39)
    let end = '00:00:00.000'
    const stamps = cues.map(cue => {
      const [row, ...lines] = cue.split(/\r?\n/)
      const [from, arrow, to] = row.split(' ')
      assert.equal(from, end)
      assert.equal(arrow, '-->')
      assert.ok(to > from)
      assert.ok(lines.length && lines.length <= 2 && lines.every(line => line.trim().length > 0))
      end = to
      return row
    })
    assert.equal(end, '00:01:54.000')
    if (baseline) assert.deepEqual(stamps, baseline)
    baseline = stamps
  }
})

test('each listening question falls after the full quote and before the explanation', () => {
  const [tea, fare] = rounds
  assert.ok(tea.at > 30.48 && tea.at < 31.875)
  assert.ok(fare.at > 73.05 && fare.at < 73.958)
  assert.equal(tea.correct, orders.cups * 10)
  assert.notEqual(tea.correct, orders.both.quotedRupees)
  assert.equal(fare.correct, compareFares([0, 1], 120).totals[1])
  for (const round of rounds) {
    assert.ok(round.choices.includes(round.correct))
    assert.ok(round.replay < round.at)
    assert.equal(crossing(round.at - 0.025, round.at), round)
    assert.equal(crossing(round.at, round.at + 0.15), null)
    assert.equal(crossing(round.at + 1, round.replay), null)
    assert.equal(crossing(round.replay, round.at + 0.12), round)
    assert.equal(crossing(round.replay, round.at + 1), null)
  }
  assert.equal(crossing(NaN, tea.at), null)
  assert.equal(crossing(0, 85.5), null)
})

test('the local player can fetch a video segment and the three caption tracks', async t => {
  process.env.SARVAM_ENV_FILE = 'tests/absent.test.env'
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('SARVAM_') && key !== 'SARVAM_ENV_FILE') delete process.env[key]
  }
  const { createServer } = await import('../server/index.mjs')
  const server = createServer({ assetRoot: new URL('../public/', import.meta.url) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port + '/' + stem
  const partial = await fetch(base + '.mp4', { headers: { Range: 'bytes=888-2453' } })
  assert.equal(partial.status, 206)
  assert.deepEqual(Buffer.from(await partial.arrayBuffer()), film.subarray(888, 2454))
  for (const lang of ['en', 'hi', 'mr']) {
    const response = await fetch(base + '.' + lang + '.vtt')
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^text\/vtt/i)
    assert.equal(await response.text(), text('public/' + stem + '.' + lang + '.vtt'))
  }
})
