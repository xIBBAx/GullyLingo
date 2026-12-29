import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const root = 'https://gullylingo.ibrahimsultan.com/'
const url = root + 'watch/pune/'
const page = readFileSync('watch/pune/index.html', 'utf8')
const media = 'practice/tea-in-pune'
const names = ['Save Pune and reopen offline', 'Order a small tea', 'Ask for less sugar', 'Ask the price', 'Show the seller']
const starts = [0, 8.042, 15, 23.542, 31.583]
const { '@graph': graph } = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])
const movie = graph.find(x => x['@type'] === 'VideoObject')

test('Pune is an optional portrait player with a local poster, download and practice links', () => {
  assert.equal(page.match(/<video\b/g)?.length, 1)
  assert.match(page, /controls playsinline preload="none" width="1080" height="1920"/)
  assert.doesNotMatch(page, /autoplay|as="video"|\u2014/i)
  assert.match(page, /<script type="module" src="\.\.\/watch\.js"><\/script>/)
  assert.ok(page.includes('poster="/' + media + '.jpg"'))
  assert.ok(page.includes('<source src="/' + media + '.mp4" type="video/mp4">'))
  assert.ok(page.includes('href="../../' + media + '.mp4" download'))
  assert.ok(page.includes('href="../../?scene=pocket&amp;city=pune&amp;practice=reply&amp;hints=hi"'))
  assert.ok(page.includes('href="../">Original film</a>'))
  assert.ok(page.includes('href="../../">Play Gully Lingo</a>'))
  const bytes = readFileSync('public/' + media + '.mp4')
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'c6a612e848ae9dd7f6949b20caf1ba55976afd371d66abc8ad8aef9409f844be')
  assert.ok(bytes.indexOf('moov') > 0 && bytes.indexOf('moov') < bytes.indexOf('mdat'))
  const poster = readFileSync('public/' + media + '.jpg')
  assert.equal(poster.readUInt16BE(), 0xffd8)
  assert.ok(poster.length < 150000)
})

test('the five chapter links and no-script timestamps follow the same timeline as VideoObject', () => {
  assert.ok(page.includes('<link rel="canonical" href="' + url + '">'))
  assert.ok(page.includes('property="og:url" content="' + url + '"'))
  assert.equal(movie.url, url)
  assert.equal(movie['@id'], graph.find(x => x['@type'] === 'WebPage').mainEntity['@id'])
  assert.equal(movie.contentUrl, root + media + '.mp4')
  assert.equal(movie.thumbnailUrl, root + media + '.jpg')
  assert.equal(movie.duration, 'PT39S')
  assert.deepEqual(movie.hasPart.map(c => c.name), names)
  assert.deepEqual(movie.hasPart.map(c => c.startOffset), starts)
  const buttons = [...page.matchAll(/<button\b[^>]*hidden data-start="([^"]+)">([\s\S]*?)<\/button>/g)]
  assert.equal(buttons.length, starts.length)
  for (const [i, part] of movie.hasPart.entries()) {
    const start = starts[i]
    const time = '0:' + String(Math.round(start)).padStart(2, '0')
    assert.equal(part.url, url + '?t=' + start)
    assert.equal(part.endOffset, starts[i + 1] ?? 39)
    assert.equal(buttons[i][1], String(start))
    assert.equal(buttons[i][2].replace(/<[^>]*>/g, ''), names[i] + ' ' + time)
    assert.ok(page.includes('<noscript>' + names[i] + ' · ' + time + '</noscript>'))
    assert.ok(page.includes('<h3>' + time + ' · ' + names[i] + '</h3>'))
  }
})

test('all three caption tracks match the 24 fps cut and the bilingual transcript', () => {
  const script = page.match(/<details id="transcript">([\s\S]+?)<\/details>/)[1]
  const timings = [0, 66, 127, 193, 252, 300, 360, 420, 455, 503, 565, 620, 663, 711, 758, 814, 879, 936]
    .map(frame => Math.round(frame * 1000 / 24))
  const ms = stamp => Math.round(stamp.split(':').reduce((n, x) => n * 60 + Number(x), 0) * 1000)
  const captions = {}
  assert.equal(page.match(/<track kind="captions"/g)?.length, 3)
  for (const lang of ['en', 'hi', 'mr']) {
    const file = media + '.' + lang + '.vtt'
    assert.ok(page.includes('src="/' + file + '" srclang="' + lang + '"'))
    const [header, ...cues] = readFileSync('public/' + file, 'utf8').trim().split(/\r?\n\r?\n/)
    assert.equal(header, 'WEBVTT')
    assert.equal(cues.length, 17)
    captions[lang] = cues.map((cue, i) => {
      const [id, row, ...lines] = cue.split(/\r?\n/)
      const [start, end] = row.split(' --> ').map(x => ms(x.split(' ')[0]))
      assert.equal(Number(id), i + 1)
      assert.deepEqual([start, end], timings.slice(i, i + 2))
      assert.ok(lines.length >= 1 && lines.length <= 2 && lines.every(x => x.trim()))
      return lines.at(-1)
    })
  }
  const spoken = [...script.matchAll(/<span lang="(mr|hi)">([^<]+)<\/span> \(<span lang="([^"]+)">([^<]+)<\/span>\)/g)]
  const cueIds = [1, 4, 6, 7, 8, 10, 11, 12, 14, 16]
  assert.equal(spoken.length, cueIds.length)
  for (const [i, [, lang, native, romanLang, roman]] of spoken.entries()) {
    assert.equal(native, captions[lang][cueIds[i] - 1])
    assert.equal(romanLang, lang + '-Latn')
    assert.match(roman, /[A-Za-z]/)
  }
})
