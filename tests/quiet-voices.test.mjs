import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { MOHAN, quietLanguage, quietPair } from '../src/quiet-voices.js'
import { measureStudyClip } from '../src/study-audio.js'
import { analyzeWavBuffer } from '../src/waveform.js'
import { languages } from '../src/languages.js'

const read = path => {
  const bytes = readFileSync('public/' + path)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
}
const index = JSON.parse(readFileSync('src/study-index.json', 'utf8'))
const study = read('practice/study/' + MOHAN.id + '.wav')

test('the silence drawn after Mohan is the silence in his recording', () => {
  assert.equal(createHash('sha256').update(new Uint8Array(study)).digest('hex'), JSON.stringify(index).match(new RegExp('"' + MOHAN.id + '":\\{"sha256":"(\\w+)"'))[1])
  const clip = measureStudyClip(study)
  assert.equal(clip.frames, MOHAN.frames)
  assert.equal(clip.activeEnd, MOHAN.quiet)
  assert.equal(quietPair('hi').mohan.pauseMs, clip.trailingMs)
  // Nothing after that point is loud enough to be another word.
  const { peaks } = analyzeWavBuffer(study)
  const n = MOHAN.bars.length
  const drawn = MOHAN.bars.map((_, i) => {
    const from = Math.floor(i * peaks.length / n)
    const to = Math.max(from + 1, Math.floor((i + 1) * peaks.length / n))
    return Math.max(5, Math.min(99, Math.round(Math.max(...peaks.slice(from, to)) * 100)))
  })
  assert.deepEqual(MOHAN.bars, drawn)
  assert.ok(MOHAN.bars.slice(13).every(height => height === 5))
})

test('the longer silence is always the one that ended', () => {
  for (const lang of Object.keys(languages)) {
    const pair = quietPair(lang)
    assert.equal(pair.lang, quietLanguage(lang))
    assert.ok(pair.mohan.pauseMs > 2 * pair.ravi.pauseMs, lang)
    // The question only works if Ravi's pause could pass for an ending.
    assert.ok(pair.ravi.pauseMs >= 350, lang)
    assert.ok(pair.ravi.bars.some(bar => bar.part === 'after'), lang)
    assert.ok(!pair.mohan.bars.some(bar => bar.part === 'after'))
    // Both rows share one time scale, so neither can be wider than its row.
    assert.ok(pair.mohan.seconds <= pair.seconds, lang)
  }
  assert.deepEqual(Object.keys(languages).filter(lang => quietLanguage(lang) === lang).sort(), ['bn', 'hi', 'ml', 'mr', 'od'])
})
