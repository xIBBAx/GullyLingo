// Check the release corpus and reconstruct the actual Pocket audio with no API key.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { lessonFiles, voiceDigest, publicVoices } from './lesson-files.mjs'
import { POCKET_CITIES, getPocketPack } from '../src/pocket-packs.js'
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
const pairs = []
const targetsMs = [350, 2000, 5000]
for (const { id } of POCKET_CITIES) {
  for (const p of getPocketPack(id).phrases) {
    const q = clips.get(p.vendorClip), a = clips.get(p.modelClip)
    const rawFrames = q.measured.frames - q.measured.activeEnd + a.measured.activeStart
    const result = { city: id, prompt: p.vendorClip, reply: p.modelClip, recordedMs: Math.round(rawFrames * 1000 / 22050) }
    for (const target of targetsMs) {
      const { audio, gapMs, trimEnd, trimStart, insert, questionEnd, replyAt } =
        practiceExchange(q.audio, a.audio, target)
      const first = q.measured.frames - trimEnd
      const second = first + insert
      const pcm = Buffer.from(audio, 44)
      assert(first >= q.measured.end && trimStart <= a.measured.start)
      assert(pcm.subarray(0, first * 2).equals(Buffer.from(q.audio, 44, first * 2)))
      assert(pcm.subarray(first * 2, second * 2).every(v => v === 0))
      assert(pcm.subarray(second * 2).equals(Buffer.from(a.audio, 44 + trimStart * 2)))
      assert.equal(new DataView(audio).getUint32(40, true), pcm.length)
      assert.equal(new DataView(audio).getUint32(4, true), pcm.length + 36)
      assert.equal(second + a.measured.activeStart - trimStart - q.measured.activeEnd, Math.round(target * 22050 / 1000))
      assert.equal(gapMs, target)
      assert.equal(Math.round((replyAt - questionEnd) * 1000), target)
    }
    pairs.push(result)
  }
}
assert.equal(pairs.length, POCKET_CITIES.length * 6)
const values = pairs.map(p => p.recordedMs)
const summary = {
  samplesPerSecond: 22050,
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
