import test from 'node:test'
import assert from 'node:assert/strict'
import study from '../src/field-study.json' with { type: 'json' }
import { pairedStudy, formatPoints } from '../src/paired-study.js'

test('the ten published Saaras pairs include opposite Bengali and Malayalam gaps', () => {
  const result = pairedStudy(study, 'saaras')
  assert.deepEqual([result.n, result.nativeMean, result.mixedMean, result.mean], [10, 81.09, 82.67, 1.58])
  assert.deepEqual(result.low, {
    code: 'ml', language: 'Malayalam', native: 60.2, mixed: 78.1,
    gap: 17.9, without: -0.23, change: -1.81
  })
  assert.deepEqual(result.high, {
    code: 'bn', language: 'Bengali', native: 81.8, mixed: 62.9,
    gap: -18.9, without: 3.86, change: 2.28
  })
  assert.equal(result.rows.find(row => row.code === 'od').gap, 0)
})

test('Dictate uses its own scores. Each exclusion removes the entire named pair', () => {
  const result = pairedStudy(study, 'dictate')
  assert.deepEqual([result.n, result.nativeMean, result.mixedMean, result.mean], [10, 81.2, 82.15, 0.95])
  assert.deepEqual([result.low.code, result.low.without, result.high.code, result.high.without],
    ['ml', -0.87, 'bn', 2.57])
  for (const model of ['saaras', 'dictate']) {
    for (const row of pairedStudy(study, model).rows) {
      const others = study.pairs.filter(p => p.code !== row.code)
      const sum = others.reduce((s, p) => s + p.codemix[model].understood - p.native[model].understood, 0)
      assert.equal(row.without, Number((100 * sum / others.length).toFixed(2)))
    }
  }
})

test('pairing is independent of file order and precomputed summary scores', () => {
  const copy = structuredClone(study)
  copy.pairs.reverse()
  copy.summary.codemixSaarasUnderstood = 0
  const before = structuredClone(copy)
  for (const model of ['saaras', 'dictate']) assert.deepEqual(pairedStudy(copy, model), pairedStudy(study, model))
  assert.deepEqual(copy, before)
})

function pair(code, native, mixed) {
  return { code, language: code.toUpperCase(), native: { saaras: { understood: native } },
    codemix: { saaras: { understood: mixed } } }
}

test('count bounds, ties and changes are calculated before rounding', () => {
  const two = pairedStudy({ pairs: [pair('hi', 0, 1), pair('mr', 1, 0)] }, 'saaras')
  assert.deepEqual([two.mean, two.low.without, two.high.without], [0, -100, 100])
  const pairs = [pair('hi', 0, 0.001), pair('mr', 0, 0), pair('te', 1, 1), pair('bn', 0, 0)]
  const result = pairedStudy({ pairs }, 'saaras')
  assert.deepEqual([result.mean, result.high.code, result.high.without, result.high.change], [0.03, 'bn', 0.03, 0.01])
  assert.equal(result.low.change, -0.03)
})

test('missing or invalid scores cannot become zero or silently shrink the sample', () => {
  const hi = pair('hi', 0.5, 0.7)
  const mr = pair('mr', 0.5, 0.6)
  for (const pairs of [null, {}, [], [hi], [hi, null], [hi, hi], [hi, { ...mr, language: 'HI' }],
    [hi, { ...mr, code: '' }], [hi, { ...mr, native: {} }], [hi, { ...mr, codemix: null }]]) {
    assert.equal(pairedStudy({ pairs }, 'saaras'), null)
  }
  for (const score of [undefined, null, NaN, Infinity, -Infinity, -0.001, 1.001, '0.5', false]) {
    assert.equal(pairedStudy({ pairs: [hi, pair('mr', 0.5, score)] }, 'saaras'), null)
  }
  assert.equal(pairedStudy(null, 'dictate'), null)
  assert.equal(pairedStudy(study, 'other'), null)
  assert.equal(pairedStudy({ ...study, pairs: study.pairs.slice(1) }, 'dictate'), null)
})

test('point labels expose direction, consistent precision and unavailable estimates', () => {
  assert.deepEqual([1.58, -0.23, 0, -0, -0.0001, 0.1 + 0.2, NaN, Infinity, null].map(formatPoints),
    ['+1.58', '−0.23', '0.00', '0.00', '0.00', '+0.30', 'Unavailable', 'Unavailable', 'Unavailable'])
})

test('the downloadable report retains every paired link and separates text translation from recognition', async () => {
  const { buildFieldReportMarkdown } = await import('../src/field-report.js')
  const report = buildFieldReportMarkdown()
  assert.match(report, /\+1\.58 points for Saaras and \+0\.95 for Dictate/)
  assert.ok(report.includes('| Malayalam | +17.90 | −0.23 | +17.30 | −0.87 |'))
  assert.ok(report.includes('| Bengali | −18.90 | +3.86 | −13.60 | +2.57 |'))
  assert.ok(report.includes('ten original native-script texts'))
  assert.ok(study.methodology.includes('ten original native-script inputs'))
  for (const { code } of study.pairs) {
    for (const variant of ['native', 'codemix']) {
      assert.ok(report.includes('listen=' + code + '-' + variant + ')'))
    }
  }
})
