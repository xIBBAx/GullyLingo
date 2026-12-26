// Check the release corpus and reconstruct the actual Pocket audio with no API key.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { lessonFiles, voiceDigest, publicVoices } from './lesson-files.mjs'
import { languages } from '../src/languages.js'
import { POCKET_CITIES, clipFileFor, getPocketPack } from '../src/pocket-packs.js'
import { measureStudyClip, practiceExchange } from '../src/study-audio.js'

const live = process.argv.includes('--public')
const write = process.argv.includes('--write')
if (live && write) throw Error('Only a local build can update the expected results.')
const destination = new URL('../docs/lesson-timing.json', import.meta.url)
const root = new URL('../dist-site/', import.meta.url)
const files = live ? await publicVoices() : new Map()
const clips = new Map()
for (const name of lessonFiles) {
  if (!live) files.set(name, await readFile(new URL(name, root)))
  const bytes = files.get(name)
  const audio = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  const measured = measureStudyClip(audio)
  const hash = createHash('sha256').update(bytes).digest('hex')
  clips.set(name, { audio, measured, hash })
}

const edges = []
let removableFrames = 0
for (const name of lessonFiles) {
  const { start, end, frames, leadingMs, trailingMs } = clips.get(name).measured
  if (start || end < frames) {
    edges.push({ name, leadingMs, trailingMs, safeStartFrame: start, safeEndFrame: end, frames })
    removableFrames += frames - end + start
  }
}

// Assert byte identity up to each retained boundary, including breath and internal pauses.
const targetsMs = [350, 2000, 5000]
const joins = []
const cuts = new Map()
// A single quiet edge can be used by several pairs. Count each removed
// sample once by retaining the largest cut on each side of a recording.
function cut(name, edge, frames) {
  if (!frames) return
  const key = name + '/' + edge
  if (frames > (cuts.get(key)?.frames ?? 0)) cuts.set(key, { name, edge, frames })
}
const rate = 22050
const silence = Buffer.alloc(Math.round(Math.max(...targetsMs) * rate / 1000) * 2)
function verifyPair(prompt, reply) {
  const q = clips.get(prompt), a = clips.get(reply)
  const label = prompt + ' then ' + reply
  assert.ok(q && a, label)
  const rawFrames = q.measured.frames - q.measured.activeEnd + a.measured.activeStart
  const recordedMs = Math.round(rawFrames * 1000 / rate)
  joins.push({ prompt, reply, rawFrames })
  for (const target of targetsMs) {
    const mix = practiceExchange(q.audio, a.audio, target)
    if (target === 350) {
      cut(prompt, 'end', mix.trimEnd)
      cut(reply, 'start', mix.trimStart)
    }
    const first = q.measured.frames - mix.trimEnd
    const second = first + mix.insert
    const replyStart = second + a.measured.activeStart - mix.trimStart
    const pcm = Buffer.from(mix.audio, 44)
    assert(first >= q.measured.end && mix.trimStart <= a.measured.start, label)
    assert(pcm.subarray(0, first * 2).equals(Buffer.from(q.audio, 44, first * 2)), label)
    assert(pcm.subarray(first * 2, second * 2).equals(silence.subarray(0, mix.insert * 2)), label)
    assert(pcm.subarray(second * 2).equals(Buffer.from(a.audio, 44 + mix.trimStart * 2)), label)
    const header = new DataView(mix.audio)
    assert.equal(header.getUint32(40, true), pcm.length, label)
    assert.equal(header.getUint32(4, true), pcm.length + 36, label)
    assert.equal(replyStart - q.measured.activeEnd, Math.round(target * rate / 1000), label)
    assert.equal(mix.recordedMs, recordedMs, label)
    assert.equal(mix.gapMs, target, label)
    assert.equal(Math.round(mix.questionEnd * rate), q.measured.activeEnd, label)
    assert.equal(Math.round(mix.replyAt * rate), replyStart, label)
    assert.equal(Math.round((mix.replyAt - mix.questionEnd) * 1000), target, label)
  }
  return recordedMs
}

const pairs = []
for (const { id } of POCKET_CITIES) {
  for (const p of getPocketPack(id).phrases) {
    const recordedMs = verifyPair(p.vendorClip, p.modelClip)
    pairs.push({ city: id, prompt: p.vendorClip, reply: p.modelClip, recordedMs })
  }
}
assert.equal(pairs.length, POCKET_CITIES.length * 6)

// Familiar and local replies share the same intent. Keep these combinations
// out of the original vendor-to-learner timing report and discard each mix.
const familiarPairs = new Set()
for (const { id, lang } of POCKET_CITIES) {
  for (const hints of Object.keys(languages)) {
    if (hints === lang) continue
    for (const { scene, step, hint, modelClip } of getPocketPack(id, hints).phrases) {
      assert.equal(hint?.clip, clipFileFor(scene, hints, step, 'model-clear'))
      assert.equal(modelClip, clipFileFor(scene, lang, step, 'model-clear'))
      verifyPair(hint.clip, modelClip)
      familiarPairs.add(hint.clip + ' ' + modelClip)
    }
  }
}
assert.equal(familiarPairs.size, 540)
const values = pairs.map(p => p.recordedMs)
const summary = {
  samplesPerSecond: rate,
  recordings: clips.size,
  distinct: new Set([...clips.values()].map(c => c.hash)).size,
  sortedSha256ListDigest: voiceDigest(files),
  eligibleClips: edges.length,
  eligibleFrames: removableFrames,
  pocketPairs: pairs.length,
  shortestMs: Math.min(...values),
  longestMs: Math.max(...values),
  over350ms: values.filter(v => v > 350).length,
  verifiedPausesMs: targetsMs,
  verifiedReplays: pairs.length * targetsMs.length
}
const report = { summary, edges, pairs }
if (write) await writeFile(destination, JSON.stringify(report, null, 2) + '\n')
else assert.deepEqual(report, JSON.parse(await readFile(destination, 'utf8')), 'The lesson audio or timings changed. Review the recordings before updating the report.')
console.log(live ? 'Public Pocket audio' : 'Local Pocket audio', JSON.stringify(summary))
console.log('Familiar then local replies', JSON.stringify({
  pairs: familiarPairs.size, verifiedPausesMs: targetsMs, verifiedReplays: familiarPairs.size * targetsMs.length
}))

// Remeasure the same joins independently at two nearby thresholds. The
// installed mixer continues to use -40 dBFS. No model calls or rerenders.
function activeEdges(audio, db) {
  const samples = Buffer.from(audio, 44)
  const frames = samples.length / 2
  let head = frames, tail = frames
  const limit = 32768 ** 2 * 10 ** (db / 10)
  for (let from = 0; from < frames; from += 221) {
    const to = Math.min(from + 221, frames)
    let total = 0
    for (let i = from; i < to; i++) total += samples.readInt16LE(i * 2) ** 2
    if (total >= (to - from) * limit) {
      head = Math.min(head, from)
      tail = frames - to
    }
  }
  assert.ok(head < frames)
  return { head, tail }
}

const targetFrames = Math.round(rate * 350 / 1000)
const long = joins.filter(j => j.rawFrames > targetFrames)
const contributors = new Map()
for (const db of [-44, -40, -36]) {
  const spans = new Map(Array.from(clips, ([file, c]) => [file, activeEdges(c.audio, db)]))
  for (const { prompt, reply, rawFrames } of joins) {
    const { tail } = spans.get(prompt)
    const { head } = spans.get(reply)
    assert.equal(tail + head > targetFrames, rawFrames > targetFrames, prompt + ' ' + reply + ' ' + db)
    if (db !== -40) continue
    assert.equal(tail + head, rawFrames)
    if (rawFrames > targetFrames && prompt.endsWith('model-clear.wav')) {
      const contributor = tail > head ? prompt : reply
      contributors.set(contributor, (contributors.get(contributor) ?? 0) + 1)
    }
  }
}
assert.equal(long.length, 30)
assert.deepEqual(contributors, new Map([['./voices/pa-0-model-clear.wav', 9], ['./voices/te-1-model-clear.wav', 9]]))

let samples = 0, nonzero = 0, peak = 0
for (const { name, edge, frames } of cuts.values()) {
  const wav = files.get(name)
  const start = edge === 'start' ? 44 : wav.length - frames * 2
  for (let i = 0; i < frames; i++) {
    const value = wav.readInt16LE(start + i * 2)
    samples++
    if (value === 0) continue
    assert.equal(name, './voices/te-1-model-clear.wav')
    nonzero++
    peak = Math.max(peak, Math.abs(value))
  }
}
assert.deepEqual([cuts.size, samples, nonzero, peak], [13, 218254, 86, 1])
console.log('Quiet edges at 350 ms', JSON.stringify({
  joins: joins.length, longer: long.length, bilingual: Object.fromEntries(contributors),
  thresholds: [-44, -40, -36], uniqueEdges: cuts.size, samples, nonzero, peak
}))
