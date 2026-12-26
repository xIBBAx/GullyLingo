import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildExercise, readVoiceAgentRun, settings } from '../server/voice-agent.mjs'

const session = JSON.parse(readFileSync('src/diagnostics.json', 'utf8')).samvaadVoiceAgent
const ids = { apiKey: 'local-test-placeholder', orgId: 'org', workspaceId: 'space', suiteId: 'suite', runId: 'run', caseId: 'test' }

function sample() {
  const scenario = {
    name: session.test, test_case_id: 'test',
    expected_behaviors: ['Asks about sugar', 'Accepts the correction', 'Quotes ₹10'].map(description => ({description}))
  }
  const run = { run_id: 'run', app_id: 'mohan', app_version: 1, test_suite_id: 'suite',
    created_at: '2026-12-26T05:44:26Z', status: 'completed', scope: 'test_case', test_cases: [{test_case_id: 'test'}] }
  const suite = { test_suite_id: 'suite', app_id: 'mohan', test_cases: [scenario] }
  const { order, bill } = session.testsApi
  const conversation = [...session.transcriptExcerpts, order, bill].sort((a,b) => a.sourceTurn - b.sourceTurn)
  const execution = {
    run_id: 'run', test_case_id: 'test', test_suite_id: 'suite', test_case_name: scenario.name,
    evaluation_results: [{ name: 'Asks about sugar', verdict: 'Pass', reasoning: 'Private text is excluded' }],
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
    f => { f.scenario.expected_behaviors.pop() }
  ]) {
    const fixture = sample()
    mutation(fixture)
    assert.throws(() => buildExercise(session,fixture))
  }
})
