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
const rate = 22050
const silence = Buffer.alloc(Math.round(Math.max(...targetsMs) * rate / 1000) * 2)
function verifyPair(prompt, reply) {
  const q = clips.get(prompt), a = clips.get(reply)
  const label = prompt + ' then ' + reply
  assert.ok(q && a, label)
  const rawFrames = q.measured.frames - q.measured.activeEnd + a.measured.activeStart
  const recordedMs = Math.round(rawFrames * 1000 / rate)
  for (const target of targetsMs) {
    const mix = practiceExchange(q.audio, a.audio, target)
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
