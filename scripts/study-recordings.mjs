// Offline and zero-API. Run without flags to verify a clone. The release owner
// can supply --export to copy the exact 44 synthetic test clips from the local
// study cache and the four existing scene replies. No directory-wide copying.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'
import study from '../src/field-study.json' with { type: 'json' }
import { measureStudyClip, questionId, studyPath } from '../src/study-audio.js'
import { getSceneRows } from '../src/scenes.js'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const exporting = process.argv.includes('--export')
const root = process.argv.includes('--release') ? 'dist-site' : 'public'
assert(!(exporting && root !== 'public'))
const index = {}
const outputs = new Map()
const collect = (id, path, cache, measured) => {
  assert.match(id, /^[a-z]{2}-(?:native|codemix|p\d+-t\d+|reply)$/)
  assert(!index[id], 'Duplicate recording ' + id)
  const target = join(root, path)
  const bytes = readFileSync(exporting ? cache : target)
  const stats = measureStudyClip(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  if (measured) {
    for (const key of ['clipMs', 'spanMs', 'paddingMs']) assert.equal(stats[key], measured[key], id + ' ' + key)
    assert.equal(Number((100 * stats.paddingMs / stats.clipMs).toFixed(1)), measured.paddingPct, id + ' edge share')
  }
  const { leadingMs, trailingMs, skippedMs } = stats
  index[id] = { sha256: sha(bytes), leadingMs, trailingMs, skippedMs }
  if (exporting) outputs.set(target, bytes)
}
function clip(id, code, text, pace, pitch, row) {
  const hash = sha(JSON.stringify([text, code + '-IN', pace, pitch])).slice(0, 16)
  collect(id, studyPath(id), '.private/field-study-audio/' + hash + '.wav', row)
}
for (const pair of study.pairs) {
  for (const kind of ['native', 'codemix']) {
    clip(pair.code + '-' + kind, pair.code, pair[kind].input, 1.04, 0.065, pair[kind])
  }
}
for (const { code, prompt, runs } of study.prosodySweep) {
  assert.equal(prompt, getSceneRows('chai', code)[1].line)
  for (const run of runs) clip(questionId(code, run), code, prompt, run.pace, run.pitch, run)
  const filename = code + '-1-model-clear.wav'
  collect(code + '-reply', 'voices/' + filename, '.private/release-audio/' + filename)
}
const ids = Object.keys(index).filter(id => !id.endsWith('-reply'))
assert.equal(ids.length, 44)
assert.equal(Object.keys(index).length, 48)
assert.equal(new Set(ids.map(id => index[id].sha256)).size, 44)
const manifest = 'src/study-index.json'
if (exporting) {
  outputs.set(manifest, Buffer.from(JSON.stringify(index, null, 2) + '\n'))
  // A second export must be bit-identical. Never overwrite a reviewed capture.
  for (const [path, bytes] of outputs) {
    if (existsSync(path)) assert.equal(sha(readFileSync(path)), sha(bytes), 'Existing file differs at ' + path)
  }
  for (const [path, bytes] of outputs) {
    if (!existsSync(path)) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, bytes, { flag: 'wx' })
    }
  }
}
assert.deepEqual(index, JSON.parse(readFileSync(manifest, 'utf8')))
assert.deepEqual(readdirSync(join(root, 'practice/study')).sort(), ids.map(id => id + '.wav').sort())
const cuts = ids.filter(id => index[id].skippedMs)
console.log('Verified 44 synthetic study WAVs, four separate scene replies and their SHA-256 digests.')
console.log(cuts.length + ' recordings have a long quiet edge. The preview skips ' +
  cuts.reduce((sum, id) => sum + index[id].skippedMs, 0) + ' ms in total (rounded per clip).')
