// A local, read-only review. Do not log provider data, CLI arguments or raw errors.
import { pathToFileURL } from 'node:url'
import diagnostics from '../src/diagnostics.json' with { type: 'json' }
import orders from '../src/mohan-orders.json' with { type: 'json' }
import { chaiReceipt } from '../src/vendor-dialogue.js'
import { checkIds, samvaadTests } from './samvaad-tests.mjs'
import { behaviorCoverage, indexBehaviors, mohanChecks, settings } from './voice-agent.mjs'
import { contrastSuite } from './mohan-contrast.mjs'
import { reviewWorksheetResult } from './worksheet-trial.mjs'

const usage = [
  'node server/agent-coverage.mjs             Review three public Hindi cases offline.',
  'node server/agent-coverage.mjs --read-case  Read one completed case using the local environment.',
  'See docs/AGENT_COVERAGE.md. Never put a key or ID on the command line.'
].join('\n')
const missing = 'Ungraded means a check was requested but no verdict was returned.'
const absent = 'Not requested means the test did not ask about that outcome.'

// Only messages defined here may reach the terminal.
class ReviewError extends Error {}
function requireReview(ok, message) {
  if (!ok) throw new ReviewError(message)
}

// Read the approved excerpts directly. Do not reconstruct a provider response
// or assume that the amount on the menu is what the agent actually said.
function publicReport() {
  const original = diagnostics.samvaadVoiceAgent
  const first = original.testsApi
  const definitions = contrastSuite('mohan').test_cases
  const changed = 'The reviewed Hindi materials changed. Check the saved cases before teaching this lesson.'
  requireReview(original.mode === 'simulated' && orders.mode === 'simulated' &&
    original.savedChecks === mohanChecks.length && original.savedChecks === 3 &&
    original.verdicts.length === 1 && original.verdicts[0].check === 'Asked how much sugar to add' &&
    original.verdicts[0].status === 'pass' && first.reportedChecks === 1 && first.ungradedChecks === 2, changed)

  function bill(opening, lines, expectedQuote, turn) {
    const change = lines.find(line => line.sourceTurn === 4)
    const quote = lines.find(line => line.sourceTurn === turn)
    requireReview(change?.role === 'user' && quote?.role === 'assistant', changed)
    const heard = quote.text.endsWith('दस रुपये हुए।') ? 10 : quote.text.endsWith('बीस रुपये हुआ।') ? 20 : null
    const menu = chaiReceipt([opening, change.text].map(content => ({ role: 'user', content })), 'बिल?')
    requireReview(menu && heard !== null && heard === expectedQuote, changed)
    const result = heard === menu.total ? 'matches' : 'check the difference'
    return `  Turn ${turn} · quoted ₹${heard} · menu ₹${menu.total} · ${result}`
  }

  const output = [
    'GullyLingo · Sarvam Voice Agents · Offline review',
    'A, B and C use three Hindi text simulations voiced separately. The follow-up is text only.',
    '',
    'A · Change two teas to one',
    '  Mohan passed the sugar check. The corrected order and bill were ungraded.',
    bill(first.order.text, original.transcriptExcerpts, first.totalRupees, 7)
  ]
  let requested = original.savedChecks
  let reported = first.reportedChecks
  for (const [i, key] of ['split', 'both'].entries()) {
    const item = orders[key]
    const checks = definitions[i].expected_behaviors
    requireReview(checks.length === 1 && item.check === checks[0].description && item.verdict === 'pass', changed)
    requested += checks.length
    reported++
    output.push('', i === 0 ? 'B · Less sugar in one of two' : 'C · Less sugar in both',
      i === 0 ? '  Price check passed. Sweetness check not requested.' : '  Sweetness check passed. Price check not requested.',
      bill(orders.openingOrder, item.lines, item.quotedRupees, 5))
  }
  const repeat = reviewWorksheetResult()
  output.push('', `A to C · ${reported} of ${requested} requested checks received verdicts. ${requested - reported} ungraded.`,
    missing, absent, '', 'New conversation · same two-tea scenario as C, using the teacher draft',
    `  Sugar ${repeat.sugar} · price ${repeat.price} · quoted ₹${repeat.quoted} · menu ₹${repeat.due}`,
    `Across four conversations · ${reported + 2} of ${requested + 2} checks received verdicts. The two missing grades are still missing.`,
    'The words changed too. A new conversation cannot regrade the old reply.',
    '', 'Ask the class which extra check would catch the wrong bill in C.',
    'Listen and compare the orders at https://xibbax.github.io/GullyLingo/mohan/')
  return output.join('\n')
}

const mismatch = 'The case, suite, agent version or execution counts do not match. Review the selected run.'
const invalid = 'Cannot match the saved checks to the returned grades. Review the labels and verdicts privately.'

function selectedCase(suite, run, ref) {
  requireReview(run?.run_id === ref.runId && run.test_suite_id === ref.suiteId &&
    run.app_id === ref.appId && run.app_version === ref.version && ['suite', 'test_case'].includes(run.scope), mismatch)
  requireReview(run.status === 'completed' && run.completed_executions === run.total_executions,
    'This run is incomplete or failed. Select a completed run.')
  const rows = run.test_cases
  requireReview(Array.isArray(rows) && (run.scope !== 'test_case' || rows.length === 1) &&
    Number.isSafeInteger(run.frequency) && run.frequency > 0 && Number.isSafeInteger(run.total_executions) &&
    rows.length * run.frequency === run.total_executions &&
    rows.every(row => row?.total_executions === run.frequency) &&
    new Set(rows.map(row => row.test_case_id)).size === rows.length, mismatch)
  const row = rows.find(item => item.test_case_id === ref.caseId)
  requireReview(row && suite?.test_suite_id === ref.suiteId && (suite.app_id == null || suite.app_id === ref.appId) &&
    Array.isArray(suite.test_cases), mismatch)
  // GET suite returns the current definition, not a historical snapshot.
  const instant = value => typeof value === 'string' && /T.*(Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN
  const lastEdit = instant(suite.updated_at)
  const started = instant(run.created_at)
  requireReview(lastEdit <= started,
    'Cannot verify that the suite predates the run. Check for later edits or missing timestamps.')
  const matches = suite.test_cases.filter(item => item?.test_case_id === ref.caseId)
  requireReview(matches.length === 1 && typeof row.test_case_name === 'string' &&
    row.test_case_name.trim() && matches[0].name === row.test_case_name, mismatch)
  const guards = suite.global_guardrails ?? []
  requireReview(Array.isArray(guards) && guards.every(g => typeof g === 'string' && g.trim()), invalid)
  indexBehaviors(matches[0].expected_behaviors)
  return { expected: matches[0].expected_behaviors, name: matches[0].name, guards: guards.length > 0 }
}

function caseReport(results, ref, selected, frequency) {
  const runs = results?.executions
  requireReview(results?.run_id === ref.runId && results.test_case_id === ref.caseId &&
    Array.isArray(runs) && runs.length === frequency, mismatch)
  const counts = () => ({ pass: 0, fail: 0, ungraded: 0 })
  const checks = selected.expected.map(counts)
  const guard = counts()
  const seen = new Set()
  let reported = 0
  for (const execution of runs) {
    const index = execution?.frequency_index
    requireReview(Number.isInteger(index) && index >= 0 && index < frequency && !seen.has(index) &&
      execution.run_id === ref.runId && execution.test_suite_id === ref.suiteId &&
      execution.test_case_id === ref.caseId && execution.test_case_name === selected.name, mismatch)
    seen.add(index)
    const grades = behaviorCoverage(selected.expected, execution.evaluation_results)
    requireReview(selected.guards || grades.guardrails === null, invalid)
    grades.statuses.forEach((status, i) => { checks[i][status]++ })
    guard[grades.guardrails ?? 'ungraded']++
    reported += grades.reported
  }
  const summary = row => `${row.pass} passed · ${row.fail} failed · ${row.ungraded} ungraded`
  const total = checks.length * frequency
  return [
    'Sarvam Voice Agents · Completed case · Read only',
    `Executions reviewed · ${frequency}`,
    'Match each number to its place in the saved list of behaviours.',
    ...checks.map((row, i) => `Check ${i + 1} · ${summary(row)}`),
    `${reported} of ${total} requested verdicts returned. ${total - reported} ungraded.`,
    'Guardrails (separate) · ' + (selected.guards ? summary(guard) : 'not requested'),
    missing, absent, 'Compare the transcript privately with each outcome you care about.'
  ].join('\n')
}

async function readCase(env, request) {
  const config = settings(env)
  const rawVersion = env.SAMVAAD_APP_VERSION
  const ref = { appId: env.SAMVAAD_APP_ID, suiteId: config.suiteId, runId: config.runId,
    caseId: config.caseId, version: Number(rawVersion) }
  let client
  try {
    checkIds([ref.appId, ref.suiteId, ref.runId, ref.caseId])
    if (!Number.isSafeInteger(ref.version) || ref.version < 1 || String(ref.version) !== rawVersion ||
        typeof config.apiKey !== 'string' || !/^[\x21-\x7e]+$/.test(config.apiKey)) throw new Error()
    client = samvaadTests(config, request)
  } catch {
    throw new ReviewError('Check all eight local environment settings in docs/AGENT_COVERAGE.md.')
  }
  async function get(path) {
    try {
      return await client.get(path)
    } catch (error) {
      throw new ReviewError(error?.retryAfter
        ? 'Read limit reached. Respect Retry-After before trying again.'
        : 'Could not read the selected test. Check access, references and network connectivity.')
    }
  }
  const path = ref.suiteId + '/runs/' + ref.runId
  const suite = await get(ref.suiteId)
  const run = await get(path)
  const selected = selectedCase(suite, run, ref)
  const results = await get(path + '/test-cases/' + ref.caseId)
  return caseReport(results, ref, selected, run.frequency)
}

export async function coverageReport(args = [], env = {}, request = fetch) {
  try {
    if (!args.length) return { ok: true, output: publicReport() }
    if (args.length === 1 && args[0] === '--read-case') {
      return { ok: true, output: await readCase(env, request) }
    }
    return { ok: args.length === 1 && args[0] === '--help', output: usage }
  } catch (error) {
    return { ok: false, output: error instanceof ReviewError ? error.message : invalid }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await coverageReport(process.argv.slice(2), process.env)
  if (report.ok) console.log(report.output)
  else {
    console.error(report.output)
    process.exitCode = 1
  }
}
