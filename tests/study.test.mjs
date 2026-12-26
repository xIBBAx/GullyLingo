import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import study from '../src/field-study.json' with { type: 'json' }
import index from '../src/study-index.json' with { type: 'json' }
import { measureStudyClip, questionId, studyPath, withReply } from '../src/study-audio.js'
import { getSceneRows } from '../src/scenes.js'
import { duration } from '../server/benchmark.mjs'

function load(path) {
  const bytes = readFileSync('public/' + path)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}
const sha = buffer => createHash('sha256').update(new Uint8Array(buffer)).digest('hex')
const reply = code => load('voices/' + code + '-1-model-clear.wav')
const questions = study.prosodySweep.flatMap(group => group.runs.map(run => ({
  ...run, code: group.code, prompt: group.prompt, id: questionId(group.code, run)
})))
const samples = study.pairs.flatMap(pair => ['native', 'codemix'].map(kind => ({
  ...pair[kind], id: pair.code + '-' + kind
})))

test('all 44 synthetic recordings match the study, the browser and the independent server measurement', () => {
  const clips = [...questions, ...samples]
  assert.equal(clips.length, 44)
  assert.equal(new Set(clips.map(c => c.id)).size, 44)
  const hashes = new Set()
  const changes = []
  for (const row of clips) {
    const buffer = load(studyPath(row.id))
    const timing = measureStudyClip(buffer)
    hashes.add(sha(buffer))
    assert.equal(sha(buffer), index[row.id].sha256)
    const { clipMs, spanMs, paddingMs } = timing
    assert.deepEqual({ clipMs, spanMs, paddingMs }, {
      clipMs: row.clipMs, spanMs: row.spanMs, paddingMs: row.paddingMs
    })
    assert.deepEqual(duration(Buffer.from(buffer)), { rateHz: 22050, clipMs, spanMs })
    assert.equal(timing.skippedMs, index[row.id].skippedMs)
    if (timing.skippedMs) {
      assert.ok(row.prompt, 'no shortened long sentences')
      changes.push(timing.skippedMs)
    }
  }
  assert.equal(hashes.size, 44)
  assert.equal(changes.length, 9)
  assert.equal(changes.reduce((a, b) => a + b), 6657)
})

test('every replay keeps the speech, internal pauses and the entire response byte for byte', () => {
  for (const q of questions) {
    const original = load(studyPath(q.id))
    const response = reply(q.code)
    assert.equal(getSceneRows('chai', q.code)[1].line, q.prompt)
    const { start, end, frames, skippedMs } = measureStudyClip(original)
    const full = withReply(original, response)
    const short = withReply(original, response, true)
    assert.equal((full.byteLength - short.byteLength) / 2, start + frames - end)
    assert.equal(Math.round((full.byteLength - short.byteLength) * 500 / 22050), skippedMs)
    assert.deepEqual(new Uint8Array(full, 44, frames * 2), new Uint8Array(original, 44))
    assert.deepEqual(new Uint8Array(short, 44, (end - start) * 2),
      new Uint8Array(original, 44 + start * 2, (end - start) * 2))
    for (const clip of [full, short]) {
      assert.deepEqual(new Uint8Array(clip, clip.byteLength - response.byteLength + 44), new Uint8Array(response, 44))
      assert.equal(new DataView(clip).getUint32(4, true), clip.byteLength - 8)
      assert.equal(new DataView(clip).getUint32(40, true), clip.byteLength - 44)
    }
    assert.equal(sha(original), index[q.id].sha256)
    assert.equal(sha(response), index[q.code + '-reply'].sha256)
    if (!skippedMs) assert.equal(sha(full), sha(short))
  }
})

test('Hindi and Malayalam expose different quiet edges, including leading silence', () => {
  const hi = measureStudyClip(load(studyPath('hi-p100-t65')))
  assert.deepEqual([hi.leadingMs, hi.spanMs, hi.trailingMs, hi.skippedMs], [20, 992, 1366, 1246])
  assert.equal(hi.start, 0)
  const ml = measureStudyClip(load(studyPath('ml-p85-t0')))
  assert.deepEqual([ml.leadingMs, ml.trailingMs, ml.skippedMs], [611, 154, 491])
  assert.equal(ml.end, ml.frames)
})

test('a quiet but distinct peak protects the whole edge, and silence within a question stays intact', () => {
  const buffer = load(studyPath('hi-p100-t65'))
  const before = measureStudyClip(buffer)
  assert.ok(before.skippedMs > 0)
  new DataView(buffer).setInt16(buffer.byteLength - 4, 170, true)
  const after = measureStudyClip(buffer)
  assert.equal(before.spanMs, after.spanMs)
  assert.equal(after.skippedMs, 0)
  const middle = load(studyPath('hi-p100-t65'))
  const samples = new Int16Array(middle, 44)
  samples.fill(0, 3300, 16000)
  const test = withReply(middle, reply('hi'), true)
  assert.ok(new Int16Array(test, 44).slice(3300, 16000).every(n => n === 0))
})

test('missing speech, untrusted WAV layouts, truncated payloads and mixed sample rates fail closed', () => {
  const buffer = load(studyPath('hi-p100-t65'))
  const empty = buffer.slice(0)
  new Uint8Array(empty, 44).fill(0)
  assert.throws(() => measureStudyClip(empty), /No measurable speech/)
  for (const invalid of [buffer.slice(0, 40), buffer.slice(0, -1), buffer.slice(0, -2)]) {
    assert.throws(() => measureStudyClip(invalid))
  }
  for (const offset of [0, 4, 8, 12, 16, 20, 22, 24, 28, 32, 34, 36, 40]) {
    const invalid = buffer.slice(0)
    new Uint8Array(invalid)[offset] ^= 1
    assert.throws(() => measureStudyClip(invalid))
    assert.throws(() => withReply(buffer, invalid))
  }
})
