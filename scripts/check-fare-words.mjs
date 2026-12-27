import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { measureStudyClip } from '../src/study-audio.js'

// Run from any directory with Node. This reads the saved responses and local WAVs only.
const read = path => readFileSync(new URL('../' + path, import.meta.url))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const { plan, planSha256, correctionLog, results } = JSON.parse(read('docs/fare-word-times.json'))
assert.equal(planSha256, '1ff9bf553e24e9c0f66664b1b59636eafb2ff8034e35c1e2b92671563a4b846b')
assert.equal(sha(JSON.stringify(plan, null, 2) + '\n'), planSha256, 'Original plan changed')
assert.equal(sha(JSON.stringify(results)), '7abb7a9a9be5fd9e427e4b4eca710994a491a4d23b6e273ea92a5c728794f6f6', 'Saved results changed')
const byId = new Map(results.map(r => [r.id, r]))
assert.equal(plan.rows.length, 40)
assert.equal(new Set(plan.rows.map(r => r.id)).size, 40)
assert.equal(byId.size, 40)
const [fix] = correctionLog
assert.equal(fix.originalDigest, planSha256)
assert.deepEqual([fix.attempt, fix.status, fix.requested, fix.corrected], ['od-1-street', 400, 'or-IN', 'od-IN'])
assert.deepEqual(fix.appliesTo, plan.rows.filter(r => r.lang === 'od').map(r => r.id))

// The only spelled-out amount in these returns is the Odia word for 150.
// Parse what was returned first. A larger numeral such as 120 never matches 20.
function amount(text) {
  const token = text.normalize('NFC')
  if (token === 'ଦେଢ଼ଶହ'.normalize('NFC')) return 150
  const match = /^₹?(20|150)$/u.exec(token)
  return match ? Number(match[1]) : null
}

const ms = seconds => Number.isFinite(seconds) ? Math.round(seconds * 1000) : null
const rows = plan.rows.map(row => {
  const { id, file, style, target } = row
  const result = byId.get(id)
  assert.equal(result.sourceHash, row.sha256, id)
  assert.equal(result.responseLanguage, fix.appliesTo.includes(id) ? fix.corrected : row.language, id)
  const wav = read('dist-site/' + file)
  assert.equal(wav.length, row.bytes, id)
  assert.equal(sha(wav), row.sha256, id)
  const audio = measureStudyClip(wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength))
  assert.equal(audio.clipMs, row.ms, id)
  const words = result.words
  assert.equal(words.map(w => w.text).join(' '), result.text, id)
  const matches = words.filter(w => amount(w.text) === target)
  const w = matches.length === 1 ? matches[0] : null
  const start = ms(w?.start), end = ms(w?.end)
  const timed = start !== null && end !== null && start >= 0 && start < end && end <= row.ms
  const lastWordMs = ms(words.at(-1)?.end)
  const activeEndMs = Math.round(audio.activeEnd * 1000 / 22050)
  const offsetMs = lastWordMs === null ? null : lastWordMs - activeEndMs
  return {
    id, style, target, token: w?.text ?? null, timed, startMs: start, endMs: end,
    lastWordMs, activeEndMs, offsetMs, within120: offsetMs !== null && Math.abs(offsetMs) <= 120
  }
})

function summarize(group) {
  const offsets = group.map(r => r.offsetMs).filter(Number.isFinite)
  const sorted = offsets.map(Math.abs).sort((a, b) => a - b)
  const n = sorted.length
  const mid = Math.floor(n / 2)
  return {
    scheduled: group.length, timedAmounts: group.filter(r => r.timed).length,
    missingFinalTime: group.length - n, within120: group.filter(r => r.within120).length,
    medianAbsoluteMs: n ? (sorted[mid] + sorted[Math.floor((n - 1) / 2)]) / 2 : null,
    laterThanActiveEnd: offsets.filter(ms => ms > 0).length
  }
}

const summary = {
  All: summarize(rows),
  Street: summarize(rows.filter(r => r.style === 'street')),
  Textbook: summarize(rows.filter(r => r.style === 'clear'))
}
const method = 'Signed offset in ms equals the final word end minus the end of the last active 10 ms RMS window at -40 dBFS. This measures agreement with an acoustic rule only.'
assert.equal(summary.All.timedAmounts, 40)
assert.equal(summary.All.within120, 39)
assert.equal(summary.All.medianAbsoluteMs, 90.5)
if (process.argv.includes('--release')) {
  console.log('Verified 40 timed prices. The last words agree with the acoustic endpoint within 120 ms on 39 of 40 clips.')
} else console.log(JSON.stringify({ method, summary, rows }, null, 2))
