import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { recentDialogue, priceTurn, vendorPrompt } from '../src/vendor-dialogue.js'
import { SCENES } from '../src/scenes.js'
import { resolveApiBase } from '../src/api.js'
import { parseCoworkSse as parseInWorker } from '../worker/index.mjs'
import { parseCoworkSse as parseInNode } from '../server/sarvam.mjs'
const diag = JSON.parse(readFileSync('src/diagnostics.json', 'utf8'))

test('Hindi tea price follows the learner correction, not the previous quantity or model answer', () => {
  const history = [
    { role: 'user', content: 'भैया दो कटिंग चाय, चीनी कम।' },
    { role: 'assistant', content: 'तीन कटिंग चाय?' }
  ]
  const turn = priceTurn('chai', 'hi', history, 'रुकिए, एक ही कर दीजिए। अब कुल कितने हुए?')
  assert.deepEqual(turn.receipt, { cups: 1, total: 10 })
  assert.match(turn.reply, /दस रुपये/)
  assert.equal(turn.model, 'scene-menu')
  assert.equal(priceTurn('chai', 'hi', history, 'बिल?').receipt.total, 20)
  assert.equal(priceTurn('chai', 'hi', [], '3 chai, total?').receipt.total, 30)
})

test('unknown quantity, unrelated, ambiguous and cancelled orders do not create a receipt', () => {
  const history = [{ role: 'user', content: 'one tea' }]
  assert.equal(priceTurn('chai', 'hi', [], 'कितने रुपये?'), null)
  assert.equal(priceTurn('chai', 'hi', history, 'how much sugar?'), null)
  assert.equal(priceTurn('chai', 'hi', history, 'चार चाय का बिल?'), null)
  assert.equal(priceTurn('chai', 'hi', history, 'cancel, total?'), null)
  assert.equal(priceTurn('auto', 'hi', history, 'कुल कितने?'), null)
  assert.equal(priceTurn('chai', 'ta', history, 'total?'), null)
})

test('the last five completed exchanges fit the API limit and never include system roles', () => {
  const turns = Array.from({length: 24}, (_, i) => ({role: i%2 ? 'assistant' : 'user', content: String(i)}))
  const recent = recentDialogue([...turns, null, {role:'system',content:'discard'}, {role:'user',content:' '}])
  assert.equal(recent.length, 10)
  assert.equal(recent[0].content, '14')
  assert.equal(recent.at(-1).content, '23')
  assert.match(vendorPrompt(SCENES.chai, 'Hindi'), /10 rupees/)
  assert.match(vendorPrompt(SCENES.pharmacy, 'Tamil'), /Do not give medical advice/)
})

test('Samvaad records only reported grades and each narrated excerpt matches its WAV', () => {
  const session = diag.samvaadVoiceAgent
  assert.equal(session.mode, 'simulated')
  assert.equal(session.savedChecks, 3)
  assert.equal(session.verdicts.length, 1)
  assert.equal(session.observations.length, 2)
  assert.equal(session.transcriptExcerpts.length, 4)
  for (const {key, text, sha256, ms} of session.transcriptExcerpts) {
    const audio = readFileSync('public/practice/chai-' + key + '.wav')
    assert.ok(text && ms > 400)
    assert.equal(audio.toString('ascii', 0, 4), 'RIFF')
    assert.equal(createHash('sha256').update(audio).digest('hex'), sha256)
  }
})

test('Content Studio source and exported dub match the stored digests', () => {
  const job = diag.contentStudioDub
  assert.equal(job.status, 'completed')
  assert.equal(job.pipelineStage, 'exported')
  for (const [name, expected] of [['source-hi',job.sourceSha256],['dub-ta',job.exportSha256]]) {
    const audio = readFileSync('public/practice/chai-' + name + '.wav')
    assert.equal(createHash('sha256').update(audio).digest('hex'), expected)
  }
  assert.notEqual(job.sourceSha256, job.exportSha256)
})

test('Cowork does not cache or display a one-step interruption as a complete drill', () => {
  const partial = 'data: {"type":"text-delta","delta":"1. Greet the driver."}\n\n'
  for (const parse of [parseInWorker,parseInNode]) {
    assert.throws(() => parse(partial), {status: 502})
  }
  assert.equal(diag.coworkCoach.chennai.steps.length, 3)
  assert.doesNotMatch(JSON.stringify(diag.coworkCoach), /conversationId|agentId/i)
})

test('a shared link cannot choose a different hosted backend for recordings', () => {
  const expected = resolveApiBase('pages','')
  assert.equal(resolveApiBase('pages','?api=https://another-app.workers.dev'),expected)
  assert.equal(resolveApiBase('pages','?api=https://another-app.workers.dev:8080'),expected)
})

test('a guided reply cannot add an unrequested preference or skip to a later turn', async () => {
  const { guidedAcknowledgement } = await import('../src/vendor-dialogue.js')
  const { getScene, getSceneRows, SCENE_IDS } = await import('../src/scenes.js')
  const { languages } = await import('../src/languages.js')
  const chai = getSceneRows('chai', 'hi')
  assert.equal(guidedAcknowledgement(getScene('chai'), chai[0]).reply, 'जी, एक कटिंग।')
  assert.equal(guidedAcknowledgement(getScene('chai'), chai[1]).reply, 'ठीक है, कम चीनी।')
  for (const scene of SCENE_IDS) {
    for (const lang of Object.keys(languages)) {
      for (const row of getSceneRows(scene, lang)) {
        const v = guidedAcknowledgement(getScene(scene), row)
        assert.ok(v.reply && v.gloss)
        assert.equal(v.reply, row.response)
        assert.equal(v.source, 'guided')
      }
    }
  }
})
