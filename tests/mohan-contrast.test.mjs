import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { duration } from '../server/benchmark.mjs'
import { applyTeaReply, START_TEA } from '../src/order-repair.js'
import { contrastSuite, startContrast, readContrast, verifyContrast } from '../server/mohan-contrast.mjs'
import { samvaadTests } from '../server/samvaad-tests.mjs'

const scope = { orgId: 'team', workspaceId: 'space', apiKey: 'unit-mock' }
function saved() {
  const suite = contrastSuite('mohan')
  suite.test_suite_id = 'practice'
  suite.test_cases.forEach((c, i) => { c.test_case_id = 'case-' + i })
  return suite
}

test('Voice Agents publishes an isolated suite and two bounded simulations with one POST per step', async () => {
  const history = []
  const root = 'https://apps.sarvam.ai/api/evals/v1/team/space/test-suites'
  const replies = [
    { test_suite_id: 'practice' }, saved(),
    { test_suite_id: 'practice', scope: 'suite', run_id: 'example' }
  ]
  const client = samvaadTests(scope, async (url, opts) => {
    history.push([url, opts.method])
    assert.equal(opts.headers['X-API-Key'], scope.apiKey)
    assert.equal(opts.redirect, 'error')
    if (opts.method === 'POST') {
      const body = JSON.parse(opts.body)
      assert.equal(opts.headers['Content-Type'], 'application/json')
      assert.equal(opts.body.includes(scope.apiKey), false)
      if (url === root) {
        assert.equal(Object.hasOwn(body, 'app_id'), false)
        assert.equal(body.test_cases.length, 2)
        assert.ok(body.test_cases.every(c => c.max_turns === 10 && c.expected_behaviors.length === 1))
      } else {
        assert.equal(body.app_id, 'mohan')
        assert.equal(body.app_version, 1)
        assert.equal(body.frequency, 1)
        assert.equal(body.on_end_eval, true)
      }
    }
    return Response.json(replies.shift())
  })
  const { test_suite_id: id } = await client.createSuite(contrastSuite('mohan'))
  assert.equal(await startContrast(client, 'mohan', id), 'example')
  assert.deepEqual(history, [[root,'POST'], [root + '/practice','GET'], [root + '/practice/runs','POST']])
})

test('a changed test, extra cases, overrides or an unrelated agent block the run', async () => {
  for (const alter of [
    s => { s.app_id = 'other' }, s => { s.test_suite_id = 'other' },
    s => { s.test_cases.push(s.test_cases[0]) }, s => { s.test_cases[0].max_turns++ },
    s => { s.test_cases[0].test_case_id = 'case-1' }, s => { s.test_cases[0].user_scenario += 'other' },
    s => { s.test_cases[1].expected_behaviors[0].description = 'unrelated' },
    s => { s.test_cases[0].expected_behaviors[0].name = 'Guardrails' },
    s => { s.test_cases[1].variable_overrides = [{ name: 'location', value: 'other' }] },
    s => { s.global_guardrails = ['other'] }
  ]) {
    const suite = saved()
    alter(suite)
    let posts = 0
    const client = { get: async () => suite, runSuite: () => { ++posts } }
    await assert.rejects(startContrast(client, 'mohan', 'practice'))
    assert.equal(posts, 0)
  }
})

test('no automatic retries on failure and no secrets in the reported error', async () => {
  let posts = 0
  const client = samvaadTests(scope, async () => {
    ++posts
    return new Response('unit-mock', { status: 402 })
  })
  await assert.rejects(client.createSuite(contrastSuite('mohan')), /^Error: Voice Agents returned HTTP 402\.$/)
  assert.throws(() => client.runSuite('../other', {}), /reference/)
  assert.equal(posts, 1)
})

const published = JSON.parse(readFileSync('src/mohan-orders.json', 'utf8'))
const refs = { appId: 'mohan', runId: 'example', suiteId: 'practice' }

function sample() {
  const suite = saved()
  const run = {
    test_suite_id: 'practice', run_id: 'example', scope: 'suite', app_id: 'mohan',
    app_version: 1, frequency: 1, status: 'completed', created_at: '2026-12-26T23:30:00Z',
    total_executions: 2, completed_executions: 2, created_by: { id: 'private-caller' },
    test_cases: suite.test_cases.map(row => ({
      test_case_id: row.test_case_id, test_case_name: row.name, total_executions: 1
    }))
  }
  const results = suite.test_cases.map((c, i) => ({
    run_id: run.run_id, test_case_id: c.test_case_id,
    executions: [{
      test_suite_id: run.test_suite_id, run_id: run.run_id, test_case_id: c.test_case_id, test_case_name: c.name,
      transcript: [
        { role: 'assistant', content: 'hello' }, { role: 'user', content: published.openingOrder },
        ...published[i === 0 ? 'split' : 'both'].lines.map(line => ({ role: line.role, content: line.text }))
      ],
      interaction_id: 'private-id',
      evaluation_results: [{ name: c.expected_behaviors[0].description, verdict: 'Pass', reasoning: 'private-reason' }]
    }]
  }))
  const calls = []
  const client = samvaadTests(scope, async (url, options) => {
    assert.equal(options.method, 'GET')
    calls.push(new URL(url).pathname.split('test-suites/')[1])
    return Response.json([run, suite, ...results][calls.length - 1])
  })
  return { client, run, suite, results, calls }
}

test('two named Samvaad checks pass while one spoken quote differs from the menu', async () => {
  const { client, calls } = sample()
  const review = await readContrast(client, refs)
  const base = 'practice/runs/example'
  assert.deepEqual(calls, [base, 'practice', base + '/test-cases/case-0', base + '/test-cases/case-1'])
  assert.doesNotMatch(JSON.stringify(review), /private-|_id|reasoning|workspace|_key/)
  assert.deepEqual(verifyContrast(review, published), [
    { key: 'split', verdict: 'pass', quote: 20, menu: 20, matches: true },
    { key: 'both', verdict: 'pass', quote: 10, menu: 20, matches: false }
  ])
})

test('short Samvaad labels preserve the independent bill check without entering the public review', async () => {
  const { suite, results, client } = sample()
  const label = 'private-quoted-total'
  suite.test_cases[0].expected_behaviors[0].name = label
  results[0].executions[0].evaluation_results[0].name = label
  const review = await readContrast(client, refs)
  assert.doesNotMatch(JSON.stringify(review), /private-/)
  assert.deepEqual(verifyContrast(review, published).map(row => row.matches), [true, false])
})

test('an unfinished run cannot supply an answer and mismatched executions are rejected', async () => {
  const pending = sample()
  pending.run.status = 'running'
  assert.equal(await readContrast(pending.client, refs), null)
  assert.equal(pending.calls.length, 1)
  for (const mutate of [
    d => { d.run.status = 'failed' }, d => { d.run.scope = 'test_case' },
    d => { d.run.run_id = 'different' }, d => { d.run.app_version = 2 },
    d => { d.run.completed_executions = 1 }, d => { d.run.frequency = 2 },
    d => { d.results[1] = d.results[0] }, d => { d.results[1].executions.push({}) },
    d => { d.results[0].executions[0].test_suite_id = 'wrong' },
    d => { d.results[0].executions[0].evaluation_results[0].name = 'Similar sounding check' }
  ]) {
    const changed = sample()
    mutate(changed)
    await assert.rejects(readContrast(changed.client, refs))
  }
})

test('an edited grade, speaker, price, outcome or excerpt requires fresh review', async () => {
  for (const mutate of [
    (r, p) => { p.both.quotedRupees = 20 }, (r, p) => { p.split.lowSugarCups = 2 },
    (r, p) => { p.split.check = p.both.check }, (r, p) => { p.cups = 1 },
    r => { r.experiments[1].status = 'ungraded' }, r => { r.experiments[0].status = 'fail' },
    r => { r.experiments[0].turns[3].text += ' more' }, r => { r.experiments[1].turns[4].role = 'user' },
    r => { r.experiments[1].turns[4].text = 'बीस रुपये हुए।' },
    r => { r.experiments[1].turns[3].sourceTurn = 3 }
  ]) {
    const r = await readContrast(sample().client, refs)
    const local = structuredClone(published)
    mutate(r, local)
    assert.throws(() => verifyContrast(r, local))
  }
})

test('all six simulated excerpts and the separate suggested line have the reviewed WAVs', () => {
  const rows = [...published.split.lines, ...published.both.lines, published.suggestedReply]
  assert.equal(rows.length, 7)
  assert.equal(new Set(rows.map(row => row.key)).size, 7)
  assert.equal(new Set(rows.map(row => row.sha256)).size, 7)
  assert.equal(Object.hasOwn(published.suggestedReply, 'sourceTurn'), false)
  for (const row of rows) {
    const audio = readFileSync('public/practice/chai-' + row.key + '.wav')
    assert.equal(createHash('sha256').update(audio).digest('hex'), row.sha256)
    assert.equal(duration(audio).clipMs, row.ms)
    assert.equal(audio.readUInt32LE(24), 22050)
    assert.ok([row.english, row.text, row.roman].every(s => s.trim().length > 5))
  }
})

test('the customer can express one, one of two, or both in either script', () => {
  for (const [plan, texts] of Object.entries({
    one: ['Ek hi kar dijiye, cheeni kam.', 'एक ही, चीनी कम', 'एक ही चाय कम चीनी'],
    split: ['एक में चीनी कम', 'ek mein chini kam', 'एक में कम, दूसरी में नॉर्मल', 'एक कप में चीनी कम',
      'ek mein cheeni kam, doosri mein normal', 'in one cup less sugar', 'cheeni kam ek mein',
      published.split.lines[1].text, published.split.lines[1].roman],
    both: ['दोनों में चीनी कम', 'dono mein cheeni kam', 'दोनों में कम', 'both with less sugar', 'less sugar in both', 'चीनी कम दोनों में',
      published.both.lines[1].text, published.both.lines[1].roman]
  })) {
    for (const text of texts) {
      const applied = applyTeaReply(text)
      assert.equal(applied.result, plan, text)
      assert.equal(applied.order.cups, plan === 'one' ? 1 : 2, text)
    }
  }
})

test('two partial replies complete an order in either direction and can change the earlier choice', () => {
  for (const [choice, words] of [['one','ek hi'], ['split','एक में'], ['both','दोनों में']]) {
    for (const turns of [[words, 'चीनी कम'], ['cheeni kam', words]]) {
      const first = applyTeaReply(turns[0])
      assert.equal(first.result, null)
      const next = applyTeaReply(turns[1], first.order)
      assert.equal(next.result, choice)
      const replacement = applyTeaReply(choice === 'one' ? 'ek mein' : 'एक ही', next.order)
      assert.equal(replacement.result, choice === 'one' ? 'split' : 'one')
    }
  }
})

test('the exercise does not infer a choice from a negation, question, unit or extra item', () => {
  for (const before of [START_TEA, applyTeaReply('चीनी कम').order, applyTeaReply('ek mein').order]) {
    for (const text of [
      'दोनों में चीनी कम नहीं', 'एक में चीनी कम मत डालना', 'dono mein zyada', 'ek mein?',
      'एक चम्मच चीनी', 'ek mein cheeni kam aur ek coffee', 'ek mein ek spoon', 'ek hi ya dono',
      'make one more', 'sugar free', 'one?', 'एक नहीं', null, {}, '', 'dono'.padEnd(210)
    ]) {
      const reply = applyTeaReply(text, before)
      assert.equal(reply.result, null, String(text))
      assert.equal(reply.order, before, String(text))
    }
  }
})
