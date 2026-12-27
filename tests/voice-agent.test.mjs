import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { behaviorCoverage, buildExercise, readVoiceAgentRun, settings, mohanChecks } from '../server/voice-agent.mjs'

const session = JSON.parse(readFileSync('src/diagnostics.json', 'utf8')).samvaadVoiceAgent
const ids = { apiKey: 'local-test-placeholder', orgId: 'org', workspaceId: 'space', suiteId: 'suite', runId: 'run', caseId: 'test' }

function sample() {
  const scenario = {
    name: session.test, test_case_id: 'test',
    expected_behaviors: mohanChecks.map(description => ({description}))
  }
  const run = { run_id: 'run', app_id: 'mohan', app_version: 1, test_suite_id: 'suite',
    created_at: '2026-12-26T05:44:26Z', status: 'completed', scope: 'test_case', test_cases: [{test_case_id: 'test'}] }
  const suite = { test_suite_id: 'suite', app_id: 'mohan', test_cases: [scenario] }
  const { order, bill } = session.testsApi
  const conversation = [...session.transcriptExcerpts, order, bill].sort((a,b) => a.sourceTurn - b.sourceTurn)
  const execution = {
    run_id: 'run', test_case_id: 'test', test_suite_id: 'suite', test_case_name: scenario.name,
    evaluation_results: [{ name: mohanChecks[0], verdict: 'Pass', reasoning: 'Private text is excluded' }],
    transcript: [{role: 'assistant', content: 'Private greeting'}, ...conversation.map(line => ({
      role: line.role, content: line.text + (line.key === 'total' ? ' Private suffix' : '')
    }))]
  }
  const results = { run_id: 'run', test_case_id: 'test', executions: [execution] }
  return { scenario, suite, run, execution, results }
}

test('Samvaad reads only the pinned suite, completed run and test results', async () => {
  const {suite,run,results} = sample()
  const paths = []
  const data = await readVoiceAgentRun(ids, async (url, opts) => {
    const u = new URL(url)
    assert.equal(u.origin, 'https://apps.sarvam.ai')
    assert.equal(opts.method, 'GET')
    assert.equal(opts.headers['X-API-Key'], ids.apiKey)
    assert.equal(opts.redirect, 'error')
    assert.equal(u.search,'')
    paths.push(u.pathname)
    return Response.json([suite,run,results][paths.length - 1])
  })
  const root = '/api/evals/v1/org/space/test-suites/suite'
  assert.deepEqual(paths,[root, root+'/runs/run', root+'/runs/run/test-cases/test'])
  const exercise = buildExercise(session,data)
  assert.deepEqual(exercise, session)
  assert.doesNotMatch(JSON.stringify(exercise), /Private|interaction_id|run_id|apiKey|workspace|created_by|test_suite_id|reasoning/)
  assert.equal(exercise.testsApi.totalRupees,10)
  assert.equal(exercise.testsApi.ungradedChecks,2)
})

test('no credentials are sent to other origins or printed on an upstream failure', async () => {
  let calls = 0
  const deny = () => { calls++; throw new Error('local-test-placeholder') }
  await assert.rejects(readVoiceAgentRun(settings({}),deny), /key/)
  await assert.rejects(readVoiceAgentRun({...ids,runId:'../other'},deny),/reference/)
  assert.equal(calls,0)
  await assert.rejects(readVoiceAgentRun(ids,deny),/^Error: Could not reach the Voice Agents Tests API\.$/)
  assert.equal(calls,1)
  await assert.rejects(readVoiceAgentRun(ids,async () => new Response('private', {
    status:429, headers:{'Retry-After':'90'}
  })), /Wait 90 seconds/)
})

test('a mismatched, incomplete or repeated execution never replaces the approved exercise', async () => {
  for (const mutation of [
    f => { f.suite.test_suite_id = 'wrong' },
    f => { f.run.app_id = 'wrong' },
    f => { f.run.status = 'running' },
    f => { f.run.test_cases = [] },
    f => { f.results.executions.push(f.execution) },
    f => { f.execution.run_id = 'different' }
  ]) {
    const fixture = sample()
    mutation(fixture)
    const answers = [fixture.suite,fixture.run,fixture.results]
    await assert.rejects(readVoiceAgentRun(ids,async () => Response.json(answers.shift())))
  }
})

test('changed utterances, speaker swaps and grade changes require review', () => {
  for (const mutation of [
    f => { f.execution.transcript[3].role = 'assistant' },
    f => { f.execution.transcript[2].content += ' Personally identifying words' },
    f => { f.execution.transcript[6].content = 'Wrong total' },
    f => { f.execution.evaluation_results[0].verdict = 'Fail' },
    f => { f.execution.evaluation_results.push({name:'New behavior',verdict:'Pass'}) },
    f => { f.scenario.expected_behaviors.pop() },
    f => { f.run.app_version = 2 },
    f => { f.scenario.expected_behaviors[0].description = f.execution.evaluation_results[0].name = 'Never asks about sugar' },
    f => { f.scenario.expected_behaviors[1].description = 'Accepts a third drink' },
    f => { f.scenario.expected_behaviors[2].description = 'Asks for twenty rupees' }
  ]) {
    const fixture = sample()
    mutation(fixture)
    assert.throws(() => buildExercise(session,fixture))
  }
})

test('Mohan has one reported pass and two ungraded checks, even with a Guardrails result', () => {
  const { scenario, execution } = sample()
  const grades = execution.evaluation_results
  const saved = scenario.expected_behaviors
  assert.deepEqual(behaviorCoverage(saved, grades), {
    statuses: ['pass', 'ungraded', 'ungraded'], reported: 1, ungraded: 2, guardrails: null
  })
  const guard = { name: 'Guardrails', verdict: 'Fail' }
  const summary = behaviorCoverage(saved, [guard, ...grades])
  assert.deepEqual(summary, {
    statuses: ['pass', 'ungraded', 'ungraded'], reported: 1, ungraded: 2, guardrails: 'fail'
  })
  assert.doesNotMatch(JSON.stringify(summary), /sugar|Private text|Quotes/)
  assert.equal(behaviorCoverage(saved, []).ungraded, 3)
})

test('out-of-order behavior names match saved positions and a failed check still counts as graded', () => {
  const { expected_behaviors: saved } = sample().scenario
  const grades = [2, 0, 1].map(i => ({ name: saved[i].description, verdict: i === 1 ? 'Fail' : 'Pass' }))
  assert.deepEqual(behaviorCoverage(saved, grades), {
    statuses: ['pass', 'fail', 'pass'], reported: 3, ungraded: 0, guardrails: null
  })
  assert.deepEqual(behaviorCoverage(saved, [grades[0]]).statuses, ['ungraded', 'ungraded', 'pass'])
})

test('short result names and legacy descriptions resolve to the same saved checks', () => {
  const saved = [
    { name: 'Ask about sugar', description: mohanChecks[0] },
    { name: 'Revised count', description: mohanChecks[1] },
    { name: 'Café bill', description: mohanChecks[2] }
  ]
  const grades = [
    { name: 'Cafe\u0301   bill', verdict: 'Fail' },
    { name: 'Guardrails', verdict: 'Pass' },
    { name: mohanChecks[0], verdict: 'Pass' }
  ]
  assert.deepEqual(behaviorCoverage(saved, grades), {
    statuses: ['pass', 'ungraded', 'fail'], reported: 2, ungraded: 1, guardrails: 'pass'
  })
})

test('a short label cannot replace a reviewed description or change which behavior passed', () => {
  const fixture = sample()
  const saved = fixture.scenario.expected_behaviors
  saved[0].name = 'Private sugar check'
  saved[1].name = 'Private cup count'
  const grade = fixture.execution.evaluation_results[0]
  grade.name = saved[0].name
  assert.deepEqual(buildExercise(session, fixture), session)
  grade.name = saved[1].name
  assert.throws(() => buildExercise(session, fixture), /checks changed/)
  grade.name = saved[0].name
  saved[0].description = 'Silently assigns a sugar preference.'
  assert.throws(() => buildExercise(session, fixture), /checks changed/)
})

test('aliases cannot cross checks or report the same check twice', () => {
  const first = { name: 'private-mock-name', description: 'private-mock-description' }
  const second = { name: 'Count', description: 'Confirms the number of cups.' }
  const grade = name => ({ name, verdict: 'Pass' })
  for (const [expected, results] of [
    [[first, { ...second, name: '  ' + first.name }], []],
    [[first, { ...second, name: first.description }], []],
    [[first, { ...second, description: first.name }], []],
    [[first, { ...second, description: first.description }], []],
    [[first], [grade(first.name), grade(first.description)]],
    [[first], [grade(first.description), grade(first.name)]],
    ...['Guardrails', '  ', 123, {}].map(name => [[{ ...first, name }], []])
  ]) {
    assert.throws(() => behaviorCoverage(expected, results), error => {
      assert.doesNotMatch(error.message, /private-mock/)
      return true
    })
  }
})

test('ambiguous evaluation metadata is rejected without disclosing test text or reasons', () => {
  const secret = 'private-mock-test-label'
  const saved = [{ description: secret }]
  const grade = { name: secret, verdict: 'Pass', reasoning: 'private-mock-reason' }
  const guard = { name: 'Guardrails', verdict: 'Pass' }
  for (const [expected, results] of [
    [[], []], [null, []], [saved, null], [[{}], []],
    [[...saved, { description: ' ' + secret }], [grade]], [saved, [grade, grade]],
    [saved, [guard, guard]], [[{ description: 'Guardrails' }], [guard]],
    [saved, [{ ...grade, name: secret + ' changed' }]], [saved, [{ ...grade, verdict: 'indeterminate' }]]
  ]) {
    assert.throws(() => behaviorCoverage(expected, results), error => {
      assert.doesNotMatch(error.message, /private-mock/)
      return true
    })
  }
})
