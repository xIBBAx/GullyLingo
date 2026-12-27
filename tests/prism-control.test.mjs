import assert from 'node:assert/strict'
import test from 'node:test'
import { checkPublished, compareIntents, tally } from '../scripts/prism-control.mjs'
import { PAIR_BENCH } from '../server/field-study-pairs.mjs'
import study from '../src/field-study.json' with { type: 'json' }

test('both controls tie the saved flags on all three scenes', () => {
  const { rows, clips, identical, distinct } = checkPublished()
  assert.deepEqual([clips, identical, distinct], [20, 8, 32])
  assert.equal(new Set(rows.map(r => r.code)).size, 10)
  assert.deepEqual(tally(rows), { records: 40, recorded: 40, firstKey: 40, sceneOnly: 40, abstained: 0 })
  for (const [scene, intent, records] of [
    ['Mumbai Chai Stall', 'cutting_less_sugar', 16],
    ['Bengaluru Auto Stand', 'ask_meter', 16],
    ['Neighborhood Medicals', 'fever_after_food', 8]
  ]) {
    const group = rows.filter(r => r.scene === scene)
    assert.equal(group.length, records)
    assert.ok(group.every(r => r.expected === intent))
  }
  assert.deepEqual(compareIntents(study.pairs, [...PAIR_BENCH].reverse()).rows, rows)
})

test('a changed verdict or reordered criterion is detected independently', () => {
  const pairs = structuredClone(study.pairs)
  pairs[0].native.saaras.intentMatch = false
  assert.throws(() => checkPublished(pairs), /Published pairs changed/)
  const prompts = structuredClone(PAIR_BENCH)
  prompts[0].intents = Object.fromEntries(Object.entries(prompts[0].intents).reverse())
  assert.throws(() => checkPublished(study.pairs, prompts), /Study definitions changed/)
  assert.deepEqual(tally(compareIntents(pairs, prompts).rows),
    { records: 40, recorded: 39, firstKey: 36, sceneOnly: 40, abstained: 0 })
})

test('all four records of the held-out language are excluded and conflicting training labels abstain', () => {
  const prompts = structuredClone(PAIR_BENCH)
  prompts.find(p => p.code === 'hi').intentKey = 'coffee_order'
  const { rows } = compareIntents(study.pairs, prompts)
  const hindi = rows.filter(r => r.code === 'hi')
  assert.deepEqual(hindi.map(r => r.predicted), Array(4).fill('cutting_less_sugar'))
  assert.deepEqual(tally(rows), { records: 40, recorded: 40, firstKey: 36, sceneOnly: 24, abstained: 12 })
})

test('the checker refuses mismatched inputs, duplicated languages and missing flags', () => {
  const pairs = structuredClone(study.pairs)
  pairs[0].native.input = pairs[0].codemix.input
  assert.throws(() => compareIntents(pairs, PAIR_BENCH), /Input mismatch/)
  pairs[0] = structuredClone(study.pairs[0])
  delete pairs[0].codemix.dictate.intentMatch
  assert.throws(() => compareIntents(pairs, PAIR_BENCH), /Missing intent verdict/)
  pairs[0] = pairs[1]
  assert.throws(() => compareIntents(pairs, PAIR_BENCH), /Duplicate study language/)
})
