import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareReply } from '../src/private-reply.js'
import { measureStudyClip } from '../src/study-audio.js'

const rate = 22050, block = 221
// Synthetic signed samples with two distinct sections and a long inner pause.
function reply() {
  const x = new Float32Array(190 * block)
  for (let i = 40 * block; i < 150 * block; i++) {
    if (i < 70 * block || i >= 110 * block) x[i] = i % 2 ? 0.25 : -0.125
  }
  return x
}
const rejected = (channels, reason, hz = rate) =>
  assert.deepEqual(prepareReply(channels, hz), { ok: false, reason })

test('only short, finite, synchronised mono or stereo at the mixer rate is eligible', () => {
  const x = reply()
  for (const bad of [null, [], [x, x, x], [x, x.subarray(1)], [new Int16Array(10000)]]) rejected(bad, 'format')
  for (const hz of [0, 16000, '22050', 44100, 48000]) rejected([x], 'format', hz)
  for (const length of [0, 1000, rate * 9]) rejected([new Float32Array(length)], 'duration')
  for (const value of [NaN, Infinity, -Infinity]) { x[17] = value; rejected([x], 'format') }
})

test('silence, short activity, abrupt edges, isolated clicks and a weak lead-in can be retried', () => {
  rejected([new Float32Array(rate)], 'quiet')
  rejected([new Float32Array(rate).fill(0.2, 10 * block, 21 * block)], 'quiet')
  rejected([reply().subarray(40 * block)], 'edge')
  rejected([reply().subarray(0, 150 * block)], 'edge')
  const click = reply()
  click[3 * block] = 0.5
  rejected([click], 'uncertain')
  rejected([reply().fill(0.005, 5 * block, 40 * block)], 'uncertain')
  rejected([reply().fill(0.003, 0, 20 * block)], 'uncertain')
})

test('each channel is checked for overload, repeated rails and destructive cancellation', () => {
  const x = reply()
  rejected([x, x.map(value => -value)], 'cancellation')
  rejected([x, reply().fill(1.06, 9900, 9901)], 'overload')
  rejected([reply().fill(-1.06, 9900, 9901)], 'overload')
  rejected([x, reply().fill(-1, 9900, 9903)], 'clipped')
  const isolated = prepareReply([reply().fill(-1, 9900, 9901)], rate)
  assert.equal(isolated.ok, true)
  assert.equal(isolated.peaks, 1)
  assert.equal(isolated.gain, 1)
  isolated.dispose()
})

test('two isolated decoder excursions use one gain throughout, sustained or frequent rails fail', () => {
  const x = reply()
  x[9900] = 1.0161175727844238
  x[25000] = -1.013
  const gain = .999 / x[9900]
  for (const channels of [[x], [x, x]]) {
    const take = prepareReply(channels, rate)
    assert.equal(take.ok, true)
    assert.equal(take.gain, gain)
    assert.equal(take.peaks, 2 * channels.length)
    const pcm = new DataView(take.bytes, 44)
    for (let i = 0; i < pcm.byteLength / 2; i++) {
      assert.equal(pcm.getInt16(i * 2, true), Math.round(x[i + take.removedStart] * gain * 32768))
    }
    take.dispose()
  }
  rejected([reply().fill(-1.005, 9900, 9903)], 'clipped')
  const repeated = reply()
  for (let i = 0; i < 9; i++) repeated[9900 + 10 * i] = 1.01
  rejected([repeated], 'clipped')
})

test('both edges retain twelve windows, every inner frame and the original analysis grid', () => {
  const left = reply(), right = left.map(value => value / 2)
  const before = left.slice()
  const take = prepareReply([left, right], rate)
  assert.equal(take.ok, true)
  const parsed = measureStudyClip(take.bytes)
  assert.deepEqual([take.removedStart, take.removedEnd], [28 * block, 28 * block])
  assert.equal(parsed.activeStart, 12 * block)
  assert.equal(parsed.frames - parsed.activeEnd, 12 * block)
  assert.equal(parsed.activeStart, take.onset)
  assert.equal(parsed.activeEnd, take.activeEnd)
  const pcm = new DataView(take.bytes, 44)
  for (let i = 0; i < parsed.frames; i++) {
    const j = i + take.removedStart
    assert.equal(pcm.getInt16(i * 2, true), (left[j] + right[j]) * 16384)
  }
  take.dispose()
  take.dispose()
  assert.ok(take.disposed && new Uint8Array(take.bytes).every(n => n === 0))
  assert.deepEqual(left, before)
})

test('low-level activity in the proposed trailing cut keeps the whole tail', () => {
  const tail = reply().fill(0.003, 168 * block)
  const take = prepareReply([tail], rate)
  assert.equal(take.ok, true)
  assert.equal(take.removedEnd, 0)
  const bytes = new DataView(take.bytes)
  assert.equal(bytes.getInt16(bytes.byteLength - 2, true), Math.round(0.003 * 32768))
  take.dispose()
})
