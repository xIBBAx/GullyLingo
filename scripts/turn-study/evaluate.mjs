// Offline, read-only. Run from the repository root after npm run site:public.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { lessonFiles, voiceDigest } from '../lesson-files.mjs'
import timing from '../../docs/lesson-timing.json' with { type: 'json' }
import pocket from '../../src/turn-cutoff.json' with { type: 'json' }
import { POCKET_CITIES, getPocketPack } from '../../src/pocket-packs.js'
import { measureStudyClip } from '../../src/study-audio.js'
import { measureInternalPause } from '../../src/internal-pause.js'
import { RATE, activityMeter, blockGate, createCue, referenceActivity } from './cue.mjs'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { print: { type: 'boolean' } } })
assert.ok(positionals.length <= 1, 'Pass one folder containing the 360 lesson WAVs')
const folder = positionals[0] ?? 'dist-site/voices'
const files = new Map(lessonFiles.map(file => [file, readFileSync(join(folder, basename(file)))]))
const digest = voiceDigest(files)
assert.equal(digest, timing.summary.sortedSha256ListDigest, 'Unrecognised lesson recordings')
const pairs = POCKET_CITIES.flatMap(c => getPocketPack(c.id).phrases)
assert.deepEqual(Object.fromEntries(pairs.map(p => [p.vendorClip, p.modelClip])),
  Object.fromEntries(Object.entries(pocket).map(([file, row]) => [file, row.modelClip])))

const scripts = { hi: 'Devanagari', mr: 'Devanagari', kn: 'Kannada', ta: 'Tamil', te: 'Telugu',
  ml: 'Malayalam', bn: 'Bengali', gu: 'Gujarati', pa: 'Gurmukhi', od: 'Odia' }
const frames = ms => Math.round(ms * RATE / 1000)
const gap = frames(350)
const zeros = [100, 140, 180, 220, 260, 300, 350].map(ms => ({ ms }))
const waits = [8, 12, 16, 20, 24, 28, 32]
const quiet = waits.map(wait => ({ wait }))
const absolute = Array.from({ length: 10 }, (_, i) => 20 * i).flatMap(minimum => waits.map(wait => ({ minimum, wait })))
const matched = [0, 40, 50, 60, 70, 80, 90, 100].flatMap(percent => waits.map(wait => ({ percent, wait })))
const families = { zeroFit: zeros, quiet, absolute, matched }
const mapValues = (obj, fn) => Object.fromEntries(Object.entries(obj).map(([key, item]) => [key, fn(item)]))

function recording(file) {
  const bytes = files.get(file)
  const buffer = Uint8Array.from(bytes).buffer
  const info = measureStudyClip(buffer) // Validates plain mono 22,050 Hz PCM16.
  const pcm = new Int16Array(info.frames)
  for (let i = 0; i < pcm.length; i++) pcm[i] = bytes.readInt16LE(44 + 2 * i)
  return { ...info, pcm, buffer }
}

// Mirror the Pocket mix through the frame BEFORE the active reply. Keep cuts,
// padding and the answer's recorded lead-in private to this evaluation harness.
function prefix(file, prompt) {
  const pair = pocket[file]
  if (!pair) return { first: prompt.pcm.subarray(0, prompt.activeEnd), padding: 0, last: [], reply: null }
  const answer = recording(pair.modelClip)
  const natural = prompt.frames - prompt.activeEnd + answer.activeStart
  const extra = Math.max(0, natural - gap)
  const removed = Math.min(prompt.frames - prompt.end, extra)
  const skip = Math.min(answer.start, extra - removed)
  const first = prompt.pcm.subarray(0, prompt.frames - removed)
  const last = answer.pcm.subarray(skip, answer.activeStart)
  const padding = Math.max(0, gap - natural)
  const reply = first.length + padding + last.length
  assert.equal(reply - prompt.activeEnd, gap, file)
  let left = first.length, right = 0
  while (left && first[left - 1] === 0) left--
  while (right < last.length && last[right] === 0) right++
  assert.equal(first.length - left + padding + right, pair.junction, file)
  assert.equal(measureInternalPause(prompt.buffer)?.frames ?? 0, pair.inside20, file)
  assert.equal(measureInternalPause(prompt.buffer, 50)?.frames ?? 0, pair.inside50, file)
  return { first, padding, last, reply }
}

function* samples({ first, padding, last }) {
  yield* first
  for (let i = 0; i < padding; i++) yield 0
  yield* last
}

// All timers see the same samples. Start the zero timers only after the
// first observed active block, without checking whether speech resumes.
function measure(stream, clear, db) {
  const blocks = [], times = new Map()
  const reference = referenceActivity(clear, db)
  const targets = new Map(zeros.map(setting => [frames(setting.ms), setting]))
  let armed = false, elapsed = 0, streak = 0
  const consume = activityMeter(active => { blocks.push(active); armed ||= active }, db)
  for (const sample of samples(stream)) {
    elapsed++
    streak = armed && sample === 0 ? streak + 1 : 0
    const target = targets.get(streak)
    if (target && !times.has(target)) times.set(target, elapsed)
    consume(sample)
  }
  for (const setting of [...quiet, ...absolute, ...matched]) {
    const observe = blockGate({ ...setting, reference })
    for (const active of blocks) {
      const frame = observe(active)
      if (frame !== null) { times.set(setting, frame); break }
    }
  }
  return { reference, times }
}

function trial(file) {
  const [, scene = 'chai', lang] = basename(file).match(/^(?:(auto|pharmacy)-)?([a-z]{2})-\d-line-street\.wav$/)
  const prompt = recording(file)
  const clear = recording(file.replace('-street.', '-clear.'))
  assert.ok(scripts[lang] && !Buffer.from(prompt.buffer).equals(Buffer.from(clear.buffer)), file)
  const stream = prefix(file, prompt)
  const measures = new Map([-40, -44, -36].map(db => [db, measure(stream, clear.pcm, db)]))
  return { file, script: scripts[lang], scene, end: prompt.activeEnd, reply: stream.reply,
    street: referenceActivity(prompt.pcm), measures }
}

const data = lessonFiles.filter(file => file.endsWith('-line-street.wav')).map(trial)
const joined = data.filter(r => r.reply !== null)
assert.deepEqual([data.length, joined.length], [90, 60])

const at = (row, setting, db = -40) => row.measures.get(db).times.get(setting) ?? null
function outcome({ end, reply }, frame) {
  if (frame !== null && frame < end) return 'early'
  if (reply === null) return 'noEarlyCue'
  return frame === null || frame >= reply ? 'missed' : 'inGap'
}

// Keep the first setting in grid order when loss, early count and total wait tie.
function fit(train, options, cost) {
  const scores = options.map(setting => {
    let early = 0, missed = 0, wait = 0
    for (const row of train) {
      const frame = at(row, setting)
      const result = outcome(row, frame)
      if (result === 'early') early++
      else if (result === 'missed') missed++
      else wait += frame - row.end
    }
    return { setting, loss: cost * early + missed, early, wait }
  })
  scores.sort((a, b) => a.loss - b.loss || a.early - b.early || a.wait - b.wait)
  return scores[0].setting
}

function evaluate(cost, db) {
  const folds = {}, rows = {}
  for (const row of data) {
    const fold = row.scene + '/' + row.script
    if (!folds[fold]) {
      const train = joined.filter(r => r.script !== row.script && r.scene !== row.scene)
      assert.ok(train.length > 0)
      folds[fold] = { n: train.length, ...mapValues(families, options => fit(train, options, cost)) }
    }
    const { n, ...selected } = folds[fold]
    const methods = { zero180: zeros[2], zero350: zeros[6], ...selected }
    rows[row.file] = { fold, end: row.end, reply: row.reply, clear: row.measures.get(db).reference,
      street: row.street, ...mapValues(methods, setting => at(row, setting, db)) }
  }
  return { folds, rows }
}

function counts(study, method) {
  const result = { early: 0, inGap: 0, missed: 0, otherEarly: 0 }
  for (const row of Object.values(study.rows)) {
    const label = outcome(row, row[method])
    if (row.reply !== null) result[label]++
    else if (label === 'early') result.otherEarly++
  }
  return result
}

const primary = evaluate(2, -40)
assert.equal(Object.keys(primary.folds).length, 27)
for (const [file, row] of Object.entries(primary.rows)) {
  // Replay every held-out choice through the streaming API with no known stop.
  const cue = createCue({ ...primary.folds[row.fold].matched, reference: row.clear })
  assert.equal(cue(samples(prefix(file, recording(file)))), row.matched, file)
}
if (values.print) {
  const compact = rows => Object.entries(rows).map(([key, val]) =>
    '    ' + JSON.stringify(key) + ': ' + JSON.stringify(val)).join(',\n')
  console.log('{\n  "digest": "' + digest + '",\n  "folds": {\n' + compact(primary.folds) +
    '\n  },\n  "rows": {\n' + compact(primary.rows) + '\n  }\n}')
} else {
  const saved = JSON.parse(readFileSync(new URL('../../docs/turn-study.json', import.meta.url), 'utf8'))
  assert.deepEqual({ digest, ...primary }, saved, 'Study changed. Inspect --print before updating the data.')
  const baseline = ['zero180', 'zero350', ...Object.keys(families)]
  const methods = Object.fromEntries(baseline.map(name => [name, counts(primary, name)]))
  const sensitivity = { minus44: counts(evaluate(2, -44), 'matched'), minus36: counts(evaluate(2, -36), 'matched'),
    equalPenalty: counts(evaluate(1, -40), 'matched') }
  // A setting for future trials only. Never use the 60 training results as its test score.
  const next = fit(joined, matched, 2)
  const otherEarly = data.filter(row => row.reply === null && outcome(row, at(row, next)) === 'early').length
  console.log(JSON.stringify({ methods, sensitivity, prospective: { ...next, otherEarly } }, null, 2))
}
