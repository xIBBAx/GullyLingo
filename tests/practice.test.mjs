import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { recentDialogue, priceTurn, menuTurn, vendorPrompt } from '../src/vendor-dialogue.js'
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

test('the saved repair and live menu remember the same amount in either order and script', () => {
  const first = { role: 'user', content: 'भैया दो कटिंग चाय देना' }
  const vendor = { role: 'assistant', content: 'तीन चाय?' }
  for (const [count, sugar] of [['एक ही', 'चीनी कम'], ['ek hi', 'cheeni kam'], ['Just one', 'less sugar']]) {
    for (const pair of [[count, sugar], [sugar, count]]) {
      const history = [first, ...pair.flatMap(content => [vendor, { role: 'user', content }])]
      assert.deepEqual(menuTurn('chai', 'hi', history, 'हाँ बिल्कुल सही कुल कितने रुपये हुए').receipt, { cups: 1, total: 10 })
    }
  }
  for (const final of ['एक ही। कितने हुए?', 'दो चाय नहीं, एक ही। कुल कितने हुए?', 'Just one, please. Total?']) {
    assert.equal(priceTurn('chai', 'hi', [first], final).receipt.total, 10)
  }
  for (const response of ['एक चम्मच चीनी', 'एक ही रुपया?', 'चीनी नहीं चाहिए।', 'no sugar']) {
    assert.equal(priceTurn('chai', 'hi', [first, { role: 'user', content: response }], 'बिल?').receipt.total, 20)
  }
  assert.equal(menuTurn('chai', 'hi', [first], 'हाँ बिल्कुल सही'), null)
  assert.equal(menuTurn('chai', 'hi', [first], 'kitni cheeni?'), null)
})

test('a cancelled or ambiguous tea count requires clarification before quoting a total', () => {
  const user = content => ({ role: 'user', content })
  for (const cancel of ['दो चाय नहीं चाहिए', 'दो चाय रद्द', 'cancel two teas', 'no tea', '4 cups', 'one or two teas']) {
    const history = [user('two teas'), user(cancel)]
    assert.equal(priceTurn('chai', 'hi', history, 'बिल?'), null, cancel)
    assert.equal(priceTurn('chai', 'hi', [user('two teas')], cancel + '. Total?'), null, cancel)
    assert.equal(menuTurn('chai', 'hi', history, 'bill?').receipt, undefined)
    assert.equal(menuTurn('chai', 'hi', [...history, user('ek hi')], 'bill?').receipt, undefined)
    assert.equal(menuTurn('chai', 'hi', [...history, user('एक चाय')], 'bill?').receipt.total, 10)
  }
  assert.equal(menuTurn('chai', 'hi', [], 'एक ही। बिल?').receipt, undefined)
  assert.equal(menuTurn('chai', 'kn', [], 'price?'), null)
  assert.equal(menuTurn('auto', 'hi', [], 'price?'), null)
})

test('speech recognisers can omit the stop between a correction and a bill request', () => {
  const user = content => ({ role: 'user', content })
  const prior = [user('दो कटिंग चाय')]
  for (const [words, cups] of [
    ['एक ही कितने हुए', 1], ['ek hi kitne hue', 1], ['एक ही कर दो अब कुल कितने रुपये', 1],
    ['ek hi kar dijiye ab bill', 1], ['make it one how much', 1], ['just one total please', 1],
    ['तीन कर दीजिए कुल कितने हुए', 3], ['make it three bill please', 3],
    ['bill for three teas', 3], ['भैया एक चाय दे दो कितने हुए', 1],
    ['एक चाय में कम चीनी कितने हुए', 1], ['दो नहीं एक ही कितने हुए', 1]
  ]) {
    assert.deepEqual(menuTurn('chai', 'hi', prior, words)?.receipt, { cups, total: cups * 10 }, words)
  }
  for (const words of ['make it three', 'तीन ही', 'teen kar do', '3 cups with less sugar']) {
    assert.equal(priceTurn('chai', 'hi', [...prior, user(words)], 'बिल?')?.receipt.total, 30, words)
  }
})

test('tea counters distinguish a sugar measure, an unclear count and a cancelled order', () => {
  const quote = (content, first = 'two teas') => menuTurn('chai', 'hi',
    [first, content].map(line => ({ role: 'user', content: line })), 'total?')
  for (const words of ['one cup of sugar', 'एक कप दूध', 'ek cup cheeni', 'one cup of milk',
    'एक चम्मच चीनी', 'चीनी नहीं चाहिए', 'one spoon', 'एक ही रुपया']) {
    assert.equal(quote(words)?.receipt?.total, 20, words)
  }
  for (const words of ['कैंसिल', 'कैंसल करो', 'cancel', 'one or two', 'one or two cups',
    'एक या दो', 'एक चाय या दो', 'ek ya do', 'make it four', 'just four', 'एक और चाय',
    'one more tea', 'one tea and two teas', 'two teas and a chai', 'one and two', 'no more chai']) {
    const result = quote(words)
    assert.equal(result?.model, 'scene-menu')
    assert.equal(result.receipt, undefined, words)
    assert.match(result.gloss, /How many/)
  }
  for (const words of ['दे दो', 'de do', 'चीनी कम दो', 'कम चीनी दो', 'cheeni kam do', 'कम चीनी दे दो', 'चीनी कम कर दो', 'cheeni kam kar do']) {
    assert.equal(quote(words, 'एक चाय')?.receipt.total, 10, words)
  }
  assert.equal(quote('2 cups').receipt.total, 20)
  assert.equal(quote('3 cups').receipt.total, 30)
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
      for (const [step, row] of getSceneRows(scene, lang).entries()) {
        const v = guidedAcknowledgement(getScene(scene), row)
        if (scene === 'pharmacy' && step === 1) {
          assert.equal(row.questionOnly, true)
          assert.equal(v, null, 'do not issue directions after a listening question')
          continue
        }
        assert.ok(v.reply && v.gloss)
        assert.equal(v.reply, row.response)
        assert.equal(v.source, 'guided')
      }
    }
  }
})
