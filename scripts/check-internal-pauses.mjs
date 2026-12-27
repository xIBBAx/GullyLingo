// Local, read-only check. Pass a directory containing the 360 lesson WAVs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { lessonFiles, voiceDigest } from './lesson-files.mjs'
import timing from '../docs/lesson-timing.json' with { type: 'json' }
import { getLesson } from '../src/lesson.js'
import { POCKET_CITIES, getPocketPack } from '../src/pocket-packs.js'
import { practiceExchange } from '../src/study-audio.js'
import { classifyCutoff, cutoffCeiling } from '../src/turn-cutoff.js'
import { matchesLessonClip } from '../src/lesson-integrity.js'
import { fareBreaks, fareClips, measureInternalPause, previewInternalPause } from '../src/internal-pause.js'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'print-cutoffs': { type: 'boolean' } } })
assert.ok(positionals.length <= 1, 'Pass one folder containing the lesson WAVs')
const folder = positionals[0] ?? 'dist-site/voices'
const files = new Map(lessonFiles.map(path => [path, readFileSync(join(folder, basename(path)))]))
assert.equal(voiceDigest(files), timing.summary.sortedSha256ListDigest, 'Unrecognised lesson audio')
const audio = path => Uint8Array.from(files.get(path)).buffer
const target = Math.round(350 * 22050 / 1000)

const rows = lessonFiles.map(file => {
  const [, scene = 'chai', lang, step, part] = basename(file).match(/^(?:(auto|pharmacy)-)?(\w+)-(\d)-(\w+)-/)
  const text = getLesson(lang, scene)[+step][part].normalize('NFC')
  const run = measureInternalPause(audio(file))
  return { file, scene, text, frames: run?.frames ?? 0 }
})
const hits = rows.filter(row => row.frames >= target)
const distinct = entries => new Set(entries.map(row => row.text)).size
const prompts = new Map(rows.map(row => [row.file, row.frames]))

// Count zeros touching each actual splice. Low-level sound in the active-span
// gap can make this shorter than the requested 7,718 frames.
const pairs = POCKET_CITIES.flatMap(city => getPocketPack(city.id).phrases)
assert.equal(new Set(pairs.map(p => p.vendorClip)).size, 60)
assert.equal(new Set(pairs.map(p => p.modelClip)).size, 60)
const comparisons = pairs.map(({ vendorClip, modelClip }) => {
  const q = audio(vendorClip)
  const turn = practiceExchange(q, audio(modelClip), 350)
  const questionEnd = Math.round(turn.questionEnd * 22050)
  const replyAt = Math.round(turn.replyAt * 22050)
  assert.equal(replyAt - questionEnd, target)
  const pcm = new DataView(turn.audio, 44)
  const zero = frame => pcm.getInt16(2 * frame, true) === 0
  let left = (q.byteLength - 44) / 2 - turn.trimEnd
  let right = left
  while (left > 0 && zero(left - 1)) left--
  while (right < pcm.byteLength / 2 && zero(right)) right++
  assert.ok(questionEnd <= left && right <= replyAt, vendorClip)
  const seam = right - left
  return { vendorClip, modelClip, questionEnd, replyAt, seam, inside: prompts.get(vendorClip),
    stricter: measureInternalPause(q, 50)?.frames ?? 0 }
})

const counts = {
  files: rows.length, withPause: hits.length, lines: distinct(rows), linesWithPause: distinct(hits),
  byScene: Object.fromEntries(['chai', 'auto', 'pharmacy'].map(s => [s, hits.filter(r => r.scene === s).length])),
  prompts: pairs.length, promptsWithPause: comparisons.filter(c => c.inside >= target).length,
  longerInside: comparisons.filter(c => c.inside > c.seam).length,
  longerInsideStricter: comparisons.filter(c => c.stricter > c.seam).length
}
assert.deepEqual(counts, {
  files: 360, withPause: 148, lines: 270, linesWithPause: 131, byScene: { chai: 43, auto: 41, pharmacy: 64 },
  prompts: 60, promptsWithPause: 23, longerInside: 28, longerInsideStricter: 17
})

const fares = []
for (const lang of Object.keys(fareBreaks)) {
  const file = './voices/auto-' + lang + '-1-line-street.wav'
  const source = audio(file)
  assert.ok(await matchesLessonClip(file, source), file)
  const { run, preview, clause, cutFrame, clauseStart } = fareClips(source, lang)
  assert.ok(run.frames > 2205)
  assert.equal(cutFrame, Math.min(run.start + target, run.end))
  assert.equal(clauseStart, run.end - 2205)
  assert.deepEqual(new Uint8Array(preview, 44), new Uint8Array(source, 44, 2 * cutFrame))
  assert.deepEqual(new Uint8Array(clause, 44), new Uint8Array(source, 44 + 2 * clauseStart))
  // At the cut, a long pause first reaches 350 ms. A short one ends.
  const excerpt = new Int16Array(preview, 44)
  let zeros = 0
  for (let i = 0; i < excerpt.length; i++) {
    zeros = excerpt[i] === 0 ? zeros + 1 : 0
    if (zeros >= target) assert.equal(i + 1, cutFrame)
  }
  assert.equal(zeros, Math.min(run.frames, target))
  fares.push({ lang, ms: run.ms, reaches350: run.frames >= target, cutFrame, clauseStart })
}
assert.equal(fares.length, 10)
const long = fares.filter(f => f.reaches350)
assert.deepEqual(long.map(f => f.lang).sort(), ['bn', 'hi', 'ml', 'mr', 'od'])
counts.fares = { verified: fares.length, reaches350: long.length, shorter: fares.length - long.length }

const { vendorClip } = getPocketPack('pune').phrases[3]
assert.equal(vendorClip, './voices/auto-mr-1-line-street.wav')
const source = audio(vendorClip)
const { run, cutFrame, clauseStart } = previewInternalPause(source)
assert.deepEqual(run, { start: 24398, end: 34515, frames: 10117, ms: 458.821 })
assert.deepEqual([cutFrame, clauseStart, (source.byteLength - 44) / 2], [32116, 32310, 72470])
const { questionEnd, replyAt, seam } = comparisons.find(c => c.vendorClip === vendorClip)
assert.deepEqual([questionEnd, replyAt, seam], [69173, 76891, 5600])
const table = Object.fromEntries(comparisons.map(({ vendorClip, modelClip, inside, stricter, seam }) =>
  [vendorClip, { modelClip, inside20: inside, inside50: stricter, junction: seam }]))
const measurements = Object.values(table)
function compare(guard) {
  const at350 = measurements.map(row => classifyCutoff(row, target, guard))
  return { ...cutoffCeiling(measurements, guard), at350: {
    inside: at350.filter(r => r.inside).length, junction: at350.filter(r => r.junction).length,
    separates: at350.filter(r => r.separates).length
  } }
}
if (values['print-cutoffs']) {
  const entries = Object.entries(table).map(([file, row]) => '  ' + JSON.stringify(file) + ': ' + JSON.stringify(row))
  console.log('{\n' + entries.join(',\n') + '\n}')
} else {
  const saved = JSON.parse(readFileSync(new URL('../src/turn-cutoff.json', import.meta.url), 'utf8'))
  assert.deepEqual(table, saved, 'A Pocket pair or zero run changed. Inspect with --print-cutoffs.')
  const cutoffs = { rateHz: 22050, gapFrames: target, guard20: compare(20), guard50: compare(50) }
  console.log(JSON.stringify({ counts, cutoffs, fares, pune: { vendorClip, run, questionEnd, replyAt, seam } }, null, 2))
}
