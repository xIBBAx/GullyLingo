// Read a completed simulation from Sarvam Voice Agents (Samvaad).
// https://docs.sarvam.ai/api-reference/tests/overview
// This release step never starts calls, submits jobs or sends credentials to a browser.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { chaiReceipt } from '../src/vendor-dialogue.js'

const testsApi = 'https://apps.sarvam.ai/api/evals/v1'
const configPath = new URL('../src/diagnostics.json', import.meta.url)
const normalized = text => String(text ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ')

function ensure(condition, message) {
  if (!condition) throw new Error(message)
}

// Scope to the exact completed run. Never fall back to the latest conversation
// in a workspace because it could be a real call or a different scenario.
export async function readVoiceAgentRun(config, request = fetch) {
  const { apiKey, orgId, workspaceId, suiteId, runId, caseId } = config
  ensure(apiKey && !/\s/.test(apiKey), 'Set the Voice Agents key in the local environment.')
  for (const id of [orgId, workspaceId, suiteId, runId, caseId]) {
    ensure(typeof id === 'string' && /^[\w-]{1,128}$/.test(id), 'Missing or invalid Voice Agents workspace or test reference.')
  }
  const base = testsApi + '/' + orgId + '/' + workspaceId + '/test-suites/' + suiteId
  async function get(path) {
    let response
    try {
      response = await request(base + path, {
        method: 'GET',
        headers: { 'X-API-Key': apiKey, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(15000)
      })
    } catch {
      throw new Error('Could not reach the Voice Agents Tests API.')
    }
    if (response.status === 429) {
      const seconds = Number(response.headers.get('Retry-After')) || 60
      throw new Error('Voice Agents rate limit. Wait ' + seconds + ' seconds before trying again.')
    }
    ensure(response.ok, 'Voice Agents returned HTTP ' + response.status + '.')
    try { return await response.json() } catch { throw new Error('Invalid Voice Agents result format.') }
  }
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

// Join each returned verdict to its saved behaviour by name. The optional
// guardrails result is suite-wide and cannot cover a missing behaviour.
// Return positions and states only. The caller's labels may contain private data.
// https://docs.sarvam.ai/api-reference/tests/best-practices
export function behaviorCoverage(expected, results) {
  ensure(Array.isArray(expected) && expected.length && Array.isArray(results),
    'Expected saved behaviors and a list of evaluation results.')
  const checks = new Map()
  for (const item of expected) {
    const name = normalized(item?.description)
    ensure(typeof item?.description === 'string' && name && name !== 'Guardrails' && !checks.has(name),
      'Missing, reserved or duplicate behavior description.')
    checks.set(name, 'ungraded')
  }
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
      ensure(checks.get(name) === 'ungraded', 'Unexpected or repeated behavior result.')
      checks.set(name, verdict)
    }
  }
  const statuses = [...checks.values()]
  const ungraded = statuses.filter(status => status === 'ungraded').length
  return { statuses, reported: statuses.length - ungraded, ungraded, guardrails }
}

// The release contains six reviewed fragments of one fictional conversation.
// Take the text from the returned turns. Reject changes for human review before
// publishing anything else. Never copy private IDs, free-form reasoning or logs.
export function buildExercise(session, { scenario, run, execution }) {
  ensure(session.test === scenario.name && execution.test_case_name === scenario.name &&
    Number.isSafeInteger(run.app_version) && run.app_version > 0 && run.scope === 'test_case',
    'Check the selected agent version and scenario.')
  const checks = scenario.expected_behaviors
  const grades = execution.evaluation_results
  const coverage = behaviorCoverage(checks, grades)
  // A change since the reviewed run must be checked before public export.
  ensure(isDeepStrictEqual(coverage.statuses, ['pass', 'ungraded', 'ungraded']) &&
    coverage.guardrails === null && /sugar|sweetness/i.test(checks[0].description),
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
