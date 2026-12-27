import assert from 'node:assert/strict'
import test from 'node:test'
import { POCKET_CITIES, getPocketPack } from '../src/pocket-packs.js'
import { classifyCutoff, cutoffCeiling } from '../src/turn-cutoff.js'
import table from '../src/turn-cutoff.json' with { type: 'json' }

const rows = Object.values(table)
const target = Math.round(350 * 22050 / 1000)

test('the table names exactly the 60 paired Pocket prompts and replies', () => {
  const pairs = POCKET_CITIES.flatMap(city => getPocketPack(city.id).phrases)
  assert.equal(pairs.length, 60)
  assert.equal(rows.length, 60)
  assert.equal(new Set(rows.map(r => r.modelClip)).size, 60)
  for (const { vendorClip, modelClip } of pairs) {
    const row = table[vendorClip]
    assert.equal(row.modelClip, modelClip)
    assert.ok(row.inside20 >= row.inside50 && row.inside50 >= 0)
  }
  const junctions = rows.map(row => row.junction)
  assert.deepEqual([Math.min(...junctions), Math.max(...junctions)], [4055, 6926])
  const pune = table['./voices/auto-mr-1-line-street.wav']
  assert.deepEqual([pune.inside20, pune.inside50, pune.junction], [10117, 10117, 5600])
})

test('a threshold must exceed the inside run and can equal the run at the junction', () => {
  const row = { inside20: 4, inside50: 0, junction: 6 }
  assert.deepEqual(classifyCutoff(row, 4), { inside: true, junction: true, separates: false })
  assert.deepEqual(classifyCutoff(row, 6), { inside: false, junction: true, separates: true })
  assert.deepEqual(classifyCutoff(row, 7), { inside: false, junction: false, separates: false })
  assert.equal(classifyCutoff(row, 1, 50).separates, true)
  assert.deepEqual(cutoffCeiling([{ ...row, inside20: 6 }]), {
    pairs: 1, noInnerRun: 0, inseparable: 1, maxSeparated: 0, ranges: []
  })
  for (const n of [0, -1, 0.5, NaN, Infinity]) assert.throws(() => classifyCutoff(row, n))
  assert.throws(() => classifyCutoff(row, 4, 19))
  assert.throws(() => classifyCutoff({ ...row, junction: null }, 1))
})

test('all positive whole-frame cutoffs agree with the interval calculation, including disjoint ties', () => {
  assert.equal(target, 7718)
  for (const guard of [20, 50]) {
    const inside = guard === 20 ? 'inside20' : 'inside50'
    const expected = guard === 20
      ? { pairs: 60, noInnerRun: 5, inseparable: 28, maxSeparated: 26, ranges: [[3870, 4055], [4107, 4113]] }
      : { pairs: 60, noInnerRun: 20, inseparable: 17, maxSeparated: 39, ranges: [[3870, 4055]] }
    assert.deepEqual(cutoffCeiling(rows, guard), expected)
    // No junction reaches 7,718. Larger cutoffs cannot separate any pair.
    for (let n = 1; n <= target; n++) {
      const count = rows.filter(row => row[inside] < n && n <= row.junction).length
      assert.ok(count <= expected.maxSeparated)
      assert.equal(count === expected.maxSeparated, expected.ranges.some(([a, b]) => a <= n && n <= b))
    }
    const at350 = rows.map(row => classifyCutoff(row, target, guard))
    assert.equal(at350.filter(r => r.inside).length, guard === 20 ? 23 : 16)
    assert.ok(at350.every(r => !r.junction && !r.separates))
    const withRun = rows.filter(r => r[inside] > 0)
    assert.equal(cutoffCeiling(withRun, guard).maxSeparated, guard === 20 ? 21 : 19)
  }
})
