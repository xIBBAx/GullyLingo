import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { BILL_ORDERS, billRounds, billStart, isCorrect, splitCue } from '../src/bill-round.js'
import { CHAI_PRICE } from '../src/vendor-dialogue.js'

const json = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'))
const orders = json('src/mohan-orders.json')
const agent = json('src/diagnostics.json').samvaadVoiceAgent
const rounds = billRounds(orders, agent)
const by = id => rounds.find(round => round.id === id)

test('the quoted price stays separate from the price on the menu', () => {
  assert.deepEqual(rounds.map(r => [r.id, r.cups, r.quoted, r.due, r.right]), [
    ['both', 2, 10, 20, false], ['one', 1, 10, 10, true], ['split', 2, 20, 20, true]
  ])
  for (const round of rounds) assert.equal(round.due, round.cups * CHAI_PRICE)
})

test('the wrong bill comes first and the learner has to disagree with it', () => {
  assert.equal(BILL_ORDERS[0], 'both')
  assert.equal(isCorrect(by('both'), false), true)
  assert.equal(isCorrect(by('both'), true), false)
  for (const id of ['one', 'split']) {
    assert.equal(isCorrect(by(id), true), true)
    assert.equal(isCorrect(by(id), false), false)
  }
})

test('each deciding word appears in the customer line of the saved conversation', () => {
  for (const round of rounds) {
    const line = round.lines[round.change]
    assert.equal(line.role, 'user')
    for (const [text, cue] of [[line.roman, round.cue.roman], [line.text, round.cue.native]]) {
      const parts = splitCue(text, cue)
      assert.equal(parts[1], cue, round.id)
      assert.equal(parts.join(''), text)
    }
    assert.equal(round.lines.at(-1).role, 'assistant', 'Mohan names the price last')
  }
  assert.deepEqual(splitCue('Ek cutting chai', 'dono'), ['Ek cutting chai', '', ''])
})

test('a glass leaves for a smaller order and a sugar cube leaves for a sweeter one', () => {
  for (const round of rounds) assert.equal(round.sugar.length, round.cups)
  assert.deepEqual(by('both').sugar, [1, 1])
  assert.deepEqual(by('split').sugar, [1, 2])
})

test('shared links open the named order and anything else starts at the first', () => {
  assert.equal(billStart('?scene=bill'), 0)
  assert.equal(billStart('?scene=bill&tea=one'), 1)
  assert.equal(billStart('?scene=bill&tea=split'), 2)
  assert.equal(billStart('?scene=bill&tea=three'), 0)
})

test('the exercise uses the published recordings and small artwork', () => {
  for (const round of rounds) for (const line of round.lines) {
    assert.ok(statSync('public/practice/chai-' + line.key + '.wav').size > 44)
  }
  assert.ok(statSync('src/media/chai-glass.webp').size < 80 * 1024)
  assert.ok(statSync('src/media/sugar.webp').size < 8 * 1024)
})

test('large screens get the same loops at 1440p and phones never pay for them', () => {
  const plates = json('src/media/video-plates.json')
  for (const [scene, states] of Object.entries(plates)) for (const [state, forms] of Object.entries(states)) {
    assert.equal(forms.mobile?.hd, undefined, scene + ' ' + state)
    if (!forms.desktop?.hd) continue
    assert.match(forms.desktop.hd, new RegExp('^\\./scenes/' + scene + '/' + state + '-desktop-1440\\.mp4$'))
    assert.ok(statSync('public/' + forms.desktop.hd).size < 9 * 1024 * 1024)
  }
  assert.ok(plates.chai.idle.desktop.hd)
  for (const scene of ['chai', 'auto', 'pharmacy', 'lab', 'pocket']) {
    assert.ok(statSync('public/scenes/' + scene + '/poster-desktop-2x.avif').size < 350 * 1024)
    assert.ok(statSync('public/scenes/' + scene + '/poster-mobile-2x.avif').size < 100 * 1024)
  }
})
