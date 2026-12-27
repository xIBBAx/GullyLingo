import test from 'node:test'
import assert from 'node:assert/strict'
import { caseCDraft } from '../mohan/checks.js'
import { contrastSuite } from '../server/mohan-contrast.mjs'
import { inspectTrial, readTrial, reviewWorksheetResult, startTrial, worksheetSuite } from '../server/worksheet-trial.mjs'
import excerpt from '../src/worksheet-result.json' with { type: 'json' }

const ids = { suiteId: 'worksheet', appId: 'mohan', caseId: 'twoChecks', runId: 'example' }
const draft = () => caseCDraft({ sugar: true, price: true })

test('the follow-up has a fresh price, two grades and three bounded excerpts', () => {
  const review = { appVersion: 1, createdAt: '2026-12-27T09:00:00Z', sugar: 'pass', price: 'pass', turns: [] }
  for (const t of excerpt.turns) review.turns[t.sourceTurn - 1] = structuredClone(t)
  assert.deepEqual(reviewWorksheetResult(excerpt, review), { quoted: 20, due: 20, sugar: 'pass', price: 'pass' })
  review.turns[4].text += ' extra'
  assert.throws(() => reviewWorksheetResult(excerpt, review))
  for (const change of [
    r => { r.turns[2].text = r.turns[2].text.replace('बीस', 'दस') },
    r => { r.turns[1].text = 'एक में चीनी कम' },
    r => { r.turns[2].role = 'user' },
    r => { r.price = 'ungraded' },
    r => { r.sugar = 'fail' }
  ]) {
    const altered = structuredClone(excerpt)
    change(altered)
    assert.throws(() => reviewWorksheetResult(altered))
  }
})
const savedSuite = () => {
  const suite = worksheetSuite(draft())
  suite.test_suite_id = ids.suiteId
  suite.test_cases[0].test_case_id = ids.caseId
  return suite
}
const prepare = (suite, list = { total: 0, items: [] }) => ({
  get: async path => path === ids.suiteId ? suite : list
})

test('the publisher accepts only the exact two-check worksheet and preserves the original scenario', () => {
  const saved = worksheetSuite(draft())
  assert.deepEqual(saved.test_cases, draft().test_cases)
  assert.equal(saved.test_cases[0].user_scenario, contrastSuite(ids.appId).test_cases[1].user_scenario)
  assert.equal(saved.test_cases[0].expected_behaviors.length, 2)
  assert.notEqual(saved.name, draft().name)
  assert.throws(() => worksheetSuite({ ...draft(), arbitrary: 'extra' }))
  assert.throws(() => worksheetSuite(caseCDraft({ price: true })))
  assert.throws(() => worksheetSuite(null))
})

test('a modified suite, more runs or a lock failure prevent any simulation', async () => {
  let writes = 0
  const runSuite = async () => { writes++ }
  for (const change of [
    s => { s.test_suite_id = 'other' }, s => { s.app_id = 'other' },
    s => { s.test_cases.push(s.test_cases[0]) }, s => { s.test_cases[0].max_turns++ },
    s => { s.test_cases[0].user_scenario += 'X' }, s => { s.global_guardrails = ['extra'] },
    s => { s.test_cases[0].expected_behaviors[0].name = 'Changed' },
    s => { s.test_cases[0].expected_behaviors[1].description = 'Different' }
  ]) {
    const saved = savedSuite()
    change(saved)
    await assert.rejects(startTrial({ ...prepare(saved), runSuite }, ids, () => {}))
  }
  await assert.rejects(inspectTrial(prepare(savedSuite(), { total: 1, items: [{}] }), ids.suiteId))
  await assert.rejects(startTrial({ ...prepare(savedSuite()), runSuite }, ids, () => { throw Error('Locked') }))
  assert.equal(writes, 0)
})

test('one locked, versioned text simulation with no retry on ambiguous response', async () => {
  const events = []
  const client = {
    ...prepare(savedSuite()),
    async runSuite(id, body) {
      events.push('send')
      assert.equal(id, ids.suiteId)
      assert.equal(body.app_id, ids.appId)
      assert.equal(body.app_version, 1)
      assert.equal(body.frequency, 1)
      assert.equal(body.on_end_eval, true)
      return { test_suite_id: id, run_id: ids.runId, scope: 'suite' }
    }
  }
  assert.deepEqual(await startTrial(client, ids, () => events.push('lock')), ids)
  assert.deepEqual(events, ['lock', 'send'])
  client.runSuite = async () => { events.push('timeout'); throw Error('No response') }
  await assert.rejects(startTrial(client, ids, () => events.push('lock')), /No response/)
  assert.deepEqual(events, ['lock', 'send', 'lock', 'timeout'])
})

test('price and sweetness grades are keyed by name and never inferred from the reply', async () => {
  const suite = savedSuite()
  const shared = { run_id: ids.runId, test_suite_id: ids.suiteId }
  const scenario = { test_case_id: ids.caseId, test_case_name: suite.test_cases[0].name }
  const run = { ...shared, app_id: ids.appId, app_version: 1, scope: 'suite', frequency: 1,
    status: 'completed', created_at: 'example', total_executions: 1, completed_executions: 1,
    test_cases: [{ ...scenario, total_executions: 1 }] }
  const execution = { ...shared, ...scenario, transcript: [{ role: 'assistant', content: 'Example' }],
    evaluation_results: [{ name: 'Total for two teas', verdict: 'Fail', explanation: 'private' },
      { name: 'Less sugar in both', verdict: 'Pass' }] }
  const client = { get: async path => path === ids.suiteId ? suite : path.endsWith(ids.runId) ? run :
    { ...shared, ...scenario, executions: [execution] } }
  const review = await readTrial(client, ids)
  assert.equal(review.sugar, 'pass')
  assert.equal(review.price, 'fail')
  assert.ok(!JSON.stringify(review).includes('private'))
  execution.evaluation_results.shift()
  assert.equal((await readTrial(client, ids)).price, 'ungraded')
  execution.test_case_id = 'other'
  await assert.rejects(readTrial(client, ids))
  run.status = 'running'
  assert.equal(await readTrial(client, ids), null)
  run.app_version++
  await assert.rejects(readTrial(client, ids))
})
