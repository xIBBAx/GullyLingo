// Run after packaging, or pass a directory of released WAVs. This is offline.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { matchesLessonClip } from '../src/lesson-integrity.js'
import { fareLines } from '../src/fare-round.js'
import { fareBreaks } from '../src/internal-pause.js'
import { measureStudyClip } from '../src/study-audio.js'
import { compareTurns, listeningTurn, markTurn, renderTurn } from '../src/turn-audio.js'

const folder = process.argv[2] ?? 'dist-site/voices'
const rate = 22050
const pcm = data => Buffer.from(data, 44)
const frames = data => (data.byteLength - 44) / 2
async function load(path) {
  const source = Uint8Array.from(readFileSync(join(folder, basename(path)))).buffer
  assert.ok(await matchesLessonClip(path, source), 'Recording changed at ' + path)
  return source
}

const report = []
for (const [lang, { start, end }] of Object.entries(fareBreaks)) {
  const lines = fareLines(lang)
  const driver = await load(lines.driver)
  const answer = await load(lines.learner)
  const first = measureStudyClip(answer).activeStart
  const last = measureStudyClip(driver).activeEnd
  const prompt = listeningTurn(driver, lang)
  assert.deepEqual(pcm(prompt.bytes).subarray(0, pcm(driver).length), pcm(driver))
  assert.ok(pcm(prompt.bytes).subarray(pcm(driver).length).every(n => n === 0))
  assert.equal(prompt.timing.end, last)
  const pair = compareTurns(driver, answer, lang)
  const pause = Math.round((start + end) / 2)
  const after = last + Math.round(350 * rate / 1000)
  const split = Math.round(pair.next * rate)
  const taps = [0, pause, end, last - 2205, last, after, last + 2 * rate]
  const track = pcm(pair.bytes)
  for (const frame of taps) {
    const tap = markTurn(prompt.timing, frame / rate)
    assert.equal(tap.frame, frame)
    const result = renderTurn(driver, answer, lang, tap.frame)
    const q = Math.max(0, first - frame)
    const a = Math.max(0, frame - first)
    assert.equal(result.replyAt, q + frame)
    assert.equal(result.questionEnd, q + last)
    // Rebuild from two independent sample arrays and check every byte. This
    // catches clipped leading or trailing audio and a single shifted sample.
    const sums = new Int32Array(Math.max(q + frames(driver), a + frames(answer)))
    for (const [clip, offset] of [[pcm(driver), q], [pcm(answer), a]]) {
      for (let j = 0; j < clip.length; j += 2) sums[offset + j / 2] += clip.readInt16LE(j)
    }
    const expected = Buffer.alloc(sums.length * 2)
    for (let j = 0; j < sums.length; j++) expected.writeInt16LE(Math.trunc(sums[j] / 2), j * 2)
    assert.ok(expected.equals(pcm(result.bytes)), 'Incorrect mix for ' + lang + ' at frame ' + frame)
    if (frame === pause) assert.ok(expected.equals(track.subarray(0, 2 * (split - rate))))
    if (frame === after) assert.ok(expected.equals(track.subarray(2 * split)))
  }
  assert.ok(track.subarray((split - rate) * 2, split * 2).every(n => n === 0))
  report.push({ lang, taps: taps.length, pause, last, after, frames: frames(pair.bytes) })
}
assert.equal(report.length, 10)
console.log(JSON.stringify({ sourceRecordings: 2 * report.length, mixedReplies: report.reduce((n, x) => n + x.taps, 0), comparisons: report }, null, 2))
