import test from 'node:test'
import assert from 'node:assert/strict'
import { menuTurn } from '../src/vendor-dialogue.js'

const user = content => ({ role: 'user', content })
const two = [user('भैया दो कटिंग चाय देना'), { role: 'assistant', content: 'चीनी कितनी डालूँ?' }]

// The same order can arrive as separate turns, in a single text box,
// or as one transcribed line with no stop before the request for a bill.
function check(history, words, cups) {
  for (const [prior, bill] of [
    [[...history, user(words)], 'बिल?'],
    [history, words + '। बिल?'],
    [history, words + ' कितने हुए?']
  ]) {
    const answer = menuTurn('chai', 'hi', prior, bill)
    const context = (history.length ? 'with order: ' : 'no order: ') + words + ' / ' + bill
    assert.equal(answer?.model, 'scene-menu', context)
    assert.deepEqual(answer.receipt, cups ? { cups, total: 10 * cups } : undefined, context)
    if (!cups) assert.match(answer.gloss, /How many/, context)
  }
}

test('a preference for one serving neither reduces two teas nor creates an order', () => {
  for (const words of [
    'एक में चीनी कम', 'एक में कम चीनी', 'सिर्फ़ एक में शक्कर कम', 'एक में कम, दूसरी में नॉर्मल',
    'एक कप में चीनी कम', 'एक कप में चीनी मत डालना', 'एक कप में एक चम्मच चीनी', '१ में चीनी कम',
    'एक चाय में कम, दूसरी में ज़्यादा', 'एक कप में कम और दूसरे में नॉर्मल', 'दोनों में चीनी कम',
    'ek mein cheeni kam', 'ek me chini kam', 'ek cup mein cheeni kam', 'ek cup mein ek chamach chini',
    'ek cup main cheeni kam', 'ek cup mai chini kam', 'ek cup shakkar', 'एक cup चीनी', 'ek कप cheeni',
    'एक-एक कप में कम चीनी', 'ek chai mein cheeni kam aur dusari mein normal',
    'ek chai mein kam, dusri mein normal', 'dono mein cheeni kam', 'one spoon in one cup',
    'less sugar in one cup', 'one with less sugar, the other regular',
    'एक चम्मच चीनी', 'one teaspoon of sugar', 'one cup of sugar', 'चीनी कम कर दो'
  ]) {
    check(two, words, 2)
    check([], words, null)
  }
  check([], 'दो चाय एक में चीनी कम', 2)
  check([], 'do chai, ek cup mein cheeni kam', 2)
  check([user('तीन चाय')], 'एक में कम चीनी', 3)
})

test('a mixed-script two-tea order keeps its ₹20 total for split or shared preferences', () => {
  const order = [user('namaste mohan bhai do cutting chai dena')]
  for (const words of [
    'एक में चीनी कम कर देना और दूसरी में normal डाल देना',
    'दोनों में चीनी कम डाल देना please'
  ]) {
    check(order, words, 2)
    check([], words, null)
  }
})

test('a clear correction can still change the quantity and sweetness together', () => {
  for (const words of [
    'एक ही कर दीजिए चीनी कम', 'एक ही कर दीजिए, चीनी कम', 'ek hi kar dijiye cheeni kam',
    'दो नहीं, एक ही', 'do nahi, ek hi', 'एक ही कर दो?', 'just one', 'one instead of two', 'could you make it one?'
  ]) {
    check(two, words, 1)
    check([], words, null)
  }
  for (const words of ['एक ही चाय बनाइए', 'एक चाय में कम चीनी', 'ek cup chai', 'one tea with less sugar']) {
    check(two, words, 1)
    check([], words, 1)
  }
})

test('uncertain, negated and relative counts ask for clarification before billing', () => {
  for (const words of [
    'एक ही?', 'ek hi?', 'one?', 'एक चाय?', 'ek chai?', 'one cup?',
    'एक कप मत देना', 'एक चाय मत देना', 'ek chai mat dena', 'ek nahi', 'ek hi nahin',
    'एक और चाय', 'एक चाय और', 'ek aur chai', 'ek cup aur', 'one more cup', 'one cup more',
    'एक चाय कम कर दो', 'ek chai kam kar do', 'ek chai nhi chahiye', 'एक या दो चाय', "I don't want one cup"
  ]) {
    check(two, words, null)
    check([], words, null)
  }
  check([...two, user('एक ही?')], 'एक चाय', 1)
})

test('quantity and ingredient questions are separate from requests for the bill', () => {
  for (const question of [
    'kitni cheeni?', 'cheeni kitni?', 'chini kitni daloon?', 'ek mein kitni shakkar?',
    'kitne chamach?', 'kitne cup?', 'how much less sugar?', 'कितनी चीनी?', 'एक में चीनी कम?',
    'एक कप चीनी का दाम?', 'how much for one cup of sugar?'
  ]) assert.equal(menuTurn('chai', 'hi', two, question), null, question)
  for (const question of ['एक चाय का बिल?', 'how much for one cup?', 'ek chai ka price?']) {
    assert.deepEqual(menuTurn('chai', 'hi', two, question).receipt, { cups: 1, total: 10 }, question)
  }
})
