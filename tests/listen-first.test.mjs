import test from 'node:test'
import assert from 'node:assert/strict'
import { getPocketPack, POCKET_CITIES } from '../src/pocket-packs.js'
import { contrastTurns, reviewRound } from '../src/listen-first.js'
import chai from '../src/guides.json' with { type: 'json' }
import other from '../src/scene-guides.json' with { type: 'json' }

const guides = { chai, ...other }
test('all 60 Pocket questions have a different meaning from the same speaker in all 11 hint languages', () => {
  let total = 0
  for (const { id } of POCKET_CITIES) {
    for (const item of getPocketPack(id).phrases) {
      for (const lines of Object.values(guides[item.scene])) {
        for (const alt of [0, 0.99]) {
          const exercise = side => {
            const draws = item.scene === 'auto' && item.step < 2 ? [side] : [alt, side]
            return contrastTurns(item, () => draws.shift())
          }
          const a = exercise(0)
          const b = exercise(0.99)
          assert.deepEqual(a, b.reverse())
          assert.equal(a[0], item.step)
          assert.ok(lines[2 * a[0] + 1]?.trim() && lines[2 * a[1] + 1]?.trim())
          assert.notEqual(lines[2 * a[0] + 1], lines[2 * a[1] + 1])
          if (item.scene === 'auto' && item.step < 2) {
            assert.equal(a[1], 1 - item.step)
            assert.match(lines[1], /150/)
            assert.match(lines[3], /20/)
          }
        }
        total++
      }
    }
  }
  assert.equal(total, 660)
  assert.throws(() => contrastTurns({ scene: 'chai', step: 3 }), RangeError)
})

test('the review preserves order and separates meaning checks from self-reported replies', () => {
  const [a, b, c, d, e] = getPocketPack('chennai').phrases
  const summary = reviewRound([
    { item: a, meaning: 'missed', again: false },
    { item: b, meaning: 'matched', again: true },
    { item: c, meaning: 'skipped', again: false },
    { item: d, meaning: 'missed', again: true },
    { item: e, meaning: 'matched', again: false }
  ])
  assert.deepEqual(summary, { matched: 2, remembered: 3, skipped: 1, review: [a, b, c, d] })
  assert.deepEqual(reviewRound([{ item: a, meaning: null, again: false }]),
    { matched: 0, remembered: 1, skipped: 0, review: [] })
  assert.deepEqual(reviewRound([]), { matched: 0, remembered: 0, skipped: 0, review: [] })
})
