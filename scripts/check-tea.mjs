import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import table from '../docs/tea-replies.json' with { type: 'json' }
import { applyTeaReply } from '../src/order-repair.js'

// Hash the parsed data so checkout line endings don't change the evidence.
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const stamp = 'a07f4850bff8b0ff3494152f21fb707a44f69f8df6e68fb7d70deb4ffe29b749'
const choices = ['one', 'split', 'both']

function predict(apply, text) {
  const { result } = apply(text)
  assert.ok(result === null || choices.includes(result), 'Unexpected tea result')
  return result === null ? 'clarify' : result
}

export function replayTea(apply = applyTeaReply) {
  assert.equal(sha256(JSON.stringify(table)), stamp, 'Frozen tea evidence changed')
  return ['development', 'evaluation'].map(name => {
    const all = table[name].map(values => {
      assert.equal(values.length, table.columns.length)
      return Object.fromEntries(table.columns.map((key, i) => [key, values[i]]))
    })
    const rows = all.filter(row => row.exclude === null)
    const excluded = all.filter(row => row.exclude !== null)
    for (const row of rows) {
      assert.equal(row.writer, row.reviewer, row.id)
      row.current = predict(apply, row.text)
    }
    return { name, rows, excluded }
  })
}

export function scoreTea(rows, run) {
  const counts = { completed: 0, missed: 0, wrong: 0, clarified: 0, unsafe: 0 }
  for (const row of rows) {
    const result = row[run]
    assert.ok(choices.includes(result) || result === 'clarify', row.id)
    if (row.writer === 'clarify') counts[result === 'clarify' ? 'clarified' : 'unsafe']++
    else if (result === 'clarify') counts.missed++
    else if (result === row.writer) counts.completed++
    else counts.wrong++
  }
  return counts
}

export function changes(rows, before, after) {
  const changed = rows.filter(row => row[before] !== row[after])
  const gained = changed.filter(row => row[after] === row.writer)
  const lost = changed.filter(row => row[before] === row.writer)
  return { changed, gained, lost }
}

const firstPass = '8254ec5bea3e926023111bd98a3b182105b5f489'
const moduleUrl = bytes => 'data:text/javascript;base64,' + bytes.toString('base64')

function verifiedBlob(commit, name, hashes) {
  const bytes = execFileSync('git', ['--no-replace-objects', 'cat-file', 'blob',
    commit + ':src/' + name], {
    cwd: new URL('../', import.meta.url), windowsHide: true, maxBuffer: 64 * 1024,
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }
  })
  assert.equal(sha256(bytes), hashes[name], 'Unexpected archived source for ' + name)
  return bytes
}

async function verifyOriginal(sets) {
  // Both versions run entirely in memory after each file matches the digest
  // recorded before the first evaluation. The checkout stays on its own branch.
  const originalBytes = verifiedBlob(table.original.commit, 'order-repair.js', table.original.sha256)
  const firstBytes = verifiedBlob(firstPass, 'order-repair.js', table.firstPass.sha256)
  const grammar = verifiedBlob(firstPass, 'tea-phrases.js', table.firstPass.sha256)
  const firstSource = firstBytes.toString('utf8').replace("'./tea-phrases.js'", "'" + moduleUrl(grammar) + "'")
  const original = await import(moduleUrl(originalBytes))
  const candidate = await import(moduleUrl(Buffer.from(firstSource)))
  for (const { rows } of sets) {
    for (const row of rows) {
      assert.equal(predict(original.applyTeaReply, row.text), row.original, row.id)
      assert.equal(predict(candidate.applyTeaReply, row.text), row.firstPass, row.id)
    }
  }
  console.log('Reproduced all 115 included predictions for both 4.11 and the frozen first pass.')
}

function report({ name, rows, excluded }) {
  console.log(`\n${name} · ${rows.length} scored, ${excluded.length} excluded`)
  for (const [run, label] of [['original', 'Original 4.11'], ['firstPass', 'First pass'], ['current', 'Current retest']]) {
    const { completed, missed, wrong, clarified, unsafe } = scoreTea(rows, run)
    console.log(`  ${label}  ${completed}/${completed + missed + wrong} complete, ${missed} missed, ${wrong} wrong, ${clarified}/${clarified + unsafe} deferred, ${unsafe} unsafe`)
    if (run === 'current' && (wrong || unsafe)) process.exitCode = 1
  }
  const first = changes(rows, 'original', 'firstPass')
  const retest = changes(rows, 'firstPass', 'current')
  console.log(`  Original to first pass  ${first.gained.length} gained, ${first.lost.length} lost`)
  console.log(`  First pass to retest  ${retest.gained.length} gained, ${retest.lost.length} lost`)
  for (const row of retest.changed) {
    console.log(`    ${row.id}  ${row.firstPass} → ${row.current}  (expected ${row.writer})`)
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  assert.ok(!args.length || (args.length === 1 && args[0] === '--verify-original'), 'Use npm run check:tea [-- --verify-original]')
  const sets = replayTea()
  if (args.length) await verifyOriginal(sets)
  for (const set of sets) report(set)
}
