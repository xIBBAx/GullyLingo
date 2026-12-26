import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { INITIAL_ORDER, checkOrderReply } from '../src/order-repair.js'

const { testsApi, transcriptExcerpts } = JSON.parse(
  readFileSync(new URL('../src/diagnostics.json', import.meta.url), 'utf8')
).samvaadVoiceAgent
const one = { cups: 1, lessSugar: false }
const sweet = { cups: 2, lessSugar: true }
const goal = { cups: 1, lessSugar: true }

test('the simulated customer’s exact Hindi and Roman corrections reach the verified order', () => {
  const change = transcriptExcerpts.find(row => row.key === 'change')
  assert.equal(change.role, 'user')
  assert.equal(INITIAL_ORDER.cups, testsApi.originalCups)
  for (const line of [change.text, change.roman]) {
    const result = checkOrderReply(line)
    assert.equal(result.ready, true, line)
    assert.deepEqual(result.order, goal)
    assert.equal(result.order.cups, testsApi.correctedCups)
  }
})

test('a learner can give either detail first, then finish in a different script', () => {
  for (const line of ['एक', 'ek hi', 'Ek hi kar do.', 'Just one please', '१ कप चाय', 'make it one cup']) {
    const result = checkOrderReply(line)
    assert.deepEqual(result.order, one, line)
    assert.equal(result.ready, false)
    assert.match(result.feedback, /how much sugar/i)
    assert.equal(checkOrderReply('चीनी कम।', result.order).ready, true)
  }
  for (const line of ['Cheeni kam.', 'कम शक्कर', 'चीनी थोड़ी कम डालिए', 'less sugar please', 'थोड़ी कम चीनी', 'चाय में चीनी कम', 'chini kam karna']) {
    const result = checkOrderReply(line)
    assert.deepEqual(result.order, sweet, line)
    assert.equal(result.ready, false)
    assert.match(result.feedback, /two cups/i)
    assert.equal(checkOrderReply('बस एक ही कर दीजिए।', result.order).ready, true)
  }
})

test('a final Hindi imperative after a sugar preference leaves the cup count alone', () => {
  for (const words of ['चीनी कम दो', 'कम चीनी दो', 'cheeni kam do', 'kam cheeni de do']) {
    assert.deepEqual(checkOrderReply(words, one).order, goal, words)
    assert.deepEqual(checkOrderReply(words, INITIAL_ORDER).order, sweet, words)
  }
  assert.deepEqual(checkOrderReply('कम चीनी दो चाय', one).order, sweet)
})

test('short corrections work in Hindi, Roman Hindi, mixed script and simple English', () => {
  for (const line of [
    'भैया, एक कटिंग चाय देना। चीनी कम।',
    'एक चाय में कम चीनी डालना।',
    'एक चाय दे दो, कम चीनी के साथ',
    'कम चीनी वाली एक चाय।',
    'एक ही कर दें, चीनी कम रखना',
    'सिर्फ़ एक कप, शक्कर थोड़ी कम रखिए।',
    'दो की जगह एक, चीनी कम।',
    'दो नहीं, बस एक ही कर दीजिये और चीनी कम।',
    'बस १ chai, चीनी कम।',
    '  EK  HI  KAR  DIJIYE,    CHEENI   KAM! ',
    'bhaiya, sirf ek cutting chai, chini kam daal dena',
    'Do nahi, ek hi kar do aur cheeni kam.',
    'kam cheeni wali ek chai',
    '1 chai, low sugar',
    'Just one tea with less sugar, please.',
    'Please make that one cup of tea with less sugar.',
    'one, less sugar',
    'one tea only, less sugar',
    'one tea please with less sugar',
    'one instead of two, less sugar',
    'less sugar and just one'
  ]) {
    const result = checkOrderReply(line)
    assert.equal(result.ready, true, line)
    assert.deepEqual(result.order, goal)
  }
})

test('both cups still means two even when a learner had previously requested one', () => {
  for (const line of ['Dono mein cheeni kam.', 'दोनों में चीनी कम।', 'दो कटिंग चाय कम चीनी', 'two teas with less sugar']) {
    const result = checkOrderReply(line, one)
    assert.deepEqual(result.order, sweet, line)
    assert.equal(result.ready, false)
  }
  assert.deepEqual(checkOrderReply('do chai', one).order, INITIAL_ORDER)
  assert.deepEqual(checkOrderReply('ek chai de do', sweet).order, goal)
  assert.deepEqual(checkOrderReply('2 cups', one).order, INITIAL_ORDER)
})

test('negations, conflicts, spoonfuls and other unsupported replies cannot complete a partial order', () => {
  const invalid = [
    '', ' ', 'please', 'जी', 'हाँ', 'one or two, less sugar', 'ek ya do', 'एक या दो', 'ek do',
    'ek aur chai', 'one more tea', 'another one', 'ek chamach cheeni', 'एक चम्मच कम चीनी',
    'one spoon of sugar', 'one sugar cube', 'tea for one person', 'one cup of sugar', 'कम दूध',
    'one less sugar', 'one sugar less', 'एक कम चीनी', '1 चीनी कम', 'एक कम चाय',
    'two teas and one chai', 'दो, एक', 'two not one', 'not one', 'एक नहीं', 'एक नहीं दो',
    'ek hi mat karna', 'ek chai, cheeni kam nahi', 'चीनी कम नहीं', 'चीनी कम मत डालना',
    'no sugar', 'no less sugar', 'one without sugar', 'ज्यादा चीनी', 'कम चीनी और दूध',
    'ek chai aur teen biscuit', 'कम चीनी नहीं, कम दूध', 'sugar free', 'cancel', 'रद्द',
    '0 chai', '3 tea', 'तीन चाय', '21 chai', '1.5 chai', '-1', '1st', 'cheenikam', 'cheeni kameez',
    '₹1', 'one?', 'I don’t want one tea', 'before one tea less sugar after', 'cheeni kam'.padEnd(201),
    null, undefined, false, ['one'], { text: 'one' }
  ]
  for (const before of [INITIAL_ORDER, one, sweet]) {
    for (const line of invalid) {
      const result = checkOrderReply(line, before)
      assert.equal(result.ready, false, String(line))
      assert.deepEqual(result.order, before, String(line))
      assert.match(result.feedback, /check that reply/i)
    }
  }
})

test('a negation anywhere in an otherwise valid sentence blocks the whole turn', () => {
  for (const phrase of ['एक ही कर दीजिए चीनी कम', 'ek chai, chini kam', 'one tea with less sugar']) {
    const words = phrase.split(' ')
    for (const word of ['not', 'no', 'मत', 'नहीं', 'nahi', 'mat']) {
      for (let i = 0; i <= words.length; i++) {
        const changed = [...words.slice(0, i), word, ...words.slice(i)].join(' ')
        const result = checkOrderReply(changed, one)
        assert.equal(result.ready, false, changed)
        assert.deepEqual(result.order, one, changed)
      }
    }
  }
})

test('retries never mutate or share another attempt’s state, or echo arbitrary learner text', () => {
  const start = Object.freeze({ ...INITIAL_ORDER })
  const first = checkOrderReply('cheeni kam', start)
  const retry = checkOrderReply('private information', first.order)
  assert.doesNotMatch(retry.feedback, /private information/)
  assert.equal(checkOrderReply('ek hi', retry.order).ready, true)
  assert.equal(checkOrderReply('ek hi').ready, false)
  assert.deepEqual(start, INITIAL_ORDER)
  assert.deepEqual(first.order, sweet)
})
