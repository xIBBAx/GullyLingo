// Run against a local static build only. No downloads, synthesis or automatic
// updates. Use --print to inspect a replacement before changing the manifest.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getScene, getSceneRows } from '../src/scenes.js'

const args = process.argv.slice(2)
const root = resolve(args.find(arg => !arg.startsWith('--')) ?? fileURLToPath(new URL('../dist-site/', import.meta.url)))
const digest = data => createHash('sha256').update(data).digest('hex')
const rate = 22050
const ms = n => Math.round(n * 1000 / rate)
const files = new Map()
const expected = {}
const transcripts = {}

// Deliberately independent of the browser mixer. A 221-frame block counts
// when its RMS reaches 1% of full scale. Compare exact integer sums.
async function inspect(file) {
  const bytes = await readFile(resolve(root, file))
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file)
  assert.equal(bytes.toString('ascii', 8, 16), 'WAVEfmt ', file)
  assert.equal(bytes.toString('ascii', 36, 40), 'data', file)
  assert.deepEqual([4, 16, 24, 28, 40].map(i => bytes.readUInt32LE(i)), [bytes.length - 8, 16, rate, rate * 2, bytes.length - 44], file)
  assert.deepEqual([20, 22, 32, 34].map(i => bytes.readUInt16LE(i)), [1, 1, 2, 16], file)
  const pcm = bytes.subarray(44)
  const frames = pcm.length / 2
  assert(Number.isInteger(frames) && frames > 0 && frames <= 15 * rate, file)
  let first = frames, last = 0
  for (let i = 0; i < frames; i += 221) {
    const end = Math.min(i + 221, frames)
    let power = 0
    for (let j = i; j < end; j++) power += pcm.readInt16LE(2 * j) ** 2
    if (power * 10000 >= (end - i) * 32768 ** 2) {
      first = Math.min(i, first)
      last = end
    }
  }
  assert(last > first, file)
  files.set(file, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  return { first, last, frames, pcm, sha256: digest(bytes) }
}

for (const [lang, step] of Object.entries({ hi: 1, ta: 0, gu: 2, bn: 1 })) {
  const base = './voices/' + lang + '-' + step + '-'
  const [q, a, c] = await Promise.all(['line-street', 'model-clear', 'response-street'].map(part => inspect(base + part + '.wav')))
  const before = q.frames - q.last + a.first
  const after = a.frames - a.last + c.first
  const frames = q.frames + a.frames + c.frames
  const moved = lang === 'bn' ? 0 : before - Math.round(rate * 350 / 1000)
  if (lang !== 'bn') {
    assert(moved > 0 && before > after && before - moved < after + moved, lang)
    assert(q.frames - q.last >= rate / 4 && q.frames - q.last - moved >= Math.round(rate * 0.12), lang)
    assert(q.pcm.subarray(-2 * moved).every(byte => byte === 0), lang + ' move contains nonzero samples')
  }
  const scene = getScene('chai')
  const row = getSceneRows('chai', lang)[step]
  transcripts[lang] = [
    { speaker: scene.vendor, text: row.line, meaning: row.meaning },
    { speaker: 'You', text: row.model, meaning: scene.englishMeaning[step] },
    { speaker: scene.vendor, text: row.response, meaning: row.english }
  ]
  expected[lang] = {
    step, frames, moved,
    spans: [[q.first, q.last], [q.frames + a.first, q.frames + a.last],
      [q.frames + a.frames + c.first, q.frames + a.frames + c.last]],
    sha256: [q.sha256, a.sha256, c.sha256],
    transcriptHash: digest(JSON.stringify(transcripts[lang]))
  }
}
assert.equal(new Set(Object.values(expected).flatMap(v => v.sha256)).size, 12)
if (args.includes('--print')) {
  process.stdout.write(JSON.stringify(expected, null, 2) + '\n')
} else {
  const saved = JSON.parse(await readFile(new URL('../src/pause-recordings.json', import.meta.url), 'utf8'))
  assert.deepEqual(saved, expected, 'Changed recording, transcript or timing. Review before publishing.')
  const { createPauseTrial } = await import('../src/pause-trial.js')
  let comparisons = 0
  for (let i = 0; i < 12; i++) {
    const draw = () => (i + 0.5) / 12
    const reading = createPauseTrial(draw)
    const listening = createPauseTrial(draw)
    while (reading.current) {
      const { id, lang, urls } = reading.current
      const turn = listening.current
      assert.equal(turn.id, id)
      const { frames, moved, spans } = expected[lang]
      const before = spans[1][0] - spans[0][1]
      const after = spans[2][0] - spans[1][1]
      assert(reading.current.choose('read'))
      const item = reading.reveals.at(-1)
      assert.equal(item.id, id)
      assert.equal(item.durationMs, ms(frames))
      assert.deepEqual(item.transcript, transcripts[lang])
      const originals = urls.map(url => Buffer.from(files.get(url), 44))
      const [q, a, c] = originals
      const original = Buffer.concat(originals)
      const split = q.length - moved * 2
      const shifted = Buffer.concat([q.subarray(0, split), a, q.subarray(split), c])
      const player = await turn.prepare(urls.map(url => files.get(url)))
      for (const side of ['A', 'B']) {
        const raw = Buffer.from(player[side])
        const pcm = raw.subarray(44)
        const delta = pcm.equals(original) ? 0 : moved
        assert.equal(raw.readUInt32LE(4), raw.length - 8)
        assert.equal(raw.readUInt32LE(40), frames * 2)
        assert(pcm.equals(delta ? shifted : original))
        assert.deepEqual(item.gaps[side], { beforeMs: ms(before - delta), afterMs: ms(after + delta) })
        const endpoints = spans.map(([start, end], i) => {
          const shift = i === 1 ? delta : 0
          return [ms(start - shift), ms(end - shift)]
        })
        assert.deepEqual(item.spans[side], endpoints)
        assert(player.start(side)())
      }
      assert.equal(Buffer.from(player.A).equals(Buffer.from(player.B)), moved === 0)
      assert(turn.choose('unsure'))
      comparisons++
    }
    assert.deepEqual(reading.reveals.map(r => ({ ...r, choice: 'unsure' })), listening.reveals)
  }
  assert.equal(comparisons, 48)
  console.log('Verified 12 local WAV digests, 4 transcripts and 96 matching text and audio timings including 288 speech spans across 12 orders.')
}
