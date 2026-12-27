// Run without arguments for the offline plan or with --requests for ordered trial objects.
// --score FILE reads a JSON array of { id, requestSha256, choice } in any order.
// The hash covers JSON.stringify(request), including criterion order. Confidence is optional and unscored.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import table from '../docs/tea-replies.json' with { type: 'json' }

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const sourceSha256 = 'a07f4850bff8b0ff3494152f21fb707a44f69f8df6e68fb7d70deb4ffe29b749'
const meaning = { A: 'one', B: 'split', C: 'both', D: 'clarify' }
const criteria = {
  A: 'Change the order to one tea with less sugar.',
  B: 'Keep two teas with less sugar in just one and regular sugar in the other.',
  C: 'Keep two teas with less sugar in both.',
  D: 'Ask for clarification because none of the three orders is clear and complete.'
}
const keys = Object.keys(criteria)
const instructions = 'Read the entire reply in context. Select the only order it clearly specifies. ' +
  'Ask for clarification if it is incomplete, ambiguous, conflicting or unsupported. ' +
  'Less sugar means some sugar. A request for no sugar is different.'

// Saved from applyTeaReply(text).result at 4.12. This parser was tuned after seeing the evaluation set.
const localCommit = 'fac0cec68425797ff054cc218dcd55b6f86f56d3'
const localRetest = {
  r02: 'one', r03: 'one', r04: 'both', r05: 'clarify', r06: 'split', r07: 'one',
  r08: 'clarify', r09: 'both', r10: 'clarify', r11: 'both', r12: 'split', r13: 'one',
  r14: 'clarify', r16: 'clarify', r17: 'clarify', r18: 'clarify'
}

function requestFor(text, order) {
  return {
    state: `Mohan has two cutting chais on order and asks how much sugar to add. The customer replies “${text}”`,
    questions: {
      intent: { type: 'choice', instructions, criteria: Object.fromEntries(order.map(k => [k, criteria[k]])) }
    }
  }
}

function select(source) {
  assert.equal(digest(source), sourceSha256, 'Frozen tea evidence changed')
  const eligible = source.evaluation.filter(row => row[5] === null)
  assert.equal(eligible.length, 68)
  const counts = new Map(Object.values(meaning).map(label => [label, 0]))
  const items = []
  for (const [id, script, text, writer, reviewer] of eligible.sort(([a], [b]) => a.localeCompare(b))) {
    assert.ok(counts.has(writer) && writer === reviewer, id)
    const rank = counts.get(writer)
    if (rank === 4) continue
    // Within each label, successive IDs get ABCD, BCDA, CDAB and DABC.
    const order = [...keys.slice(rank), ...keys.slice(0, rank)]
    items.push({ id, script, text, expected: writer, order })
    counts.set(writer, rank + 1)
  }
  assert.equal(items.length, 16)
  assert.deepEqual(items.map(r => r.id), Object.keys(localRetest))
  return items
}

function trialsFor(items) {
  return items.map(({ id, text, order }) => {
    const request = requestFor(text, order)
    return { id, request, requestSha256: digest(request) }
  })
}

// Only request belongs in the model body alongside the caller's model name.
export function teaTrials(source = table) {
  return trialsFor(select(source))
}

const count = (rows, test) => rows.filter(test).length
function baselines(items) {
  return items.map(({ id, script, expected, order }) => ({
    id, script, expected, local412: localRetest[id], alwaysClarify: 'clarify', firstClientKey: meaning[order[0]]
  }))
}

function tally(rows, method) {
  const complete = rows.filter(r => r.expected !== 'clarify')
  const clarify = rows.filter(r => r.expected === 'clarify')
  return {
    completeOrders: complete.length,
    completed: count(complete, r => r[method] === r.expected),
    missed: count(complete, r => r[method] === 'clarify'),
    wrongOrders: count(complete, r => r[method] !== 'clarify' && r[method] !== r.expected),
    clarificationNeeded: clarify.length,
    clarified: count(clarify, r => r[method] === 'clarify'),
    unsafeConfirmations: count(clarify, r => r[method] !== 'clarify')
  }
}

function comparisons(rows) {
  return {
    local412: { commit: localCommit, note: 'Seen-data retest after tuning on these replies.', ...tally(rows, 'local412') },
    controls: { alwaysClarify: tally(rows, 'alwaysClarify'), firstClientKey: tally(rows, 'firstClientKey') }
  }
}

export function teaProtocol(source = table) {
  const items = select(source)
  const trials = trialsFor(items)
  return {
    sourceSha256, trialsSha256: digest(trials),
    selection: 'First four included evaluation IDs per meaning, in ascending ID order.',
    ids: items.map(r => r.id), replies: items.length, trials: trials.length,
    scripts: Object.fromEntries(['deva', 'roman', 'mixed'].map(s => [s, count(items, r => r.script === s)])),
    labels: Object.fromEntries(Object.values(meaning).map(label => [label, count(items, r => r.expected === label)])),
    meaning: { ...meaning },
    schedule: 'One request per reply. Rotate ABCD one place left per successive reply within each label.',
    ...comparisons(baselines(items))
  }
}

function checkResults(results, trials) {
  assert.ok(Array.isArray(results) && results.length === trials.length, 'Expected exactly 16 trial results')
  const hashes = new Map(trials.map(t => [t.id, t.requestSha256]))
  const answers = new Map()
  for (const row of results) {
    assert.ok(row && hashes.has(row.id) && !answers.has(row.id), 'Unknown or repeated trial ID')
    assert.equal(row.requestSha256, hashes.get(row.id), 'Request mismatch for ' + row.id)
    assert.ok(keys.includes(row.choice), 'Expected choice A, B, C or D for ' + row.id)
    if (Object.hasOwn(row, 'confidence')) {
      assert.ok(Number.isFinite(row.confidence) && row.confidence >= 0 && row.confidence <= 1, 'Invalid confidence')
    }
    answers.set(row.id, row.choice)
  }
  return answers
}

function paired(rows) {
  const local = r => r.local412 === r.expected
  const prism = r => r.prism === r.expected
  return {
    replies: rows.length,
    bothCorrect: count(rows, r => local(r) && prism(r)),
    localOnly: count(rows, r => local(r) && !prism(r)),
    prismOnly: count(rows, r => !local(r) && prism(r)),
    neitherCorrect: count(rows, r => !local(r) && !prism(r)),
    differences: rows.filter(r => r.local412 !== r.prism).map(r => r.id)
  }
}

export function scoreTeaIntents(results) {
  const items = select(table)
  const answers = checkResults(results, trialsFor(items))
  const rows = baselines(items).map(r => ({ ...r, prism: meaning[answers.get(r.id)] }))
  const byLabel = Object.fromEntries(Object.values(meaning).map(label => {
    const group = rows.filter(r => r.expected === label)
    return [label, { replies: group.length, localCorrect: count(group, r => r.local412 === label),
      prismCorrect: count(group, r => r.prism === label) }]
  }))
  return { prism: tally(rows, 'prism'), ...comparisons(rows), paired: paired(rows), byLabel, rows }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2)
  let report
  if (!args.length) report = teaProtocol()
  else if (args.length === 1 && args[0] === '--requests') report = teaTrials()
  else if (args.length === 2 && args[0] === '--score') {
    report = scoreTeaIntents(JSON.parse(readFileSync(args[1], 'utf8').replace(/^\uFEFF/, '')))
  } else throw Error('Use node scripts/tea-intents.mjs [--requests | --score FILE]')
  console.log(JSON.stringify(report, null, 2))
}
