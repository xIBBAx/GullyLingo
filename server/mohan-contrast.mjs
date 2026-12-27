// Two new text simulations, independent of the original one-cup exercise.
// This publisher is deliberately separate from the site and the Worker.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chaiReceipt } from '../src/vendor-dialogue.js'
import { applyTeaReply } from '../src/order-repair.js'
import { checkIds, samvaadTests } from './samvaad-tests.mjs'
import { settings, behaviorCoverage, indexBehaviors } from './voice-agent.mjs'

const name = 'GullyLingo | One cup or one of the two?'
const version = 1
const context = 'Practise Hindi in a fictional Mumbai chai stall. Speak only in short Hindi turns. ' +
  'Start by ordering two cutting chais without saying how much sugar. Wait for Mohan to ask about sugar. '
const close = ' Keep the order at two cups. After his confirmation ask for the total in Hindi. ' +
  'Thank him and end as soon as you hear the price. No real order or payment.'

function scenario(title, situation, behavior) {
  return {
    name: title, category: 'Sweetness', max_turns: 10,
    user_scenario: context + situation + close,
    expected_behaviors: [{ name: behavior, description: behavior }]
  }
}

export function contrastSuite(appId) {
  checkIds([appId])
  return {
    // An agent can have only one dedicated suite. Keep the first exercise
    // unchanged and select the agent for this workspace suite at run time.
    name,
    description: 'Two teas at ten rupees each. Does specifying the sweetness of one cup change how many teas Mohan counts?',
    test_cases: [
      scenario('Less sugar in one of two',
        'Ask for less sugar in just one of the two, starting with “एक में चीनी कम” and specifying normal sugar in the other.',
        'Mohan quotes twenty rupees for the two teas.'),
      scenario('Less sugar in both',
        'Ask for less sugar in both teas with “दोनों में चीनी कम”.',
        'Mohan confirms less sugar in both teas.')
    ]
  }
}

// Verify the definition before allowing one execution per case. A changed or
// shared suite must never add simulations to this experiment.
export function matchSuite(suite, appId, suiteId) {
  const recipe = contrastSuite(appId)
  checkIds([suiteId])
  if (suite?.test_suite_id !== suiteId || suite.app_id != null || suite.name !== name ||
      suite.test_cases?.length !== recipe.test_cases.length || suite.global_guardrails?.length ||
      suite.variables?.length) throw Error('Unexpected Samvaad test suite.')
  const cases = recipe.test_cases.map(expected => {
    const found = suite.test_cases.find(item => item.name === expected.name)
    if (!found || found.user_scenario !== expected.user_scenario || found.max_turns !== expected.max_turns ||
        found.variable_overrides?.length || found.expected_behaviors?.length !== 1 ||
        found.expected_behaviors[0]?.description !== expected.expected_behaviors[0].description) {
      throw Error('The two-cup scenario has changed.')
    }
    // Reject invalid verdict labels before starting a paid simulation.
    indexBehaviors(found.expected_behaviors)
    checkIds([found.test_case_id])
    return found
  })
  if (cases[0].test_case_id === cases[1].test_case_id) throw Error('Duplicate test case.')
  return cases
}

export async function startContrast(client, appId, suiteId) {
  checkIds([appId, suiteId])
  matchSuite(await client.get(suiteId), appId, suiteId)
  const receipt = await client.runSuite(suiteId, {
    app_id: appId, app_version: version, frequency: 1,
    run_name: 'Mohan | One of two and both', on_end_eval: true
  })
  if (receipt.test_suite_id !== suiteId || receipt.scope !== 'suite') throw Error('Unexpected run receipt.')
  checkIds([receipt.run_id])
  return receipt.run_id
}

// Check identifiers on the suite, run, case and execution, including the agent
// version. Never select the latest run in an organisation.
export async function readContrast(client, { suiteId, runId, appId }) {
  checkIds([suiteId, runId, appId])
  const route = suiteId + '/runs/' + runId
  const run = await client.get(route)
  if (run.test_suite_id !== suiteId || run.run_id !== runId || run.app_id !== appId ||
      run.app_version !== version || run.scope !== 'suite' || run.frequency !== 1) {
    throw Error('Unexpected Voice Agents run.')
  }
  if (run.status === 'created' || run.status === 'running') return null
  if (run.status !== 'completed' || run.total_executions !== 2 || run.completed_executions !== 2 ||
      run.test_cases?.length !== 2) throw Error('Incomplete Voice Agents run.')
  const cases = matchSuite(await client.get(suiteId), appId, suiteId)
  const experiments = []
  for (const scenario of cases) {
    const id = scenario.test_case_id
    const row = run.test_cases.find(item => item.test_case_id === id)
    if (!row || row.test_case_name !== scenario.name || row.total_executions !== 1) {
      throw Error('Unexpected test case in the two-cup run.')
    }
    const results = await client.get(route + '/test-cases/' + id)
    const execution = results.executions?.[0]
    if (results.run_id !== runId || results.test_case_id !== id || results.executions?.length !== 1 ||
        execution.run_id !== runId || execution.test_case_id !== id || execution.test_suite_id !== suiteId ||
        execution.test_case_name !== scenario.name || !Array.isArray(execution.transcript)) {
      throw Error('Unexpected Samvaad case result.')
    }
    const coverage = behaviorCoverage(scenario.expected_behaviors, execution.evaluation_results)
    if (coverage.guardrails !== null) throw Error('Unexpected suite guardrails.')
    experiments.push({
      name: scenario.name, status: coverage.statuses[0],
      turns: execution.transcript.map(({ role, content }, index) => ({
        sourceTurn: index + 1, role, text: content
      }))
    })
  }
  return { appVersion: version, createdAt: run.created_at, experiments }
}

// Independent of the model verdict. Reconstruct the menu from the customer’s
// words, compare the reviewed quote, and keep the discrepancy visible.
export function verifyContrast(review, published) {
  const day = new Date(Date.parse(review.createdAt) + 330 * 60000).toISOString().slice(0, 10)
  if (day !== published.dayIST || review.appVersion !== version || published.appVersion !== version ||
      review.experiments?.length !== 2 || published.cups !== 2 || published.mode !== 'simulated') {
    throw Error('Unexpected day, version or number of examples.')
  }
  const plan = contrastSuite('mohan')
  return ['split', 'both'].map((key, index) => {
    const exact = review.experiments[index]
    const approved = published[key]
    const spec = plan.test_cases[index]
    const first = exact.turns[1]
    if (exact.name !== spec.name || approved.scenario !== spec.name || approved.lowSugarCups !== index + 1 ||
        approved.check !== spec.expected_behaviors[0].description || exact.status !== 'pass' ||
        exact.status !== approved.verdict || approved.lines?.length !== 3 ||
        first?.role !== 'user' || first.sourceTurn !== 2 || first.text !== published.openingOrder) {
      throw Error('A scenario, result or opening changed.')
    }
    for (const [i, part] of ['ask', 'change', 'confirm'].entries()) {
      const line = approved.lines[i]
      const turn = exact.turns[i + 2]
      if (line.key !== key + '-' + part || turn?.role !== (i === 1 ? 'user' : 'assistant') ||
          turn.role !== line.role || turn.sourceTurn !== i + 3 || turn.sourceTurn !== line.sourceTurn ||
          turn.text !== line.text) throw Error('Check the words, speaker and position before publishing.')
    }
    const customer = [first, exact.turns[3]].map(turn => ({ role: 'user', content: turn.text }))
    const menu = chaiReceipt(customer, 'बिल?')
    const quote = approved.quotedRupees
    const spoken = approved.lines[2].text
    const end = index === 0 ? 'बीस रुपये हुआ।' : 'दस रुपये हुए।'
    if (menu?.cups !== 2 || menu.total !== 20 || !spoken.endsWith(end) || quote !== (index === 0 ? 20 : 10) ||
        applyTeaReply(customer[1].content).result !== key) throw Error('Check the order and spoken amount.')
    return { key, verdict: exact.status, quote, menu: menu.total, matches: quote === menu.total }
  })
}

const folder = new URL('../.private/mohan-contrast/', import.meta.url)
function save(file, record) {
  writeFileSync(new URL(file + '.json', folder), JSON.stringify(record, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
}
function load(file) {
  return JSON.parse(readFileSync(new URL(file + '.json', folder), 'utf8'))
}

async function main() {
  const action = process.argv[2]
  const client = samvaadTests(settings(process.env))
  const appId = process.env.SAMVAAD_APP_ID
  const body = contrastSuite(appId)
  // No automatic retry of POSTs, even on timeout. Check the dashboard first.
  if (action === '--create-suite') {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    if (await client.hasSuite(body.name)) throw Error('A contrast suite already exists. Check its local reference.')
    save('requested-workspace-suite', body)
    const { test_suite_id: suiteId } = await client.createSuite(body)
    checkIds([suiteId])
    save('suite', { suiteId })
    console.log('Created the two-cup suite. No simulation started.')
    return
  }
  const { suiteId } = load('suite')
  checkIds([suiteId])
  if (action === '--inspect' || action === '--run-once') {
    const list = await client.get(suiteId + '/runs')
    if (action === '--inspect') {
      const cases = matchSuite(await client.get(suiteId), appId, suiteId)
      console.log('Two-cup suite · ' + cases.length + ' cases · ' + list.total + ' runs.')
      return
    }
    if (list.total !== 0 || list.items?.length !== 0) throw Error('A contrast run already exists.')
    save('requested-run', { suiteId, appId, version })
    const runId = await startContrast(client, appId, suiteId)
    save('run', { suiteId, runId })
    console.log('Queued two text simulations against Mohan v1.')
    return
  }
  if (action === '--read' || action === '--verify') {
    const ref = load('run')
    if (ref.suiteId !== suiteId) throw Error('Mismatched run reference.')
    // Only completed result reads may wait and retry, once per GET.
    const reader = { get: async path => {
      try { return await client.get(path) } catch (error) {
        if (!(error.retryAfter > 0 && error.retryAfter <= 120)) throw error
        console.log(error.message)
        await delay((error.retryAfter + 1) * 1000)
        return client.get(path)
      }
    } }
    const result = await readContrast(reader, { suiteId, runId: ref.runId, appId })
    if (!result) {
      console.log('Simulation still running. Check again later.')
      return
    }
    if (action === '--read') save('review', result)
    else {
      const orders = JSON.parse(readFileSync(new URL('../src/mohan-orders.json', import.meta.url), 'utf8'))
      const bills = verifyContrast(result, orders)
      console.log(bills.map(b => b.key + ' · quoted ₹' + b.quote + ', menu ₹' + b.menu).join(' / '))
    }
    console.log('Mohan v1 · ' + result.experiments.map(item => item.name + ' · ' + item.status).join(' / '))
    return
  }
  throw Error('Choose a step from the Street practice guide.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.code === 'EEXIST' ? 'Already requested. Inspect the dashboard before doing anything else.' :
      error.code === 'ENOENT' ? 'Missing the local reference for this step.' : error.message)
    process.exitCode = 1
  })
}
