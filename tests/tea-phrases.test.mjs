import test from 'node:test'
import assert from 'node:assert/strict'
import { applyTeaReply, START_TEA, readOrderChange } from '../src/order-repair.js'

const before = [
  START_TEA, ...['एक ही', 'ek mein', 'dono mein', 'चीनी कम', 'ek mein cheeni kam'].map(s => applyTeaReply(s).order)
].map(order => Object.freeze({ ...order }))

test('a complete tea request can override a different earlier detail in either script', () => {
  for (const [result, replies] of Object.entries({
    one: ['मुझे एक चाय कम चीनी वाली देना', 'दो की जगह एक ही बना दो, चीनी ज़रा कम।',
      'do chai ki jagah ek chai kam cheeni', 'ek hi बना दो, thodi si चीनी कम', 'एक ही चाय कम मीठी करिए',
      'bhaiya ek hi bana do, cheeni kam', 'एक cancel कर दो, दूसरी में shakkar kam रखना।'],
    split: ['एक चाय में शक़्कर कम', 'एक रेगुलर और एक चीनी कम वाली', 'एक में चीनी थोड़ी सी कम रखें',
      'ek regular, ek kam cheeni wali dena', 'sirf ek cup mein चीनी thodi kam karo', 'first normal, second less sweet',
      'एक कम चीनी वाली, दूसरी नॉर्मल', 'ek me kam cheeni, dusri me normal', 'शक्कर बस एक में कम रखना।'],
    both: ['दोनों कटिंग में चीनी थोड़ी कम रखिए', 'dono cutting mein chini thodi kam rakhiye',
      '2 cutting, donon में sugar थोड़ी कम रखना।', 'हर चाय में कम शक्कर', 'एक में नहीं भैया, दोनों में थोड़ी कम चीनी डालिए।']
  })) {
    for (const line of replies) for (const previous of before) {
      const { result: found, order } = applyTeaReply(line.normalize('NFD'), previous)
      assert.equal(found, result, line)
      assert.deepEqual(order, { cups: result === 'one' ? 1 : 2, lessSugar: true, choice: result }, line)
    }
  }
})

test('mein scopes the sugar even when one is followed by several serving words', () => {
  for (const words of ['एक कटिंग', 'ek cutting chai', 'one cup cutting chai', 'ek cup chai']) {
    assert.equal(applyTeaReply(words + ' cheeni kam').result, 'one')
    assert.equal(applyTeaReply(words + ' mein cheeni kam').result, 'split')
    const partial = applyTeaReply(words + ' mein')
    assert.equal(partial.result, null)
    assert.equal(applyTeaReply('चीनी कम', partial.order).result, 'split')
  }
})

test('the second cup needs a specific reference, not just the word same', () => {
  for (const line of ['पहली में चीनी कम, दूसरी वैसी ही बना दो', 'ek kam meethi, dusri waisi hi', 'one low sugar, other same']) {
    for (const prior of before) assert.equal(applyTeaReply(line, prior).order, prior)
  }
  assert.equal(applyTeaReply('ek kam meethi dusri jaisi banate ho').result, 'split')
})

test('a final imperative is not a quantity and reducing tea is not reducing sugar', () => {
  for (const line of ['चीनी घटा दो', 'कम मीठी बना दो', 'kam meetha kar do', 'do chai kam', 'दो चाय कम',
    'कम मीठी चाय दो', 'एक चाय कम कर दो, बची वाली में चीनी कम', 'ek chai kam kar do, bachi wali kam meethi',
    'एक कप कम कर दो, बाकी नॉर्मल', 'दो चाय नहीं, एक नॉर्मल और एक कम चीनी वाली',
    'दो चाय की जगह एक में कम, दूसरी में नॉर्मल', 'पहली cancel कर दो, पहली कम मीठी रखना।',
    'एक कम चीनी', 'one sugar less', 'कम चाय', 'कम दूध', 'एक चाय कम', 'एक में चीनी एक चम्मच',
    'एक कम चीनी या दोनों', 'sugar kam nahi', 'एक में कम नहीं', 'एक नॉर्मल और दूसरी फीकी',
    'just one cup, no sweet', 'ek coffee', 'एक वाली कम और एक कॉफी',
    'dono adrak wali kam meethi', 'first normal first low sugar', 'ek chai aur ek coffee kam chini',
    'one more chai less sugar', 'one spoon of sugar', 'ek mein?', '2.5 cup mein chini kam']) {
    for (const previous of before) {
      const t = applyTeaReply(line, previous)
      assert.equal(t.result, null, line)
      assert.equal(t.order, previous, line)
    }
  }
})

test('unmatched ingredients and negations cannot hide inside a recognised tea reply', () => {
  for (const line of ['ek hi chai kam meethi banao', 'एक रेगुलर और एक चीनी कम वाली', 'दोनों कटिंग में ज़रा कम शक्कर']) {
    const words = line.split(' ')
    assert.ok(applyTeaReply(line).result)
    for (let index = 0; index <= words.length; index++) {
      for (const token of ['मत', 'नहीं', 'mat', 'no', 'या', 'spoon', 'coffee', '₹9']) {
        const changed = [...words.slice(0, index), token, ...words.slice(index)].join(' ')
        for (const previous of before) {
          assert.equal(applyTeaReply(changed, previous).order, previous, changed)
        }
      }
    }
  }
})

test('the guided fallback never reaches open menu quantities or silently mutates a prior turn', () => {
  assert.equal(readOrderChange('एक रेगुलर और एक चीनी कम वाली', true), null)
  for (const text of [false, [], null, 'dono mein cheeni kam'.padEnd(201, ' '), 'तीन चाय में शक्कर कम']) {
    assert.equal(applyTeaReply(text, START_TEA).order, START_TEA)
  }
  const a = applyTeaReply('चीनी कम')
  assert.equal(a.result, null)
  assert.equal(applyTeaReply('ek hi', a.order).result, 'one')
  assert.equal(applyTeaReply('ek mein', a.order).result, 'split')
  assert.equal(applyTeaReply('dono mein', a.order).result, 'both')
})
