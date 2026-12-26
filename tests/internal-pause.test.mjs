import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { measureStudyClip } from '../src/study-audio.js'
import { languages } from '../src/languages.js'
import { clipBytes, matchesLessonClip } from '../src/lesson-integrity.js'
import { fareBreaks, fareClips, measureInternalPause, previewInternalPause } from '../src/internal-pause.js'

// A sequence of [frames, signed amplitude]. Omitted amplitude is exact zero.
function wav(...parts) {
  const bytes = 2 * parts.reduce((n, [length]) => n + length, 0)
  const out = Buffer.alloc(44 + bytes)
  out.write('RIFF')
  out.writeUInt32LE(36 + bytes, 4)
  out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(1, 22)
  out.writeUInt32LE(22050, 24)
  out.writeUInt32LE(44100, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(bytes, 40)
  let i = 44
  for (const [length, sample = 0] of parts) {
    for (let j = 0; j < length; j++) i = out.writeInt16LE(sample, i)
  }
  return out.buffer
}

const voice = [25 * 221, -1200]

test('both excerpts retain the source samples and exclude longer edge padding from detection', () => {
  const source = wav([22050], voice, [11025], [6000, 3000], [22050])
  const original = source.slice(0)
  const { run, cutFrame, clauseStart, preview, clause } = previewInternalPause(source)
  const start = 22050 + voice[0]
  assert.deepEqual(run, { start, end: start + 11025, frames: 11025, ms: 500 })
  assert.equal(cutFrame, start + 7718)
  assert.equal(clauseStart, run.end - 2205)
  assert.equal(measureStudyClip(preview).frames, cutFrame)
  assert.equal(measureStudyClip(clause).frames, 2205 + 6000 + 22050)
  assert.deepEqual(preview.slice(44), original.slice(44, 44 + cutFrame * 2))
  assert.deepEqual(clause.slice(44), original.slice(44 + clauseStart * 2))
  assert.deepEqual(source, original)
})

test('350 ms rounds up to 7,718 frames and even a one-unit interruption splits a run', () => {
  assert.equal(previewInternalPause(wav(voice, [7717], voice)), null)
  assert.equal(previewInternalPause(wav(voice, [7718], voice)).run.frames, 7718)
  const split = wav(voice, [5000], [1, -1], [5000], voice)
  assert.equal(previewInternalPause(split), null)
  assert.equal(measureInternalPause(split).start, voice[0]) // First of two equal runs.
  assert.equal(measureInternalPause(wav(voice, [8000], voice, [9000], voice)).frames, 9000)
})

test('requires 20 full active windows on each side, even when the run covers a window edge', () => {
  const weak = [19 * 221, 900]
  assert.equal(measureInternalPause(wav(weak, [221, 327], [8500], voice)), null)
  assert.equal(measureInternalPause(wav([19 * 221 + 160, 1200], [8500], voice)), null)
  assert.equal(measureInternalPause(wav(voice, [8500], weak)), null)
  const enough = wav(weak, [221], [221, 328], [8500], voice)
  assert.equal(measureInternalPause(enough).frames, 8500)
  assert.equal(measureInternalPause(enough, 50), null)
  assert.equal(measureInternalPause(wav(voice, voice)), null)
  assert.throws(() => measureInternalPause(enough, 0))
})

test('invalid, silent and unsupported clips fail the shared PCM validation', () => {
  assert.throws(() => previewInternalPause(new ArrayBuffer(42)))
  assert.throws(() => previewInternalPause(wav([40000])))
  for (const offset of [0, 4, 20, 22, 24, 34, 40]) {
    const input = wav(voice, [9000], voice)
    new Uint8Array(input)[offset] ^= 1
    assert.throws(() => previewInternalPause(input))
  }
})

const filename = lang => 'auto-' + lang + '-1-line-street.wav'

test('all ten fare splits keep 100 ms for the clause and reserve a silence stop for five clips', () => {
  assert.deepEqual(Object.keys(fareBreaks).sort(), Object.keys(languages).sort())
  const long = []
  for (const [lang, { frames, start, end }] of Object.entries(fareBreaks)) {
    assert.equal(clipBytes('./voices/' + filename(lang)), 44 + frames * 2)
    const source = wav([start, 950], [end - start], [frames - end, -3100])
    const { run, cutFrame, clauseStart, preview, clause } = fareClips(source, lang)
    assert.ok(run.frames > 2205)
    assert.equal(cutFrame, Math.min(start + 7718, end))
    assert.equal(clauseStart, end - 2205)
    assert.equal(measureStudyClip(preview).frames, cutFrame)
    assert.equal(measureStudyClip(clause).frames, frames - clauseStart)
    if (run.frames >= 7718) {
      long.push(lang)
      assert.deepEqual(previewInternalPause(source).preview, preview)
    } else assert.equal(previewInternalPause(source), null)
  }
  assert.deepEqual(long.sort(), ['bn', 'hi', 'ml', 'mr', 'od'])
})

test('rejects a swapped language, changed duration or shifted pause even at the same byte count', () => {
  const { frames, start, end } = fareBreaks.mr
  const fixture = (shift, extra) => wav([start + shift, 900], [end - start], [frames - end - shift + extra, -900])
  for (const bad of ['hi', 'constructor', '__proto__', ['mr'], '', undefined]) {
    assert.throws(() => fareClips(fixture(0, 0), bad))
  }
  assert.throws(() => fareClips(fixture(0, 1), 'mr'))
  assert.throws(() => fareClips(fixture(1, 0), 'mr'))
})

// A source checkout contains four other WAVs. Exercise the actual fare audio
// when a site build or explicit offline inventory is available.
const folder = process.env.LESSON_VOICES_DIR || fileURLToPath(new URL('../dist-site/voices', import.meta.url))
if (process.env.LESSON_VOICES_DIR || existsSync(folder)) {
  test('all ten original WAV digests and all twenty excerpt sample ranges match', async () => {
    for (const lang of Object.keys(fareBreaks)) {
      const source = Uint8Array.from(readFileSync(join(folder, filename(lang)))).buffer
      const path = './voices/' + filename(lang)
      assert.equal(await matchesLessonClip(path, source), true, path)
      const { cutFrame, clauseStart, preview, clause } = fareClips(source, lang)
      assert.deepEqual(preview.slice(44), source.slice(44, 44 + cutFrame * 2))
      assert.deepEqual(clause.slice(44), source.slice(44 + clauseStart * 2))
      new Uint8Array(source)[44] ^= 1
      assert.equal(await matchesLessonClip(path, source), false, path)
    }
  })
}
