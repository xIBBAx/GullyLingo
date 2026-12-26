import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createPauseTrial as createTrial } from '../src/pause-trial.js'

const rate = 22050
const ms = n => Math.round(n * 1000 / rate)
const pcm = wav => Buffer.from(wav, 44)

// Align edges to the analyzer's 221-sample windows. Keep an internal pause
// and use distinguishable positive and negative samples in each voice.
function wav(lead, tail, level) {
  const frames = (lead + 30 + tail) * 221
  const file = Buffer.alloc(44 + frames * 2)
  file.write('RIFF')
  file.writeUInt32LE(file.length - 8, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(rate * 2, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(file.length - 44, 40)
  for (let i = 0; i < 30 * 221; i++) {
    if (i < 10 * 221 || i >= 15 * 221) {
      file.writeInt16LE(i % 2 ? level : -level, 44 + (lead * 221 + i) * 2)
    }
  }
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
}
const fixture = () => [wav(1, 95, 900), wav(3, 7, 1200), wav(2, 15, 1500)]
const before = (95 + 3) * 221
const after = (7 + 2) * 221
// 7,717.5 frames rounds upward. Multiplication by the binary approximation
// of 0.35 alone can put the result slightly below the half-frame.
const moved = before - 7718

// Synthetic files have their own digests. Do not bypass the integrity checks.
function fixtureCatalog(clips = fixture()) {
  const sha256 = clips.map(buf => createHash('sha256').update(Buffer.from(buf)).digest('hex'))
  const frames = clips.reduce((n, clip) => n + (clip.byteLength - 44) / 2, 0)
  const spans = [[1, 31], [129, 159], [168, 198]].map(line => line.map(n => n * 221))
  const source = { sha256, frames, spans, moved }
  return {
    hi: { ...source, step: 1 }, ta: { ...source, step: 0 },
    gu: { ...source, step: 2 }, bn: { ...source, step: 1, moved: 0 }
  }
}
const createPauseTrial = (draw, clips) => createTrial(draw, fixtureCatalog(clips))

function complete(player) {
  for (const side of ['A', 'B']) assert(player.start(side)())
  assert(player.ready)
}

test('the two WAVs preserve every sample, format and duration except for the location of digital silence', async () => {
  const trial = createPauseTrial(() => 0)
  const round = trial.current
  const inputs = fixture()
  const copy = inputs.map(b => b.slice(0))
  const player = await round.prepare(inputs)
  const [q, a, c] = inputs.map(pcm)
  const split = q.length - moved * 2
  assert.deepEqual(pcm(player.A), Buffer.concat([q, a, c]))
  assert.deepEqual(pcm(player.B), Buffer.concat([q.subarray(0, split), a, q.subarray(split), c]))
  for (const wav of [player.A, player.B]) {
    const header = Buffer.from(wav, 0, 44)
    assert.equal(header.readUInt32LE(4), wav.byteLength - 8)
    assert.equal(header.readUInt32LE(40), wav.byteLength - 44)
    assert.deepEqual(header.subarray(8, 40), Buffer.from(inputs[0], 8, 32))
  }
  assert.equal(player.A.byteLength, player.B.byteLength)
  assert.deepEqual(inputs, copy)
  complete(player)
  assert(round.choose('A'))
  const lines = [[1, 31], [129, 159], [168, 198]]
  assert.deepEqual(trial.reveals[0].spans.A, lines.map(t => t.map(n => ms(n * 221))))
  assert.deepEqual(trial.reveals[0].spans.B, lines.map((t, i) =>
    t.map(n => ms(n * 221 - (i === 1 ? moved : 0)))))
  assert.deepEqual(trial.reveals[0].gaps, {
    A: { beforeMs: ms(before), afterMs: ms(after) },
    B: { beforeMs: 350, afterMs: ms(after + moved) }
  })
})

test('reject near silence, unsafe edges, a misplaced second gap and malformed input', async () => {
  const round = createPauseTrial(() => 0).current
  for (const value of [1, -1, 100, -100]) {
    const clips = fixture()
    new DataView(clips[0]).setInt16(clips[0].byteLength - 2, value, true)
    await assert.rejects(createPauseTrial(() => 0, clips).current.prepare(clips), /contains audio/)
  }
  const [question, reply, close] = fixture()
  for (const clips of [
    [wav(1, 5, 1300), reply, close],
    [question, wav(3, 112, 1100), close],
    [question, reply, wav(2, 2, 0)],
    [question, reply, close.slice(0, -1)],
    [question, new ArrayBuffer(45), close],
    [new ArrayBuffer(1000), reply, close]
  ]) await assert.rejects(createPauseTrial(() => 0, clips).current.prepare(clips))
  assert.equal(round.choose('same'), false)
  assert(round.choose('skip'))
})

test('orders are fixed per session and all 12 lists balance the two contrasts and the unchanged check', async () => {
  const schedules = new Set()
  const counts = new Map()
  for (let key = 0; key < 12; key++) {
    let draws = 0
    const trial = createPauseTrial(() => { draws++; return (key + 0.5) / 12 })
    const steps = { hi: 1, ta: 0, gu: 2, bn: 1 }
    const order = []
    assert.equal(trial.current.id, 'chai/hi/1')
    const cases = new Set()
    while (trial.current) {
      const round = trial.current
      const { lang, step, urls } = round
      assert.equal(step, steps[lang])
      assert.equal(round.warmup, lang === 'hi')
      assert.deepEqual(urls, ['line-street', 'model-clear', 'response-street'].map(k =>
        './voices/' + lang + '-' + step + '-' + k + '.wav'))
      assert.equal(trial.current, round)
      const clips = fixture()
      const original = Buffer.concat(clips.map(pcm))
      const player = await round.prepare(clips)
      const unchanged = pcm(player.A).equals(pcm(player.B))
      assert.equal(unchanged, lang === 'bn')
      assert.notEqual(player.A, player.B)
      const side = unchanged ? 'same' : pcm(player.A).equals(original) ? 'A' : 'B'
      if (lang === 'hi') assert.equal(side, 'A')
      else {
        if (!unchanged) cases.add(side)
        const label = [order.length, lang, side].join('/')
        counts.set(label, (counts.get(label) || 0) + 1)
        order.push(label)
      }
      complete(player)
      assert(round.choose(unchanged ? 'same' : 'unsure'))
    }
    assert.equal(cases.size, 2)
    assert.equal(draws, 1)
    const same = trial.reveals.find(r => r.lang === 'bn')
    assert.deepEqual(same.gaps.A, same.gaps.B)
    assert.equal(same.choice, 'same')
    schedules.add(order.join(','))
  }
  assert.equal(schedules.size, 12)
  for (const i of [0, 1, 2]) {
    assert.equal(counts.get(i + '/bn/same'), 4)
    for (const lang of ['ta', 'gu']) for (const side of ['A', 'B']) {
      assert.equal(counts.get([i, lang, side].join('/')), 2)
    }
  }
  for (const draw of [NaN, -0.01, 1, Infinity, '0']) assert.throws(() => createPauseTrial(() => draw))
})

test('only the current ended callback counts, with two distinct sides required', async () => {
  const trial = createPauseTrial(() => 0.95)
  const round = trial.current
  const player = await round.prepare(fixture())
  assert.throws(() => player.start('other'), RangeError)
  const interrupted = player.start('A')
  player.stop()
  assert.equal(interrupted(), false)
  const superseded = player.start('A')
  const finished = player.start('B')
  assert.equal(superseded(), false)
  assert(finished())
  assert.equal(finished(), false)
  assert(player.start('B')())
  for (const choice of ['A', 'B', 'same', 'unsure']) assert.equal(round.choose(choice), false)
  assert.deepEqual(trial.reveals, [])
  assert(player.start('A')())
  assert(player.ready)
  assert.equal(round.choose('invalid'), false)
  const oldPlay = player.start('B')
  const retry = await round.prepare(fixture())
  assert.equal(player.ready, false)
  assert.equal(oldPlay(), false)
  assert.equal(round.choose('A'), false)
  complete(retry)
  const replay = retry.start('A')
  assert(round.choose('B'))
  assert.equal(round.choose('skip'), false)
  await assert.rejects(round.prepare(fixture()), /ended/)
  assert.equal(replay(), false)
  assert.equal(trial.current.choose('A'), false)
  assert.equal(trial.reveals.length, 1)
})

test('reading gives the gap explanation immediately without pretending a choice was made', async () => {
  const trial = createPauseTrial(() => 0.3)
  assert(trial.current.choose('read'))
  const item = trial.current
  assert.equal(item.choose('same'), false)
  assert(item.choose('read'))
  assert.equal(item.choose('A'), false)
  const read = trial.reveals.at(-1)
  assert.equal(read.id, item.id)
  assert.equal(read.choice, 'read')
  assert.equal(read.durationMs, ms(213 * 221))
  assert.deepEqual(read.transcript.map(t => t.speaker), ['Mohan', 'You', 'Mohan'])
  assert(read.transcript.every(line => line.text && line.meaning))
  assert.deepEqual([read.gaps.A.beforeMs, read.gaps.B.beforeMs].sort((a,b) => a-b), [350, ms(before)])
  assert.notEqual(trial.current, null)
})

test('skip needs no playback and reveals no answer, other explanations wait for the last choice', async () => {
  const trial = createPauseTrial(() => 0.5)
  const opening = trial.current
  assert(opening.choose('skip'))
  assert.equal(trial.reveals[0].gaps, null)
  assert.equal(trial.reveals[0].spans, null)
  for (const choice of ['unsure', 'A', 'skip']) {
    assert.equal(trial.reveals.length, 1)
    const round = trial.current
    if (choice !== 'skip') complete(await round.prepare(fixture()))
    assert(round.choose(choice))
  }
  assert.equal(trial.current, null)
  assert.deepEqual(trial.reveals.map(v => v.choice), ['skip', 'unsure', 'A', 'skip'])
  assert.deepEqual(trial.reveals.map(v => !!v.gaps), [false, true, true, false])
  assert.deepEqual(createPauseTrial(() => 0.5).reveals, [])
})

test('the real text path reveals only this item, with no fetch or audio preparation', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected fetch') })
  const expected = {
    hi: [4955, 983, 159, 350, 793], ta: [5603, 1147, 185, 350, 982],
    gu: [5829, 1107, 120, 350, 877], bn: [5119, 132, 162, 132, 162]
  }
  const trial = createTrial(() => 0)
  assert.deepEqual(trial.reveals, [])
  for (const lang of ['hi', 'bn', 'ta', 'gu']) {
    const item = trial.current
    assert.equal(item.lang, lang)
    // The shared script is accessible before choosing. It has no side labels or timing cues.
    assert.equal(item.transcript.length, 3)
    for (const row of item.transcript) assert.deepEqual(Object.keys(row).sort(), ['meaning', 'speaker', 'text'])
    for (const key of ['gaps', 'spans', 'durationMs']) assert(!(key in item))
    for (const response of ['A', 'B', 'same', 'unsure']) assert.equal(item.choose(response), false)
    assert(item.choose('read'))
    const entry = trial.reveals.at(-1)
    assert.equal(entry.lang, lang)
    assert.deepEqual(entry.transcript, item.transcript)
    assert.equal(entry.choice, 'read')
    const [original, shifted] = lang === 'gu' ? ['B', 'A'] : ['A', 'B']
    const { durationMs, gaps, spans } = entry
    assert.deepEqual([durationMs, gaps[original].beforeMs, gaps[original].afterMs,
      gaps[shifted].beforeMs, gaps[shifted].afterMs], expected[lang])
    for (const side of ['A', 'B']) {
      const times = spans[side].flat()
      assert.equal(times.length, 6)
      assert(times.every((n,i) => n >= 0 && n <= durationMs && (!i || n > times[i - 1])))
      assert(Math.abs(times[2] - times[1] - gaps[side].beforeMs) <= 1)
      assert(Math.abs(times[4] - times[3] - gaps[side].afterMs) <= 1)
    }
    for (const i of [0, 2]) assert.deepEqual(spans.A[i], spans.B[i])
    assert.equal(spans[original][1][0] === spans[shifted][1][0], lang === 'bn')
  }
  assert.equal(trial.current, null)
  assert.equal(fetch.mock.callCount(), 0)
})

test('cached bytes, order and frame offsets must match precisely', async () => {
  const trial = createPauseTrial(() => 0)
  const round = trial.current
  const clips = fixture()
  const original = Buffer.concat(clips.map(pcm))
  const pending = round.prepare(clips)
  new Uint8Array(clips[0])[88] ^= 1
  const player = await pending
  assert.deepEqual(pcm(player.A), original)
  complete(player)
  await assert.rejects(round.prepare(clips), /recording has changed/)
  assert.equal(player.ready, false)
  assert.equal(round.choose('A'), false)
  const [q, a, c] = fixture()
  for (const data of [[a, q, c], [q, q, c], [q, a, c.slice(0, -2)]]) {
    await assert.rejects(round.prepare(data), /recording has changed/)
  }
  await assert.rejects(round.prepare([q, a]), /three recordings/)
  await assert.rejects(round.prepare([q, a, 'wrong']), /Invalid recording/)
  await assert.rejects(round.prepare([q, a, new ArrayBuffer(rate * 30 + 46)]), /Invalid recording/)
  assert(round.choose('read'))
  const stale = fixtureCatalog()
  stale.hi.spans[1][0]++
  await assert.rejects(createTrial(() => 0, stale).current.prepare(fixture()), /timings have changed/)
})

test('retry, skip or reading retires outstanding prepares and ended callbacks', async () => {
  for (const choice of ['skip', 'read']) {
    const trial = createPauseTrial(() => 0)
    const round = trial.current
    const pending = round.prepare(fixture())
    const request = round.prepare(fixture())
    await assert.rejects(pending, /ended/)
    const player = await request
    const finish = player.start('A')
    const retry = round.prepare(fixture())
    assert(round.choose(choice))
    assert.equal(finish(), false)
    await assert.rejects(retry, /ended/)
    assert.equal(round.choose('B'), false)
    assert.equal(trial.reveals.length, 1)
    assert.equal(trial.reveals[0].choice, choice)
    assert.equal(trial.current.choose('same'), false)
  }
})
