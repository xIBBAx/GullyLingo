// Only --collect can load a key, use credits or write a receipt.
// A complete repeat is a new measurement. Keep old runs and the public record intact.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { teaProtocol, teaTrials, scoreTeaIntents } from '../scripts/tea-intents.mjs'

const protocol = teaProtocol()
const trials = teaTrials()
assert.equal(protocol.trialsSha256, '664a21950729ac36c3b401a37c8458880cbb201a42f208d53ef7aa77169c7deb')
assert.equal(trials.length, 16)
const model = 'sarvam-prism'
const collect = process.argv.length === 3 && process.argv[2] === '--collect'
if (!collect) {
  console.log('Dry run. The 16 fixed, synthetic text inputs will go to Sarvam Prism only with --collect.')
  console.log('Use --collect once to spend API credits and write a new local run in .private/tea-intents/.')
  console.log(protocol.trialsSha256)
  process.exit(process.argv.length === 2 ? 0 : 1)
}

if (!process.env.SARVAM_API_KEY) {
  const pointer = '.private/env-path.txt'
  const file = process.env.SARVAM_ENV_FILE || (fs.existsSync(pointer)
    ? fs.readFileSync(pointer, 'utf8').trim() : '.private/.env.local')
  if (fs.existsSync(file)) process.loadEnvFile(file)
}
const key = process.env.SARVAM_API_KEY
if (!key) throw Error('Set SARVAM_API_KEY in the environment before collecting.')
const root = path.resolve('.private/tea-intents')
fs.mkdirSync(root, { recursive: true })
const dir = fs.mkdtempSync(path.join(root, 'run-'))
console.log('New measurement in .private/tea-intents/' + path.basename(dir))
const entries = []
const write = (name, value) => fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(value, null, 2) + '\n')
write('plan', { startedAt: new Date().toISOString(), model, protocol })
for (const { id, request, requestSha256 } of trials) {
  const response = await fetch('https://api.sarvam.ai/v2/systemone', {
    method: 'POST',
    redirect: 'error',
    headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, ...request }),
    signal: AbortSignal.timeout(30000)
  })
  if (!response.ok) throw Error('Prism HTTP ' + response.status + ' on ' + id + '. Stopped without retrying.')
  const answer = (await response.json())?.answers?.intent
  assert.ok(answer && Object.hasOwn(request.questions.intent.criteria, answer.choice), 'Unrecognised answer for ' + id)
  assert.ok(Number.isFinite(answer.confidence) && answer.confidence >= 0 && answer.confidence <= 1, 'Missing confidence for ' + id)
  entries.push({ id, requestSha256, choice: answer.choice, confidence: answer.confidence })
  write('answers', entries)
  console.log(id, entries.length + ' of ' + trials.length)
}
write('report', { completedAt: new Date().toISOString(), model, ...scoreTeaIntents(entries) })
console.log('Finished. Only the chosen labels, confidence values and local trial metadata were retained.')
