import test from 'node:test'
import assert from 'node:assert/strict'
import { compareTurns, heardFullTurn, listeningTurn, markTurn, renderTurn, turnSeconds } from '../src/turn-audio.js'
import { fareBreaks } from '../src/internal-pause.js'
import { measureStudyClip } from '../src/study-audio.js'
import { timerOutcomes } from '../src/turn-cutoff.js'
import table from '../src/turn-cutoff.json' with { type: 'json' }

// Known full-scale PCM with one exact zero run. The clip lengths and pause
// coordinates match the logical structure of the released fare recordings.
function fixture(frames, start, end) {
  const data = Buffer.alloc(44 + frames * 2)
  data.write('RIFF')
  data.writeUInt32LE(data.length - 8, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(22050, 24)
  data.writeUInt32LE(44100, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(frames * 2, 40)
  for (let i = 0; i < frames; i++) {
    if (i < start || i >= end) data.writeInt16LE(i % 2 === 0 ? 32767 : -32768, 44 + i * 2)
  }
  return Uint8Array.from(data).buffer
}
const samples = bytes => new Int16Array(bytes, 44)
const { frames, start, end } = fareBreaks.mr
const driver = fixture(frames, start, end)
const reply = fixture(58000, 0, 663)

test('a listening turn retains every sample and gives two seconds after the last active frame', () => {
  const { bytes, timing } = listeningTurn(driver, 'mr')
  assert.equal(timing.length, timing.end + 44100)
  assert.deepEqual(samples(bytes).subarray(0, frames), samples(driver))
  assert.ok(samples(bytes).subarray(frames).every(x => x === 0))
  assert.equal(measureStudyClip(bytes).frames, timing.length)
  assert.throws(() => listeningTurn(driver, 'kn'))
  assert.throws(() => listeningTurn(driver, 'constructor'))
  assert.throws(() => listeningTurn(driver.slice(1), 'mr'))
})

test('marking a reply waits for the original tail while measuring from the last active window', () => {
  const softTail = driver.slice(0)
  samples(softTail).fill(52, frames - 3307)
  const { bytes, timing } = listeningTurn(softTail, 'mr')
  assert.equal(timing.sourceFrames, frames)
  assert.ok(timing.end < frames - 2900)
  assert.equal(samples(bytes)[frames - 1], 52)
  assert.equal(markTurn(timing, turnSeconds(timing.end)).offsetMs, 0)
  assert.equal(markTurn(timing, turnSeconds(timing.length)).offsetMs, 2000)
  assert.equal(heardFullTurn(timing, turnSeconds(timing.end)), false)
  assert.equal(heardFullTurn(timing, turnSeconds(frames - 0.25)), false)
  assert.equal(heardFullTurn(timing, turnSeconds(frames)), true)
  assert.equal(heardFullTurn(timing, turnSeconds(timing.length)), true)
})

test('tap positions refer to playback time, with a 120 ms window around the end', () => {
  const { timing } = listeningTurn(driver, 'mr')
  const mark = frame => markTurn(timing, turnSeconds(frame))
  for (const [frame, phase] of [
    [0, 'opening'], [start, 'opening'], [end - 1, 'opening'], [end, 'price'],
    [timing.end - 2647, 'price'], [timing.end - 2646, 'edge'], [timing.end, 'edge'],
    [timing.end + 2646, 'edge'], [timing.end + 2647, 'after'], [timing.length, 'after']
  ]) {
    const point = mark(frame)
    assert.equal(point.frame, frame)
    assert.equal(point.phase, phase)
  }
  assert.equal(mark(timing.end - 22050).offsetMs, -1000)
  assert.equal(mark(timing.length).offsetMs, 2000)
  for (const bad of [null, -0.1, NaN, Infinity, '0', turnSeconds(timing.length + 1)]) {
    assert.throws(() => markTurn(timing, bad))
  }
})

test('early, overlapping and late answers retain both voices at a constant gain without wraparound', () => {
  const { timing } = listeningTurn(driver, 'mr')
  const answer = measureStudyClip(reply)
  const q = samples(driver), a = samples(reply)
  for (const frame of [0, 1, 662, 663, start, end, timing.end, timing.length]) {
    const mix = renderTurn(driver, reply, 'mr', frame)
    assert.equal(mix.replyAt - mix.driverStart, frame)
    assert.equal(mix.replyAt - mix.replyStart, answer.activeStart)
    assert.equal(mix.questionEnd - mix.driverStart, timing.end)
    assert.equal(Math.min(mix.driverStart, mix.replyStart), 0)
    const heard = samples(mix.bytes)
    assert.equal(heard.length, Math.max(mix.driverStart + q.length, mix.replyStart + a.length))
    for (let i = 0; i < heard.length; i++) {
      const sum = (q[i - mix.driverStart] ?? 0) + (a[i - mix.replyStart] ?? 0)
      assert.equal(heard[i], Math.trunc(sum / 2) || 0)
    }
  }
  for (const bad of [-1, null, '0', 0.8, Infinity, NaN, timing.length + 1]) {
    assert.throws(() => renderTurn(driver, reply, 'mr', bad))
  }
  assert.throws(() => renderTurn(driver, new ArrayBuffer(0), 'mr', 'after'))
})

test('the one-click comparison contains the exact two individual replays with one second between them', () => {
  const a = renderTurn(driver, reply, 'mr', 'pause')
  const b = renderTurn(driver, reply, 'mr', 'after')
  assert.equal(a.replyAt - a.driverStart, Math.round((start + end) / 2))
  assert.equal(b.replyAt - b.questionEnd, 7718)
  const pair = compareTurns(driver, reply, 'mr')
  const offset = Math.round(pair.next * 22050)
  assert.equal(offset, samples(a.bytes).length + 22050)
  assert.equal(pair.firstEnd, turnSeconds(a.questionEnd))
  assert.equal(pair.secondEnd, turnSeconds(b.questionEnd + offset))
  const both = samples(pair.bytes)
  assert.deepEqual(both.slice(0, offset - 22050), samples(a.bytes))
  assert.ok(both.slice(offset - 22050, offset).every(x => x === 0))
  assert.deepEqual(both.slice(offset), samples(b.bytes))
})

test('the timer gives every pair exactly one outcome, including when both pauses qualify', () => {
  const rows = Object.values(table)
  const totals = [[100,37,23,0],[180,34,26,0],[250,32,19,9],[300,26,6,28],[350,23,0,37],[500,2,0,58]]
  for (const [ms, early, atTurn, neither] of totals) {
    assert.deepEqual(timerOutcomes(rows, ms), { early, atTurn, neither })
    assert.equal(early + atTurn + neither, rows.length)
  }
  assert.deepEqual(timerOutcomes([{ inside20: 4410, junction: 4410 }], 200), { early: 1, atTurn: 0, neither: 0 })
  for (const ms of [0, -1, 1.1, '180', null]) assert.throws(() => timerOutcomes(rows, ms))
})
