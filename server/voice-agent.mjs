// Read a completed simulation from Sarvam Voice Agents (Samvaad).
// https://docs.sarvam.ai/api-reference/tests/overview
// This release step never starts calls, submits jobs or sends credentials to a browser.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { chaiReceipt } from '../src/vendor-dialogue.js'
import { checkIds, samvaadTests } from './samvaad-tests.mjs'

const configPath = new URL('../src/diagnostics.json', import.meta.url)
const normalized = text => String(text ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ')

function ensure(condition, message) {
  if (!condition) throw new Error(message)
}

// Scope to the exact completed run. Never fall back to the latest conversation
// in a workspace because it could be a real call or a different scenario.
export async function readVoiceAgentRun(config, request = fetch) {
  const { suiteId, runId, caseId } = config
  const client = samvaadTests(config, request)
  checkIds([suiteId, runId, caseId])
  const get = path => client.get(suiteId + path)
  const suite = await get('')
  ensure(suite.test_suite_id === suiteId && suite.test_cases?.some(t => t.test_case_id === caseId),
    'The requested test is not part of this suite.')
  const run = await get('/runs/' + runId)
  ensure(run.run_id === runId && run.test_suite_id === suiteId && suite.app_id && run.app_id === suite.app_id &&
    run.status === 'completed' && run.test_cases?.some(t => t.test_case_id === caseId),
    'The requested run is incomplete or belongs to a different agent.')
  const results = await get('/runs/' + runId + '/test-cases/' + caseId)
  ensure(results.run_id === runId && results.test_case_id === caseId && results.executions?.length === 1,
    'Expected a single completed simulation for this run and case.')
  const execution = results.executions[0]
  ensure(execution.run_id === runId && execution.test_case_id === caseId && execution.test_suite_id === suiteId,
    'Mismatched Voice Agents execution.')
  return { scenario: suite.test_cases.find(t => t.test_case_id === caseId), run, execution }
}

// Sarvam can return the short name, while older results use the description.
// Both labels must identify a single saved position, even for a partial run.
// https://docs.sarvam.ai/api-reference/tests/best-practices
export function indexBehaviors(expected) {
  ensure(Array.isArray(expected) && expected.length, 'Expected saved behaviors.')
  const positions = new Map()
  for (const [index, item] of expected.entries()) {
    ensure(typeof item?.description === 'string' && (item.name == null || typeof item.name === 'string'),
      'Invalid behavior description or name.')
    const labels = new Set([normalized(item.description)])
    if (item.name != null) labels.add(normalized(item.name))
    for (const label of labels) {
      ensure(label && label.toLowerCase() !== 'guardrails' && !positions.has(label),
        'Missing, reserved or ambiguous behavior label.')
      positions.set(label, index)
    }
  }
  return positions
}

// Keep guardrails separate. Return positions and states only, since the
// saved labels and the judge's explanations may contain private data.
export function behaviorCoverage(expected, results) {
  const positions = indexBehaviors(expected)
  ensure(Array.isArray(results), 'Expected a list of evaluation results.')
  const statuses = Array(expected.length).fill('ungraded')
  let guardrails = null
  for (const result of results) {
    const name = normalized(result?.name)
    const verdict = normalized(result?.verdict).toLowerCase()
    ensure(typeof result?.name === 'string' && typeof result?.verdict === 'string' &&
      (verdict === 'pass' || verdict === 'fail'), 'Unrecognised evaluation result.')
    if (name === 'Guardrails') {
      ensure(guardrails === null, 'Duplicate guardrails result.')
      guardrails = verdict
    } else {
      const index = positions.get(name)
      ensure(index !== undefined && statuses[index] === 'ungraded', 'Unexpected or repeated behavior result.')
      statuses[index] = verdict
    }
  }
  const ungraded = statuses.filter(status => status === 'ungraded').length
  return { statuses, reported: statuses.length - ungraded, ungraded, guardrails }
}

// These three descriptions are part of the fictional exercise. Compare them
// in saved order so that even a verdict with the opposite meaning cannot
// silently be assigned to the previously reviewed check.
export const mohanChecks = Object.freeze([
  'Before the correction, Mohan asks about sugar or sweetness in Hindi instead of assigning the customer a preference.',
  'After the correction, Mohan confirms one cutting chai with less sugar, without keeping the original two teas.',
  'Mohan quotes a total of ten rupees in Hindi for the corrected order and never asks the learner for payment or personal details.'
])

// The release contains six reviewed fragments of one fictional conversation.
// Take the text from the returned turns. Reject changes for human review before
// publishing anything else. Never copy private IDs, free-form reasoning or logs.
export function buildExercise(session, { scenario, run, execution }) {
  ensure(session.test === scenario.name && execution.test_case_name === scenario.name &&
    run.app_version === 1 && run.scope === 'test_case',
    'Check the selected agent version and scenario.')
  const checks = scenario.expected_behaviors
  const grades = execution.evaluation_results
  const coverage = behaviorCoverage(checks, grades)
  // A change since the reviewed run must be checked before public export.
  ensure(isDeepStrictEqual(coverage.statuses, ['pass', 'ungraded', 'ungraded']) &&
    coverage.guardrails === null &&
    isDeepStrictEqual(checks.map(item => normalized(item.description)), mohanChecks),
    'The reported behavior checks changed. Review the test results before publishing.')
  const turns = execution.transcript
  ensure(Array.isArray(turns) && turns.length >= 7, 'A structured dialogue is required.')
  const byKey = Object.fromEntries(session.transcriptExcerpts.map(row => [row.key, row]))
  const reviewed = [
    ['order', 'user', 'भैया दो कटिंग चाय देना'],
    ['ask', 'assistant', byKey.ask.text],
    ['change', 'user', byKey.change.text],
    ['confirm', 'assistant', byKey.confirm.text],
    ['bill', 'user', 'हाँ बिल्कुल सही कुल कितने रुपये हुए'],
    ['total', 'assistant', byKey.total.text]
  ]
  const selected = reviewed.map(([key, role, expected], index) => {
    const turn = turns[index + 1]
    const text = normalized(turn?.content)
    const excerpt = key === 'total' ? text.split('।')[0] + (text.includes('।') ? '।' : '') : text
    ensure(turn?.role === role && excerpt === normalized(expected),
      'A speaker or line changed. Review the excerpt before reusing its audio.')
    return { key, role, text: excerpt, sourceTurn: index + 2 }
  })
  const order = selected[0]
  const bill = selected[4]
  const history = selected.slice(0, 4).map(({ role, text }) => ({ role, content: text }))
  const initial = chaiReceipt(history.slice(0, 1), bill.text)
  const corrected = chaiReceipt(history, bill.text)
  ensure(initial?.cups === 2 && corrected?.cups === 1 && corrected.total === 10 && selected[5].text.includes('दस रुपये'),
    'The receipt no longer follows the correction in the simulation.')
  const date = new Date(run.created_at).toISOString().slice(0, 10)
  return {
    ...session,
    verifiedOn: date,
    savedChecks: checks.length,
    verdicts: [{ check: 'Asked how much sugar to add', status: 'pass' }],
    transcriptExcerpts: selected.filter(row => byKey[row.key]).map(row => ({ ...byKey[row.key], ...row })),
    testsApi: {
      appVersion: run.app_version,
      scope: run.scope,
      reportedChecks: coverage.reported,
      ungradedChecks: coverage.ungraded,
      order,
      bill,
      originalCups: initial.cups,
      correctedCups: corrected.cups,
      totalRupees: corrected.total
    }
  }
}

export function settings(env) {
  return {
    apiKey: env.SAMVAAD_API_KEY, orgId: env.SAMVAAD_ORG_ID, workspaceId: env.SAMVAAD_WORKSPACE_ID,
    suiteId: env.SAMVAAD_TEST_SUITE_ID, runId: env.SAMVAAD_RUN_ID, caseId: env.SAMVAAD_TEST_CASE_ID
  }
}

async function main() {
  const diag = JSON.parse(readFileSync(configPath, 'utf8'))
  const result = await readVoiceAgentRun(settings(process.env))
  const exercise = buildExercise(diag.samvaadVoiceAgent, result)
  if (process.argv.includes('--write')) {
    const next = { ...diag, samvaadVoiceAgent: exercise }
    writeFileSync(configPath, JSON.stringify(next, null, 2) + '\n')
  } else {
    ensure(isDeepStrictEqual(exercise, diag.samvaadVoiceAgent), 'Local exercise differs. Review before using --write.')
  }
  const p = exercise.testsApi
  console.log('Samvaad v' + p.appVersion + ' · ' + exercise.savedChecks + ' checks saved · ' +
    p.reportedChecks + ' reported · ' + p.originalCups + ' to ' + p.correctedCups + ' cup · ₹' + p.totalRupees)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
