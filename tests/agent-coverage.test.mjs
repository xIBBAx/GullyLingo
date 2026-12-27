import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { coverageReport } from '../server/agent-coverage.mjs'

// Inject responses for the documented Tests API shapes. Every sensitive
// field has a marker, including values that can occur only on failure.
const env = {
  SAMVAAD_API_KEY: 'hidden-test-key', SAMVAAD_ORG_ID: 'hidden-test-org',
  SAMVAAD_WORKSPACE_ID: 'hidden-test-space', SAMVAAD_APP_ID: 'hidden-test-app',
  SAMVAAD_APP_VERSION: '3', SAMVAAD_TEST_SUITE_ID: 'hidden-test-suite',
  SAMVAAD_RUN_ID: 'hidden-test-run', SAMVAAD_TEST_CASE_ID: 'hidden-test-case'
}
const mode = ['--read-case']
const safe = report => assert.doesNotMatch(JSON.stringify(report), /hidden-test|https:\/\/apps\.sarvam|interaction_id|test_suite_id|X-API-Key/i)
function sample() {
  const suiteId = env.SAMVAAD_TEST_SUITE_ID
  const runId = env.SAMVAAD_RUN_ID
  const caseId = env.SAMVAAD_TEST_CASE_ID
  const checks = ['quantity', 'price', 'sugar'].map(key => ({
    name: 'hidden-test-' + key, description: 'hidden-test-description-' + key
  }))
  const item = { test_case_id: caseId, name: 'hidden-test-name',
    user_scenario: 'hidden-test-prompt', expected_behaviors: checks }
  const suite = {
    test_suite_id: suiteId, app_id: null, updated_at: '2026-12-26T12:00:00+05:30',
    test_cases: [item, { ...item, test_case_id: 'hidden-test-other', name: 'hidden-test-other-name' }],
    global_guardrails: ['hidden-test-rule']
  }
  const run = {
    run_id: runId, test_suite_id: suiteId, app_id: env.SAMVAAD_APP_ID, app_version: 3,
    created_at: '2026-12-26T07:00:00Z', scope: 'suite', status: 'completed',
    frequency: 2, completed_executions: 4, total_executions: 4,
    test_cases: suite.test_cases.map(c => ({
      test_case_id: c.test_case_id, test_case_name: c.name, total_executions: 2
    }))
  }
  const grade = (name, verdict) => ({ name, verdict, reasoning: 'hidden-test-reason' })
  const results = {
    run_id: runId, test_case_id: caseId,
    executions: [1, 0].map(index => ({
      frequency_index: index, run_id: runId, test_case_id: caseId, test_suite_id: suiteId,
      test_case_name: item.name, interaction_id: 'hidden-test-interaction-' + index,
      transcript: [{ role: 'user', content: 'hidden-test-conversation' }],
      evaluation_results: index === 1
        ? [grade(checks[1].name, 'Fail'), grade('Guardrails', 'Fail'), grade(checks[0].name, 'Pass')]
        : [grade(checks[0].description, 'Pass')]
    }))
  }
  const calls = []
  const request = async (url, options) => {
    calls.push({ url, options })
    return Response.json([suite, run, results][calls.length - 1])
  }
  return { request, calls, suite, item, run, results }
}

test('offline teaching report uses three real excerpts, separates missing and unrequested grades, and needs no environment', async () => {
  const { request, calls } = sample()
  const result = await coverageReport([], new Proxy({}, { get: () => assert.fail('environment read') }), request)
  assert.equal(result.ok, true)
  assert.equal(calls.length, 0)
  assert.match(result.output, /corrected order and bill were ungraded/)
  assert.match(result.output, /Sweetness check not requested/)
  assert.match(result.output, /Price check not requested/)
  assert.match(result.output, /Turn 7 · quoted ₹10 · menu ₹10/)
  assert.match(result.output, /Turn 5 · quoted ₹20 · menu ₹20/)
  assert.match(result.output, /Turn 5 · quoted ₹10 · menu ₹20/)
  assert.match(result.output, /3 of 5 requested checks received verdicts. 2 ungraded/)
  assert.match(result.output, /Sugar pass · price pass · quoted ₹20 · menu ₹20/)
  assert.match(result.output, /Across four conversations · 5 of 7 checks received verdicts/)
  const cli = fileURLToPath(new URL('../server/agent-coverage.mjs', import.meta.url))
  const processResult = spawnSync(process.execPath, [cli], { env: {}, encoding: 'utf8' })
  assert.equal(processResult.status, 0)
  assert.equal(processResult.stderr, '')
  assert.equal(processResult.stdout.trim(), result.output)
})

test('only one explicit completed case is read and the report contains counts in saved order', async () => {
  const { request, calls } = sample()
  const report = await coverageReport(mode, env, request)
  safe(report)
  assert.equal(report.ok, true)
  assert.match(report.output, /Check 1 · 2 passed · 0 failed · 0 ungraded/)
  assert.match(report.output, /Check 2 · 0 passed · 1 failed · 1 ungraded/)
  assert.match(report.output, /Check 3 · 0 passed · 0 failed · 2 ungraded/)
  assert.match(report.output, /3 of 6 requested verdicts returned. 3 ungraded/)
  assert.match(report.output, /Guardrails \(separate\) · 0 passed · 1 failed · 1 ungraded/)
  const suite = 'https://apps.sarvam.ai/api/evals/v1/hidden-test-org/hidden-test-space/test-suites/hidden-test-suite'
  const run = suite + '/runs/hidden-test-run'
  assert.deepEqual(calls.map(c => c.url), [suite, run, run + '/test-cases/hidden-test-case'])
  for (const { options } of calls) {
    assert.equal(options.method, 'GET')
    assert.equal(options.body, undefined)
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers['X-API-Key'], env.SAMVAAD_API_KEY)
  }
})

test('a single-case run can have no returned grades and no requested guardrails', async () => {
  const { request, suite, run, results } = sample()
  suite.app_id = run.app_id
  suite.global_guardrails = []
  run.scope = 'test_case'
  run.test_cases.pop()
  run.total_executions = run.completed_executions = run.frequency
  for (const execution of results.executions) execution.evaluation_results = []
  const report = await coverageReport(mode, env, request)
  safe(report)
  assert.equal(report.ok, true)
  assert.match(report.output, /0 of 6 requested verdicts returned. 6 ungraded/)
  assert.match(report.output, /Guardrails \(separate\) · not requested/)
})

test('missing settings, unsafe references and unexpected arguments cause no network requests or echoes', async () => {
  const { request, calls } = sample()
  for (const args of [['--read-case', 'hidden-test-unwanted'], ['--run-once'], ['hidden-test-url'], ['--help']]) {
    const report = await coverageReport(args, env, request)
    safe(report)
    assert.equal(report.ok, args[0] === '--help')
  }
  for (const patch of [
    ...Object.keys(env).map(key => ({ [key]: undefined })),
    { SAMVAAD_TEST_CASE_ID: '../hidden-test-escape' }, { SAMVAAD_API_KEY: 'hidden-test-\r\n' },
    { SAMVAAD_APP_VERSION: '0' }, { SAMVAAD_APP_VERSION: '2e3' }
  ]) {
    const result = await coverageReport(mode, { ...env, ...patch }, request)
    safe(result)
    assert.equal(result.ok, false)
  }
  assert.equal(calls.length, 0)
})

test('an incomplete, ambiguous or changed definition stops before downloading private result details', async () => {
  for (const alter of [
    f => { f.run.app_id = 'hidden-test-wrong' }, f => { f.suite.app_id = 'hidden-test-wrong' },
    f => { f.run.app_version++ }, f => { f.run.scope = 'test_case' },
    f => { f.run.status = 'running' }, f => { f.run.status = 'failed' },
    f => { f.run.completed_executions-- }, f => { f.run.test_cases[0].total_executions-- },
    f => { f.run.test_cases[1].test_case_id = f.item.test_case_id },
    f => { f.suite.test_cases.push(f.item) }, f => { f.suite.test_suite_id = 'hidden-test-other' },
    f => { f.run.run_id = 'hidden-test-other' }, f => { f.item.name += ' changed' },
    f => { f.suite.updated_at = '2026-12-26T07:00:01Z' }, f => { delete f.run.created_at },
    f => { f.item.expected_behaviors[0].name = f.item.expected_behaviors[1].description }
  ]) {
    const fixture = sample()
    alter(fixture)
    const report = await coverageReport(mode, env, fixture.request)
    safe(report)
    assert.equal(report.ok, false)
    assert.ok(fixture.calls.length < 3)
  }
})

test('misattributed, partial and duplicate executions or grades never produce a partial report', async () => {
  for (const alter of [
    f => { f.results.test_case_id = 'hidden-test-other' }, f => { f.results.executions.pop() },
    (f, x) => { x.test_suite_id = 'hidden-test-other' }, (f, x) => { x.run_id = 'hidden-test-wrong' },
    (f, x) => { x.test_case_id = 'hidden-test-other' }, (f, x) => { x.test_case_name += ' changed' },
    (f, x) => { x.frequency_index = 0 }, (f, x) => { x.frequency_index = 2 },
    (f, x) => { x.evaluation_results[0].name = 'hidden-test-unknown' },
    (f, x) => { x.evaluation_results[0].verdict = 'hidden-test-unknown' },
    (f, x) => { x.evaluation_results.push(x.evaluation_results[1]) },
    (f, x) => { x.evaluation_results.push(f.results.executions[1].evaluation_results[0]) },
    (f, x) => { delete x.evaluation_results }, f => { f.suite.global_guardrails = [] }
  ]) {
    const fixture = sample()
    alter(fixture, fixture.results.executions[0])
    const report = await coverageReport(mode, env, fixture.request)
    safe(report)
    assert.equal(report.ok, false)
    assert.doesNotMatch(report.output, /Check 1|requested verdicts returned/)
  }
})

test('transport, malformed JSON and rate-limit responses are sanitized without retrying', async () => {
  for (const failure of [
    () => { throw Error('hidden-test-failure') },
    () => new Response('hidden-test-server', { status: 503 }),
    () => new Response('hidden-test-limit', { status: 429, headers: { 'Retry-After': 'hidden-test-wait' } }),
    () => new Response('hidden-test-invalid-json')
  ]) {
    const fixture = sample()
    let attempts = 0
    const report = await coverageReport(mode, env, (url, options) =>
      ++attempts === 3 ? failure() : fixture.request(url, options))
    safe(report)
    assert.equal(report.ok, false)
    assert.equal(attempts, 3)
  }
})
