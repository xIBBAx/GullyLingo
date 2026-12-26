import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { measureStudyClip, practiceExchange } from '../src/study-audio.js'
import { getPocketPack, POCKET_CITIES } from '../src/pocket-packs.js'
import report from '../docs/lesson-timing.json' with { type: 'json' }

function load(file) {
  const b = readFileSync('public/' + file)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const q = load('practice/study/hi-p100-t65.wav')
const a = load('voices/hi-1-model-clear.wav')

test('the timing report describes the same 60 offline exchanges and no other source', () => {
  const expected = POCKET_CITIES.flatMap(c => getPocketPack(c.id).phrases.map(p =>
    [c.id, p.vendorClip, p.modelClip]))
  assert.deepEqual(report.pairs.map(p => [p.city, p.prompt, p.reply]), expected)
  const gaps = report.pairs.map(p => p.recordedMs)
  assert.equal(gaps.length, 60)
  assert.equal(new Set(expected.flatMap(p => p.slice(1))).size, 120)
  assert.equal(Math.min(...gaps), 84)
  assert.equal(Math.max(...gaps), 1412)
  assert.equal(gaps.filter(g => g > 350).length, 12)
  assert.equal(report.edges.length, 27)
  assert.equal(report.summary.verifiedReplays, 180)
})

test('each selectable time separates the source speech spans to the nearest sample', () => {
  const before = [q.slice(0), a.slice(0)]
  const prompt = measureStudyClip(q)
  const reply = measureStudyClip(a)
  for (const ms of [350, 2000, 5000]) {
    const mix = practiceExchange(q, a, ms)
    const first = prompt.frames - mix.trimEnd
    const second = first + mix.insert
    assert.equal(mix.gapMs, ms)
    assert.equal(mix.recordedMs, Math.round((prompt.frames - prompt.activeEnd + reply.activeStart) * 1000 / 22050))
    assert.ok(Math.abs((mix.replyAt - mix.questionEnd) * 1000 - ms) <= 500 / 22050 + 1e-9)
    assert.equal(Math.round(mix.replyAt * 22050), second + reply.activeStart - mix.trimStart)
    assert.equal(Math.round(mix.questionEnd * 22050), prompt.activeEnd)
    assert.ok(first >= prompt.end && mix.trimStart <= reply.start)
    assert.deepEqual(new Uint8Array(mix.audio, 44, first * 2), new Uint8Array(q, 44, first * 2))
    assert.ok(new Uint8Array(mix.audio, 44 + first * 2, mix.insert * 2).every(x => x === 0))
    assert.deepEqual(new Uint8Array(mix.audio, 44 + second * 2), new Uint8Array(a, 44 + mix.trimStart * 2))
    assert.equal(new DataView(mix.audio).getUint32(4, true) + 8, mix.audio.byteLength)
    assert.equal(mix.trimEnd > 0, ms === 350)
    assert.equal(mix.insert > 0, ms > 350)
  }
  assert.deepEqual([q, a], before)
})

test('a short request can use quiet lead-in on the reply without losing any of its words', () => {
  const early = load('practice/study/ml-p85-t0.wav')
  const b = measureStudyClip(early)
  const exchange = practiceExchange(q, early, 350)
  assert.ok(exchange.trimStart > 0 && exchange.trimStart <= b.start)
  assert.equal(exchange.trimEnd, measureStudyClip(q).frames - measureStudyClip(q).end)
  assert.equal(exchange.gapMs, 350)
  const bytes = (b.frames - exchange.trimStart) * 2
  assert.deepEqual(new Uint8Array(exchange.audio, exchange.audio.byteLength - bytes),
    new Uint8Array(early, 44 + exchange.trimStart * 2))
})

test('a faint peak below the activity threshold still vetoes shortening', () => {
  const quiet = q.slice(0)
  // A single peak of −44 dBFS is too quiet to start an active 10 ms window.
  new DataView(quiet).setInt16(quiet.byteLength - 64, 208, true)
  const res = practiceExchange(quiet, a, 350)
  assert.equal(res.trimEnd, 0)
  assert.ok(res.gapMs > 350)
  assert.equal(Math.round((res.replyAt - res.questionEnd) * 1000), res.gapMs)
  assert.deepEqual(new Uint8Array(res.audio, 44, quiet.byteLength - 44), new Uint8Array(quiet, 44))
})

test('the practice mixer rejects malformed, unbounded or unsupported requests before playback', () => {
  for (const pause of [-1, 0, 4999, 10 ** 8, Infinity, NaN, '350']) {
    assert.throws(() => practiceExchange(q, a, pause), /Unknown practice pause/)
  }
  const wrongRate = a.slice(0)
  new DataView(wrongRate).setUint32(24, 16000, true)
  const empty = a.slice(0)
  new Uint8Array(empty, 44).fill(0)
  for (const bad of [new ArrayBuffer(0), q.slice(0, -1), wrongRate, empty]) {
    assert.throws(() => practiceExchange(bad, a, 350))
    assert.throws(() => practiceExchange(q, bad, 2000))
  }
})
