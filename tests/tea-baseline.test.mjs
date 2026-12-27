import assert from 'node:assert/strict'
import test from 'node:test'
import { changes, replayTea, scoreTea } from '../scripts/check-tea.mjs'
import { applyTeaReply } from '../src/order-repair.js'

const [dev, evaluation] = replayTea()

test('all synthetic replies and both readings survive, including the five unscored rows', () => {
  const seen = new Set()
  for (const [set, prefix, size] of [[dev, 'd', 48], [evaluation, 'r', 72]]) {
    const all = [...set.rows, ...set.excluded]
    assert.deepEqual(all.map(r => r.id).sort(),
      Array.from({ length: size }, (_, i) => prefix + String(i + 1).padStart(2, '0')))
    for (const script of ['deva', 'roman', 'mixed']) {
      for (const writer of ['one', 'split', 'both', 'clarify']) {
        assert.equal(all.filter(r => r.script === script && r.writer === writer).length, size / 12)
      }
    }
    for (const row of all) {
      const text = row.text.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').replace(/^[ ,।॥.!，…]+|[ ,।॥.!，…]+$/gu, '')
      assert.ok(text && !seen.has(text), row.id)
      seen.add(text)
      assert.equal(row.writer !== row.reviewer, row.exclude === 'disagree', row.id)
      if (row.exclude) {
        assert.deepEqual([row.original, row.firstPass], ['unscored', 'unscored'])
        assert.equal(Object.hasOwn(row, 'current'), false)
      }
    }
  }
  assert.deepEqual([...dev.excluded, ...evaluation.excluded].map(r => [r.id, r.exclude]), [
    ['d19', 'disagree'], ['r01', 'prior'], ['r23', 'prior'], ['r55', 'disagree'], ['r72', 'disagree']
  ])
})

test('the parser only receives each included text, once, from a fresh order', () => {
  const inputs = []
  replayTea((...args) => {
    inputs.push(args)
    return { result: null }
  })
  const rows = [...dev.rows, ...evaluation.rows]
  assert.deepEqual(inputs, rows.map(r => [r.text]))
  for (const row of rows) assert.equal(row.current, applyTeaReply(row.text).result ?? 'clarify', row.id)
  assert.throws(() => replayTea(() => ({})), /Unexpected tea result/)
})

test('the two recorded runs retain their original counts and paired gains', () => {
  for (const [set, before, after, total, clarified] of [[dev, 2, 32, 35, 12], [evaluation, 4, 24, 51, 17]]) {
    for (const [run, completed] of [['original', before], ['firstPass', after]]) {
      assert.deepEqual(scoreTea(set.rows, run), { completed, missed: total - completed, wrong: 0, clarified, unsafe: 0 })
    }
    const { changed, gained, lost } = changes(set.rows, 'original', 'firstPass')
    assert.deepEqual([changed.length, gained.length, lost.length], [after - before, after - before, 0])
  }
  for (const [label, total, before, after] of [['one', 16, 1, 8], ['split', 18, 0, 7], ['both', 17, 3, 9]]) {
    const orders = evaluation.rows.filter(row => row.writer === label)
    assert.deepEqual([orders.length, scoreTea(orders, 'original').completed, scoreTea(orders, 'firstPass').completed],
      [total, before, after])
  }
})

test('deferring a previously correct reply counts as a loss, distinct from a wrong confirmation', () => {
  for (const { rows } of [dev, evaluation]) {
    const { wrong, unsafe } = scoreTea(rows, 'current')
    assert.deepEqual([wrong, unsafe], [0, 0])
  }
  const examples = [
    { writer: 'one', firstPass: 'clarify', current: 'both' },
    { writer: 'clarify', firstPass: 'clarify', current: 'split' },
    { writer: 'split', firstPass: 'split', current: 'clarify' }
  ]
  assert.deepEqual(scoreTea(examples, 'current'), { completed: 0, missed: 1, wrong: 1, clarified: 0, unsafe: 1 })
  assert.deepEqual(changes(examples, 'firstPass', 'current').lost, examples.slice(1))
})
