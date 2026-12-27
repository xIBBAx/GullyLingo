// Rehearse the microphone path with the release WAVs and known perturbations.
// The expected samples are calculated independently of the production mixer.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import manifest from '../src/lesson-integrity.json' with { type: 'json' }
import { prepareReply } from '../src/private-reply.js'
import { measureStudyClip } from '../src/study-audio.js'
import { listeningTurn, renderTurn } from '../src/turn-audio.js'

const rate = 22050
const digest = bytes => createHash('sha256').update(new Uint8Array(bytes)).digest('base64')
const frames = wav => new DataView(wav, 44)
const sample = (pcm, i) => i >= 0 && i < pcm.byteLength / 2 ? pcm.getInt16(2 * i, true) : 0

function load(path) {
  const bytes = Uint8Array.from(readFileSync(new URL('../dist-site/' + path, import.meta.url))).buffer
  assert.deepEqual([bytes.byteLength, digest(bytes)], manifest[path], path)
  const pcm = frames(bytes)
  const channel = Float32Array.from({ length: pcm.byteLength / 2 }, (_, i) => sample(pcm, i) / 32768)
  return { bytes, channel, ...measureStudyClip(bytes) }
}

function padded(source, scale, noise = 0) {
  const head = 15435 // 700 ms before the file, 600 ms after
  let seed = 134
  const mono = new Float32Array(head + source.length + 13230)
  for (let i = 0; i < mono.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const signal = i >= head && i < head + source.length ? source[i - head] * scale : 0
    mono[i] = signal + noise * (seed / 2147483648 - 1)
  }
  return { head, channels: [mono] }
}

function excursions(source) {
  const result = padded(source, .45)
  const at = result.head + Math.floor(source.length * .5)
  result.channels[0][at] = 1.0161175727844238
  result.channels[0][at + 300] = -1.005
  return result
}

const trials = {
  mono: x => ({ channels: [x], head: 0 }),
  stereo: x => ({ channels: [x, x], head: 0 }),
  padded: x => padded(x, 1),
  softNoise: x => padded(x, .8, .001),
  louderNoise: x => padded(x, .8, .004),
  quieter20dB: x => padded(x, .1),
  quieter30dB: x => padded(x, 10 ** (-30 / 20)),
  excursions
}

function verifyMix(driver, take, mix, frame, end) {
  const d = frames(driver), t = frames(take.bytes), m = frames(mix.bytes)
  const dx = Math.max(0, take.onset - frame)
  const dy = dx + frame - take.onset
  assert.equal(mix.driverStart, dx)
  assert.equal(mix.replyStart, dy)
  assert.equal(mix.replyAt, dx + frame)
  assert.equal(mix.questionEnd, dx + end)
  assert.equal(m.byteLength, Math.max(2 * dx + d.byteLength, 2 * dy + t.byteLength))
  for (let i = 0; i < m.byteLength / 2; i++) {
    const expected = Math.trunc((sample(d, i - dx) + sample(t, i - dy)) / 2)
    if (expected !== sample(m, i)) throw Error('Unexpected mix at frame ' + i)
  }
  return m.byteLength / 2
}

let mixes = 0, samples = 0
const results = Object.fromEntries(Object.keys(trials).map(id => [id, { accepted: 0, largestShiftMs: null }]))
const phrases = Object.keys(manifest).filter(path => path.endsWith('-model-clear.wav'))
assert.equal(phrases.length, 90)
for (const path of phrases) {
  const source = load(path)
  const clean = prepareReply([source.channel], rate)
  assert.ok(clean.ok, path)
  assert.equal(clean.onset + clean.removedStart, source.activeStart)
  assert.equal(clean.activeEnd + clean.removedStart, source.activeEnd)
  const length = source.bytes.byteLength - 44 - 2 * (clean.removedStart + clean.removedEnd)
  assert.deepEqual(Buffer.from(clean.bytes, 44), Buffer.from(source.bytes, 44 + 2 * clean.removedStart, length))
  clean.dispose()

  if (!path.includes('/auto-') || !path.endsWith('-1-model-clear.wav')) continue
  const lang = path.split('-')[1]
  const driver = load(path.replace('-model-clear.', '-line-street.')).bytes
  const before = digest(driver)
  const { timing } = listeningTurn(driver, lang)
  const tap = Math.round((timing.pauseStart + timing.resume) / 2)
  for (const [id, create] of Object.entries(trials)) {
    const { channels, head } = create(source.channel)
    const original = channels.map(c => digest(c.buffer))
    const take = prepareReply(channels, rate)
    assert.deepEqual(channels.map(c => digest(c.buffer)), original)
    if (!take.ok) {
      const expected = { louderNoise: 'uncertain', quieter30dB: 'quiet', quieter20dB: 'uncertain' }
      assert.equal(take.reason, expected[id], lang + ' ' + id + ' ' + take.reason)
      continue
    }
    const row = results[id]
    row.accepted++
    const offset = take.removedStart + take.onset - head - source.activeStart
    row.largestShiftMs = Math.max(row.largestShiftMs ?? 0, Math.round(Math.abs(offset) * 1e6 / rate) / 1000)
    const gain = id === 'excursions' ? .999 / 1.0161175727844238 : 1
    assert.equal(take.gain, gain)
    const pcm = frames(take.bytes)
    for (let i = 0; i < pcm.byteLength / 2; i++) {
      const want = Math.min(32767, Math.round(channels[0][i + take.removedStart] * gain * 32768))
      if (want !== sample(pcm, i)) throw Error('Unexpected scaling at frame ' + i)
    }
    for (const point of [tap, 'after', 0]) {
      const mix = renderTurn(driver, take.bytes, lang, point)
      const frame = point === 'after' ? timing.end + 7718 : point
      samples += verifyMix(driver, take, mix, frame, timing.end)
      mixes++
      if (id === 'mono' || id === 'stereo') {
        assert.equal(digest(mix.bytes), digest(renderTurn(driver, source.bytes, lang, point).bytes))
      }
      new Uint8Array(mix.bytes).fill(0)
    }
    take.dispose()
    assert.ok(new Uint8Array(take.bytes).every(n => n === 0))
    assert.equal(digest(driver), before)
  }
}

assert.deepEqual(Object.values(results).map(r => r.accepted), [10, 10, 10, 10, 0, 8, 0, 10])
console.log(JSON.stringify({ phrases: phrases.length, mixes, samples, results }, null, 2))
