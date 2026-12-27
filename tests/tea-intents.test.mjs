import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { teaProtocol, teaTrials, scoreTeaIntents } from '../scripts/tea-intents.mjs'
import source from '../docs/tea-replies.json' with { type: 'json' }
import saved from '../docs/tea-intent-answers.json' with { type: 'json' }

const labels = { one: 'A', split: 'B', both: 'C', clarify: 'D' }

test('the saved Prism run reproduces all five differences without a request', () => {
  const { prism, paired, rows } = scoreTeaIntents(saved)
  assert.deepEqual(prism, {
    completeOrders: 12, completed: 11, missed: 0, wrongOrders: 1,
    clarificationNeeded: 4, clarified: 3, unsafeConfirmations: 1
  })
  assert.deepEqual(paired, {
    replies: 16, bothCorrect: 11, localOnly: 2, prismOnly: 3, neitherCorrect: 0,
    differences: ['r08', 'r10', 'r13', 'r14', 'r17']
  })
  assert.deepEqual(rows.filter(r => r.prism !== r.expected).map(r => [r.id, r.expected, r.prism]),
    [['r10', 'clarify', 'split'], ['r13', 'one', 'both']])
  for (const entry of saved) {
    assert.deepEqual(Object.keys(entry).sort(), ['choice', 'confidence', 'id', 'requestSha256'])
    assert.ok(Number.isFinite(entry.confidence))
  }
})

const eligible = source.evaluation.filter(row => row[5] === null)
const selected = Object.keys(labels).flatMap(label => eligible.filter(r => r[3] === label).slice(0, 4))
const expected = new Map(selected.map(row => [row[0], labels[row[3]]]))
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

test('the 16 replies and their 16 request bodies are fixed before any answers', () => {
  const plan = teaProtocol()
  assert.equal(eligible.length, 68)
  assert.deepEqual(plan.ids, [...expected.keys()].sort())
  assert.deepEqual(plan.scripts, { deva: 4, roman: 6, mixed: 6 })
  assert.deepEqual(plan.labels, { one: 4, split: 4, both: 4, clarify: 4 })
  assert.equal(plan.trials, 16)
  assert.equal(plan.trialsSha256, '664a21950729ac36c3b401a37c8458880cbb201a42f208d53ef7aa77169c7deb')
  assert.equal(sha(teaTrials()), plan.trialsSha256)
  const altered = structuredClone(source)
  altered.evaluation[1][2] += ' '
  assert.throws(() => teaTrials(altered), /Frozen tea evidence/)
})

test('only the raw reply and criterion order vary in the requests, with no IDs or target field', () => {
  const trials = teaTrials()
  const template = trials[0].request.questions.intent
  const positions = new Map(Object.keys(labels).map(k => [k, []]))
  assert.deepEqual(trials.map(t => t.id), [...expected.keys()].sort())
  assert.equal(new Set(trials.map(t => t.request.state)).size, 16)
  for (const [id, , text, label] of selected) {
    const trial = trials.find(t => t.id === id)
    assert.equal(trial.requestSha256, sha(trial.request))
    assert.deepEqual(trial.request, {
      state: `Mohan has two cutting chais on order and asks how much sugar to add. The customer replies “${text}”`,
      questions: { intent: { type: 'choice', instructions: template.instructions, criteria: template.criteria } }
    })
    const keys = Object.keys(trial.request.questions.intent.criteria)
    positions.get(label).push(keys.indexOf(labels[label]))
  }
  for (const slots of positions.values()) assert.deepEqual(slots.sort(), [0, 1, 2, 3])
})

// These scoring fixtures exist only in memory and never represent model responses.
function fixture(choose) {
  return teaTrials().map(({ id, request, requestSha256 }) => ({
    id, requestSha256, choice: choose(id, Object.keys(request.questions.intent.criteria))
  }))
}

test('the two transcript-free controls agree in total matches but differ in unsafe guesses', () => {
  const { controls } = teaProtocol()
  assert.deepEqual(controls.alwaysClarify, {
    completeOrders: 12, completed: 0, missed: 12, wrongOrders: 0,
    clarificationNeeded: 4, clarified: 4, unsafeConfirmations: 0
  })
  assert.deepEqual(controls.firstClientKey, {
    completeOrders: 12, completed: 3, missed: 3, wrongOrders: 6,
    clarificationNeeded: 4, clarified: 1, unsafeConfirmations: 3
  })
  assert.deepEqual(scoreTeaIntents(fixture(() => 'D')).prism, controls.alwaysClarify)
  assert.deepEqual(scoreTeaIntents(fixture((_, order) => order[0])).prism, controls.firstClientKey)
})

test('the recorded 4.12 retest misses three complete orders and defers all four unclear replies', () => {
  const { rows, local412 } = scoreTeaIntents(fixture(() => 'D'))
  assert.deepEqual(local412, teaProtocol().local412)
  assert.equal(local412.commit, 'fac0cec68425797ff054cc218dcd55b6f86f56d3')
  assert.match(local412.note, /retest/)
  assert.deepEqual([local412.completed, local412.missed, local412.wrongOrders], [9, 3, 0])
  assert.deepEqual([local412.clarified, local412.unsafeConfirmations], [4, 0])
  assert.deepEqual(rows.filter(r => r.local412 !== r.expected).map(r => r.id), ['r08', 'r14', 'r17'])
})

test('paired scoring separates wrong orders, deferrals and unsafe confirmations on the same IDs', () => {
  const changes = { r02: 'D', r03: 'B', r05: 'A', r14: 'D', r17: 'B' }
  const answers = fixture(id => changes[id] ?? expected.get(id))
  const score = scoreTeaIntents(answers)
  assert.deepEqual(score, scoreTeaIntents([...answers].reverse()))
  assert.deepEqual(score.prism, {
    completeOrders: 12, completed: 8, missed: 2, wrongOrders: 2,
    clarificationNeeded: 4, clarified: 3, unsafeConfirmations: 1
  })
  assert.deepEqual(score.byLabel.one, { replies: 4, localCorrect: 4, prismCorrect: 2 })
  assert.deepEqual(score.byLabel.clarify, { replies: 4, localCorrect: 4, prismCorrect: 3 })
  assert.deepEqual(score.paired, {
    replies: 16, bothCorrect: 10, localOnly: 3, prismOnly: 1, neitherCorrect: 2,
    differences: ['r02', 'r03', 'r05', 'r08', 'r17']
  })
})

test('unmatched trials, duplicate IDs, bad hashes and invalid or missing decisions fail closed', () => {
  const results = fixture(() => 'D')
  const replace = change => scoreTeaIntents([{ ...results[0], ...change }, ...results.slice(1)])
  assert.throws(() => scoreTeaIntents(results.slice(1)), /exactly 16/)
  assert.throws(() => replace(results[1]), /Unknown or repeated/)
  assert.throws(() => replace({ id: 'r01-1' }), /Unknown or repeated/)
  assert.throws(() => replace({ requestSha256: results[1].requestSha256 }), /Request mismatch/)
  for (const choice of [null, '', 'clarify', 'a', 'E', undefined]) assert.throws(() => replace({ choice }), /Expected choice/)
  assert.throws(() => replace({ confidence: 1.1 }), /Invalid confidence/)
  assert.deepEqual(replace({ confidence: 0.5 }), scoreTeaIntents(results))
})
