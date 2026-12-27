// Publisher only. This program never runs in a worksheet, release or Worker.
// One separate workspace suite, one text simulation, two checks on the same reply.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { caseCDraft } from '../mohan/checks.js'
import { samvaadTests, checkIds } from './samvaad-tests.mjs'
import { settings, behaviorCoverage, indexBehaviors } from './voice-agent.mjs'
import { applyTeaReply } from '../src/order-repair.js'
import { chaiReceipt } from '../src/vendor-dialogue.js'
import excerpt from '../src/worksheet-result.json' with { type: 'json' }

const title = 'GullyLingo | Worksheet C | Sugar and price'
const version = 1
const folder = new URL('../.private/worksheet-trial/', import.meta.url)
const expect = (test, message) => { if (!test) throw Error(message) }

export function worksheetSuite(download) {
  const canonical = caseCDraft({ sugar: true, price: true })
  expect(isDeepStrictEqual(download, canonical), 'Choose the unchanged worksheet draft with both checks.')
  // Never forward a user file or an arbitrary scenario to the provider.
  return { ...canonical, name: title }
}

export function verifiedCase(suite, suiteId) {
  checkIds([suiteId])
  const recipe = caseCDraft({ sugar: true, price: true })
  const expected = recipe.test_cases[0]
  const item = suite?.test_cases?.[0]
  expect(suite?.test_suite_id === suiteId && suite.app_id == null && suite.name === title &&
    !suite.variables?.length && !suite.global_guardrails?.length && suite.test_cases?.length === 1 &&
    item?.name === expected.name && item.user_scenario === expected.user_scenario &&
    item.max_turns === 10 && !item.variable_overrides?.length && item.expected_behaviors?.length === 2,
  'The suite does not match the single worksheet case.')
  for (const [i, check] of expected.expected_behaviors.entries()) {
    const saved = item.expected_behaviors[i]
    expect(saved?.description === check.description && saved.name === check.name, 'The expected checks changed.')
  }
  indexBehaviors(item.expected_behaviors)
  checkIds([item.test_case_id])
  return item
}

export async function inspectTrial(client, suiteId) {
  checkIds([suiteId])
  const item = verifiedCase(await client.get(suiteId), suiteId)
  const list = await client.get(suiteId + '/runs')
  expect(list.total === 0 && list.items?.length === 0, 'A worksheet run already exists. Do not repeat it.')
  return item
}

export async function startTrial(client, { appId, suiteId }, lock) {
  checkIds([appId, suiteId])
  const item = await inspectTrial(client, suiteId)
  const body = { app_id: appId, app_version: version, frequency: 1, run_name: title, on_end_eval: true }
  // The exclusive local receipt also prevents a retry after an ambiguous timeout.
  lock({ suiteId, caseId: item.test_case_id, ...body })
  const receipt = await client.runSuite(suiteId, body)
  expect(receipt.test_suite_id === suiteId && receipt.scope === 'suite', 'Check the worksheet run receipt.')
  checkIds([receipt.run_id])
  return { appId, suiteId, caseId: item.test_case_id, runId: receipt.run_id }
}

export async function readTrial(client, { appId, suiteId, caseId, runId }) {
  checkIds([appId, suiteId, caseId, runId])
  const path = suiteId + '/runs/' + runId
  const run = await client.get(path)
  expect(run.run_id === runId && run.test_suite_id === suiteId && run.app_id === appId &&
    run.app_version === version && run.frequency === 1 && run.scope === 'suite', 'Unexpected worksheet run.')
  if (run.status === 'created' || run.status === 'running') return null
  const item = verifiedCase(await client.get(suiteId), suiteId)
  const row = run.test_cases?.[0]
  expect(run.status === 'completed' && run.total_executions === 1 && run.completed_executions === 1 &&
    run.test_cases?.length === 1 && row?.test_case_id === caseId && item.test_case_id === caseId &&
    row.test_case_name === item.name && row.total_executions === 1, 'Incomplete or mismatched worksheet result.')
  const result = await client.get(path + '/test-cases/' + caseId)
  const execution = result.executions?.[0]
  expect(result.run_id === runId && result.test_case_id === caseId && result.executions?.length === 1 &&
    execution?.run_id === runId && execution.test_case_id === caseId && execution.test_suite_id === suiteId &&
    execution.test_case_name === item.name && Array.isArray(execution.transcript) && execution.transcript.length,
  'Check the simulation identifiers and transcript.')
  const coverage = behaviorCoverage(item.expected_behaviors, execution.evaluation_results)
  expect(coverage.guardrails === null, 'A separate guardrail appeared on this result.')
  const [sugar, price] = coverage.statuses
  return {
    appVersion: version, createdAt: run.created_at, sugar, price,
    turns: execution.transcript.map(({ role, content }, i) => ({ sourceTurn: i + 1, role, text: content }))
  }
}

// Compare the released excerpts with a private review only when provided.
// A public check can verify the arithmetic and text, but cannot attest to a server run.
export function reviewWorksheetResult(record = excerpt, review) {
  const [order, sugar, answer] = record.turns
  expect(record.appVersion === version && record.mode === 'simulated' &&
    record.sugar === 'pass' && record.price === 'pass' && record.turns.length === 3 &&
    order.sourceTurn === 2 && sugar.sourceTurn === 4 && answer.sourceTurn === 5 &&
    order.role === 'user' && sugar.role === 'user' && answer.role === 'assistant',
  'The published worksheet record changed.')
  if (review) {
    const day = new Date(Date.parse(review.createdAt) + 330 * 60000).toISOString().slice(0, 10)
    expect(day === record.dayIST && review.appVersion === version &&
      record.sugar === review.sugar && record.price === review.price &&
      record.turns.every(t => isDeepStrictEqual(t, review.turns[t.sourceTurn - 1])),
    'The private run differs from the published illustration.')
  }
  const userTurns = [order, sugar].map(({ text }) => ({ role: 'user', content: text }))
  const menu = chaiReceipt(userTurns, 'बिल?')
  expect(menu?.cups === 2 && menu.total === 20 && applyTeaReply(sugar.text).result === 'both' &&
    answer.text.includes('दोनों में चीनी कम रहेगी।') && answer.text.endsWith('कुल बीस रुपये हुए।'),
  'Review the order, confirmation and total before publishing.')
  return { quoted: 20, due: menu.total, sugar: record.sugar, price: record.price }
}

const load = label => JSON.parse(readFileSync(new URL(label + '.json', folder), 'utf8'))
function save(label, value) {
  writeFileSync(new URL(label + '.json', folder), JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
}

async function main([action, draft, ...extra]) {
  expect(!extra.length && (action === '--create' ? Boolean(draft) : !draft), 'Check the worksheet trial instructions.')
  if (action === '--verify-excerpt') {
    reviewWorksheetResult(excerpt, load('review'))
    console.log('Both grades and three excerpted turns match the retained local review.')
    return
  }
  const appId = process.env.SAMVAAD_APP_ID
  checkIds([appId])
  const client = samvaadTests(settings(process.env))
  if (action === '--create') {
    const payload = worksheetSuite(JSON.parse(readFileSync(draft, 'utf8')))
    expect(!await client.hasSuite(title), 'This suite already exists. Check the dashboard.')
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    save('requested-suite', payload)
    const { test_suite_id: suiteId } = await client.createSuite(payload)
    checkIds([suiteId])
    save('suite', { suiteId, appId })
    console.log('Created a separate worksheet suite. No simulation started.')
    return
  }
  const ref = load('suite')
  expect(ref.appId === appId, 'Check the workspace and app.')
  if (action === '--inspect') {
    await inspectTrial(client, ref.suiteId)
    console.log('Worksheet verified. One scenario, two expected behaviors, zero runs.')
    return
  }
  if (action === '--run-once') {
    const result = await startTrial(client, ref, value => save('requested-run', value))
    save('run', result)
    console.log('One text simulation submitted against Mohan v1.')
    return
  }
  expect(['--read', '--verify'].includes(action), 'Choose a step in the worksheet guide.')
  const ids = load('run')
  expect(ids.appId === appId && ids.suiteId === ref.suiteId, 'Mismatched worksheet receipts.')
  const review = await readTrial(client, ids)
  if (!review) return console.log('The simulation is still running.')
  if (action === '--read') save('review', review)
  else expect(isDeepStrictEqual(review, load('review')), 'Local review differs from Samvaad.')
  console.log('Mohan v1 · Sugar ' + review.sugar + ' · Price ' + review.price + ' · ' + review.turns.length + ' turns.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    if (error.code === 'EEXIST') console.error('Request or review already recorded. Inspect the dashboard.')
    else if (error.code || error instanceof SyntaxError) console.error('Check the local draft and worksheet references.')
    else console.error(error.message)
    process.exitCode = 1
  })
}
