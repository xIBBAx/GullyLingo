import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { farePrice, priceClip } from '../src/fare-price.js'
import { getLesson } from '../src/lesson.js'
import { clipBytes, matchesLessonClip } from '../src/lesson-integrity.js'
import { POCKET_CITIES, clipFileFor } from '../src/pocket-packs.js'
import { measureStudyClip } from '../src/study-audio.js'

const frame = ms => Math.round(ms * 22050 / 1000)
const offers = POCKET_CITIES.flatMap(({ lang }) => [0, 1].map(step => ({
  lang, step, path: clipFileFor('auto', lang, step, 'line-street')
})))

test('all 20 cues match complete native and Latin words in the corresponding Street line', () => {
  assert.equal(new Set(offers.map(o => o.path)).size, 20)
  for (const { lang, step, path } of offers) {
    const { line, latin } = getLesson(lang, 'auto')[step]
    const cue = farePrice(lang, step)
    for (const [sentence, phrase] of [[line, cue.native], [latin, cue.latin]]) {
      const parts = sentence.split(phrase)
      assert.equal(parts.length, 2, path)
      assert.match(parts[0], /\s$/u)
      assert.match(parts[1], /^[\s।.]/u)
    }
    assert.ok(cue.from >= 0 && cue.to > cue.from && frame(cue.to) * 2 + 44 <= clipBytes(path), path)
  }
  assert.equal(farePrice('kn', 1).latin, 'ippattu extra')
  assert.equal(farePrice('te', 1).latin, 'iravai rupaayalu extra')
  assert.equal(farePrice('ml', 0).latin, 'noottambathu roopayaakum')
  for (const lang of ['__proto__', 'constructor', 'en', null]) assert.throws(() => farePrice(lang, 0), RangeError)
  for (const step of [2, -1, '0', null]) assert.throws(() => farePrice('hi', step), RangeError)
})

// One second of alternating signed samples, independent of packaged recordings.
function fixture() {
  const wav = Buffer.alloc(44 + 22050 * 2)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(22050, 24)
  wav.writeUInt32LE(44100, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(wav.length - 44, 40)
  for (let i = 0; i < 22050; i++) wav.writeInt16LE(i % 2 ? -13000 : 9000, 44 + i * 2)
  return wav.buffer
}

function verifyCut(source, cue) {
  const before = source.slice(0)
  const output = priceClip(source, cue)
  assert.deepEqual(source, before)
  const { frames } = measureStudyClip(output)
  const first = frame(cue.from)
  assert.equal(frames, frame(cue.to) - first)
  const original = new DataView(source, 44)
  const cut = new DataView(output, 44)
  for (let i = 0; i < frames; i++) {
    const gain = Math.min(1, i / frame(14), (frames - 1 - i) / frame(22))
    const expected = Math.round(original.getInt16(2 * (first + i), true) * gain)
    assert.equal(cut.getInt16(i * 2, true), expected || 0)
  }
}

test('a canonical WAV contains only the chosen frames with linear 14 ms and 22 ms fades', () => {
  verifyCut(fixture(), { from: 117, to: 680 })
})

test('malformed WAVs and invalid or overlapping fade bounds are rejected', () => {
  const wav = fixture()
  for (const [from, to] of [[-1, 75], [300, 200], [0, 35], [200, 1001], [NaN, 300], [10, '500']]) {
    assert.throws(() => priceClip(wav, { from, to }), RangeError)
  }
  for (const [offset, value] of [[0, 0], [20, 3], [22, 2], [24, 48000], [34, 8], [40, 0]]) {
    const bad = wav.slice(0)
    new DataView(bad).setUint16(offset, value, true)
    assert.throws(() => priceClip(bad, { from: 0, to: 500 }))
  }
})

const voices = process.env.LESSON_VOICES_DIR || fileURLToPath(new URL('../dist-site/voices', import.meta.url))
test('all 20 packaged Street phrases preserve the exact verified source samples between fades', {
  skip: !process.env.LESSON_VOICES_DIR && !existsSync(voices) && 'Packaged voices are unavailable'
}, async () => {
  for (const { lang, step, path } of offers) {
    const wav = Uint8Array.from(readFileSync(join(voices, path.slice('./voices/'.length)))).buffer
    assert.equal(await matchesLessonClip(path, wav), true, path)
    verifyCut(wav, farePrice(lang, step))
  }
})
