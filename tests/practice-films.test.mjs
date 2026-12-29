import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { getLesson } from '../src/lesson.js'
import { diagnosticOrder } from '../src/diagnostics-evidence.js'
import { fareLines } from '../src/fare-round.js'
import orders from '../src/mohan-orders.json' with { type: 'json' }

const root = 'https://gullylingo.ibrahimsultan.com/'
const text = path => readFileSync(path, 'utf8')
const films = [
  {
    slug: 'bill', stem: 'practice/check-the-bill', lang: 'hi', duration: 36.833,
    start: [0, 15.417, 24.667, 29.042, 32.5], exercise: 'agent&amp;tea=both',
    sha: 'af5986bbb7c12fec9a83332f519b3880dcf17702e689e33e1a98cc1172dd46bf'
  },
  {
    slug: 'fare', stem: 'practice/the-fare', lang: 'mr', duration: 32.917,
    start: [0, 4.417, 12.792, 20.958, 24.083], exercise: 'fare&amp;speak=mr',
    sha: '25ef942ff6223cdfbc2b4d3f977064ece4ef778867c0b7042460e9e63901a734'
  },
  {
    slug: 'turn', stem: 'practice/your-turn', lang: 'mr', duration: 29,
    start: [0, 3.75, 12, 18.125, 25.375], exercise: 'turn&amp;speak=mr',
    sha: '6fb91239d32a4ae0ee864acff0282ca821dfe12f766a38b65909c1af92515cbf'
  },
  {
    slug: 'aapo', stem: 'practice/aapo', lang: 'gu', duration: 32,
    start: [0, 2.917, 16.25, 22.25, 26], exercise: 'lab&amp;panel=diagnostics&amp;speak=gu',
    sha: 'e4139e026ab7ba5cae0d89d8a5e01daee412b62ac3bc5ae98c4fd2bbe33a59f8'
  },
  {
    slug: 'reply', stem: 'practice/your-voice', lang: 'mr', duration: 45,
    start: [0, 5.5, 13.5, 24.75, 32.292, 39.75], exercise: 'turn&amp;speak=mr',
    sha: '04d2f6ef9ead202b445c737f0c4e22a861e8e9fad88465073b1ea4268b87104a'
  }
]

for (const { slug, stem, lang, duration, start, exercise, sha } of films) {
  const page = text('watch/' + slug + '/index.html')
  const url = root + 'watch/' + slug + '/'
  const graph = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph']
  const video = graph.find(x => x['@type'] === 'VideoObject')

  test(slug + ' film is an optional, fast-start download with a direct path to the right exercise', () => {
    assert.match(page, /controls playsinline preload="none" width="1080" height="1920"/)
    assert.doesNotMatch(page, /autoplay|as="video"|\u2014/i)
    assert.ok(page.includes('href="../../?scene=' + exercise + '"'))
    assert.ok(page.includes('poster="/' + stem + '.jpg"'))
    assert.ok(page.includes('<source src="/' + stem + '.mp4" type="video/mp4">'))
    assert.ok(page.includes('href="../../' + stem + '.mp4" download'))
    assert.ok(text('watch/index.html').includes('href="./' + slug + '/"'))
    assert.ok(!text('public/sw.js').includes(stem))
    const file = readFileSync('public/' + stem + '.mp4')
    assert.equal(video.contentSize, file.length + ' bytes')
    assert.equal(createHash('sha256').update(file).digest('hex'), sha)
    assert.ok(file.indexOf('moov') > 0 && file.indexOf('moov') < file.indexOf('mdat'))
    const poster = readFileSync('public/' + stem + '.jpg')
    assert.ok(poster.readUInt16BE() === 0xffd8 && poster.length < 150000)
  })

  test(slug + ' chapters agree across sharing metadata, sitemap, links and no-script transcript', () => {
    assert.ok(page.includes('<link rel="canonical" href="' + url + '">'))
    assert.ok(page.includes('property="og:url" content="' + url + '"'))
    assert.equal(video.url, url)
    assert.equal(video['@id'], graph.find(x => x['@type'] === 'WebPage').mainEntity['@id'])
    assert.equal(video.duration, 'PT' + duration + 'S')
    assert.equal(video.contentUrl, root + stem + '.mp4')
    assert.equal(video.thumbnailUrl, root + stem + '.jpg')
    assert.deepEqual(video.inLanguage, [lang, 'en'])
    const sitemap = text('public/sitemap.xml')
    for (const link of [url, video.contentUrl, video.thumbnailUrl]) assert.ok(sitemap.includes('>' + link + '<'))
    const buttons = [...page.matchAll(/<button\b[^>]*hidden data-start="([^"]+)">([\s\S]*?)<\/button>/g)]
    assert.equal(buttons.length, start.length)
    assert.deepEqual(video.hasPart.map(c => c.startOffset), start)
    for (const [i, part] of video.hasPart.entries()) {
      const clock = '0:' + String(Math.round(start[i])).padStart(2, '0')
      assert.equal(part.url, url + '?t=' + start[i])
      assert.equal(part.endOffset, start[i + 1] ?? duration)
      assert.equal(buttons[i][1], String(start[i]))
      assert.equal(buttons[i][2].replace(/<[^>]*>/g, ''), part.name + ' ' + clock)
      assert.ok(page.includes('<noscript>' + part.name + ' · ' + clock + '</noscript>'))
      assert.ok(page.includes('<h3>' + clock + ' · ' + part.name + '</h3>'))
    }
  })

  test(slug + ' transcript uses the actual lesson and the caption tracks share a continuous timeline', () => {
    const script = page.match(/<details id="transcript">([\s\S]+?)<\/details>/)[1]
    const mr = fareLines('mr')
    const gu = getLesson('gu', 'chai')[0]
    const lines = lang === 'gu'
      ? [gu.model, gu.line, gu.response].map(text => ({ text }))
      : lang === 'mr' ? [mr.opening, mr.full, mr.reply] : [
          ...orders.split.lines.slice(1), ...orders.both.lines.slice(1), orders.suggestedReply
        ]
    if (lang === 'gu') {
      const saved = diagnosticOrder(lang)
      assert.ok(script.includes('<span lang="gu-Deva">' + saved.row.saarasHeard + '</span>'))
      for (const reading of [saved.saarasReading, saved.dictateReading]) {
        assert.ok(script.includes('<span lang="gu-Latn">' + reading + '</span>'))
      }
    }
    for (const line of lines) assert.ok(script.includes('<span lang="' + lang + '">' + line.text + '</span>'))
    const ms = stamp => Math.round(stamp.split(':').reduce((n, v) => n * 60 + Number(v), 0) * 1000)
    assert.equal(page.match(/<track kind="captions"/g)?.length, 2)
    let timeline
    for (const track of ['en', lang]) {
      const file = stem + '.' + track + '.vtt'
      assert.ok(page.includes('src="/' + file + '" srclang="' + track + '"'))
      const [header, ...cues] = text('public/' + file).trim().split(/\r?\n\r?\n/)
      assert.equal(header, 'WEBVTT')
      const edges = [0]
      for (const [i, cue] of cues.entries()) {
        const [id, row, ...lines] = cue.split(/\r?\n/)
        assert.equal(Number(id), i + 1)
        assert.ok(row.endsWith(' line:0%'))
        const [from, to] = row.split(' --> ').map(x => ms(x.split(' ')[0]))
        assert.equal(from, edges.at(-1))
        assert.ok(to > from)
        assert.ok(lines.length >= 1 && lines.length <= 2 && lines.every(line => line.trim()))
        edges.push(to)
      }
      assert.equal(edges.at(-1), Math.round(duration * 1000))
      // The Hindi replay card and caption appear on frame 696. Audio starts on 697.
      const starts = slug === 'bill' ? [0, 15417, 24667, 29000, 32500] : start.map(t => Math.round(t * 1000))
      for (const value of starts) assert.ok(edges.includes(value))
      assert.equal(cues.length, { bill: 16, fare: 18, turn: 13, aapo: 13, reply: 20 }[slug])
      if (timeline) assert.deepEqual(edges, timeline)
      timeline = edges
    }
  })
}

test('Your Voice identifies its simulated input and keeps the two plays tied to the same reply', () => {
  const page = text('watch/reply/index.html')
  const intro = page.match(/<div class="intro">([\s\S]*?)<\/div>/)[1]
  const mr = fareLines('mr')
  assert.match(intro, /simulated microphone.*synthetic Marathi reply/i)
  assert.match(page, /No person was recorded or scored/)
  assert.match(page, /href="\.\.\/turn\/"/)
  assert.match(page, /href="\?t=24\.75#player"/)
  assert.ok(page.includes('<span lang="mr-Latn">' + mr.reply.roman + '</span>'))
  for (const start of ['0:25', '0:32']) {
    const replay = page.split('<h3>' + start + ' · ')[1].split('<h3>')[0]
    for (const line of [mr.full, mr.reply]) assert.ok(replay.includes(line.text))
  }
  assert.match(text('public/practice/your-voice.en.vtt'), /simulated mic[\s\S]*synthetic Marathi line/i)
  assert.match(text('public/practice/your-voice.mr.vtt'), /कृत्रिम माइक[\s\S]*कृत्रिम मराठी आवाज/)
})

test('local film routes preserve chapter queries, support seeking and only serve matching tracks', async t => {
  process.env.SARVAM_ENV_FILE = 'tests/absent.test.env'
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('SARVAM_') && key !== 'SARVAM_ENV_FILE') delete process.env[key]
  }
  const { createServer } = await import('../server/index.mjs')
  const server = createServer({ assetRoot: new URL('../public/', import.meta.url) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  for (const { slug, stem, start, lang } of films) {
    const path = '/watch/' + slug
    const query = '?t=' + start[2]
    const link = await fetch(base + path + query, { redirect: 'manual' })
    assert.equal(link.status, 308)
    assert.equal(link.headers.get('location'), path + '/' + query)
    for (const key of ['en', lang]) {
      const file = '/' + stem + '.' + key + '.vtt'
      const res = await fetch(base + file)
      assert.equal(res.headers.get('content-type'), 'text/vtt; charset=utf-8')
      assert.equal(await res.text(), text('public' + file))
    }
    const movie = await fetch(base + '/' + stem + '.mp4', { headers: { Range: 'bytes=16-31' } })
    assert.equal(movie.status, 206)
    assert.deepEqual(Buffer.from(await movie.arrayBuffer()), readFileSync('public/' + stem + '.mp4').subarray(16, 32))
    const other = lang === 'hi' ? 'mr' : 'hi'
    assert.equal((await fetch(base + '/' + stem + '.' + other + '.vtt')).status, 404)
  }
})
