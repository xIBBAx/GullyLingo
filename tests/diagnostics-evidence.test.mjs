import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { diagnosticOrder, recordings, referencePhrase, scriptLabel } from '../src/diagnostics-evidence.js'
import diagnostics from '../src/diagnostics.json' with { type: 'json' }
import examples from '../src/examples.json' with { type: 'json' }
import { getLesson } from '../src/lesson.js'
import { languages } from '../src/languages.js'
import { clipBytes } from '../src/lesson-integrity.js'

test('all ten saved orders use the opening customer recording and its matching coach transcript', () => {
  assert.deepEqual(recordings.map(item => item.id), Object.keys(languages))
  for (const { id, language } of recordings) {
    const { row, tag, clip, coachAccepted } = diagnosticOrder(id)
    const lesson = getLesson(id, 'chai')[0]
    assert.equal(language, languages[id][0])
    assert.equal(tag, id === 'od' ? 'or' : id)
    assert.equal(clip, './voices/' + id + '-0-model-clear.wav')
    assert.ok(clipBytes(clip) > 44)
    assert.equal(row.original, lesson.model)
    assert.equal(row.phonetic, lesson.phonetic)
    assert.equal(row.prism.intent, 'cutting_chai')
    assert.equal(row.saarasHeard, examples[id][0].heard)
    assert.equal(coachAccepted, examples[id][0].accepted)
  }
  for (const id of ['or', 'en', '__proto__', null]) assert.throws(() => diagnosticOrder(id), RangeError)
})

test('the Roman guides preserve every changed word without rewriting the saved transcript', () => {
  for (const { id } of recordings) {
    const { row, saarasReading, dictateReading } = diagnosticOrder(id)
    assert.equal(saarasReading, ({ gu: 'Ek cutting chaapo.', bn: 'Ekta chhoto cha den.' })[id] ?? row.phonetic)
    assert.equal(dictateReading, ({ mr: 'Ek cutting chai dya.', bn: 'Ekta chhoto cha den.' })[id] ?? row.phonetic)
    assert.equal(row.original, getLesson(id, 'chai')[0].model)
  }
})

test('the Gujarati script field stays unreported and only this transcript has a second Prism measurement', () => {
  const gu = diagnosticOrder('gu')
  assert.equal(gu.saarasTag, 'gu-Deva')
  assert.equal(scriptLabel(gu.row.saarasScript), 'Script unreported')
  assert.equal(scriptLabel(gu.row.dictateScript), 'Gujr')
  assert.equal(gu.row.saarasHeard, 'एक कटिंग चापो।')
  assert.equal(gu.row.dictateHeard, gu.row.original)
  assert.equal(gu.coachAccepted, true)
  assert.equal(gu.row.prism.confidence, 0.963)
  assert.equal(gu.row.prism.understoodProb, 0.947)
  assert.equal(gu.transcriptPrism.understoodProb, 0.324)
  for (const { id } of recordings) {
    if (id !== 'gu') assert.equal(diagnosticOrder(id).transcriptPrism, undefined)
  }
})

test('answers distinguish different wording from punctuation and script labels', () => {
  const changes = { gu: 'Dictate', mr: 'Saaras', bn: 'Different words' }
  for (const { id } of recordings) {
    const { row, pair, question } = diagnosticOrder(id)
    assert.equal(pair, id === 'mr' || id === 'gu')
    assert.equal(question.answer, changes[id] ?? 'Same words', id)
    assert.ok(question.options.includes(question.answer))
    assert.equal(question.options.length, 2)
    if (pair) {
      assert.equal(row[question.answer.toLowerCase() + 'Heard'], row.original)
    } else {
      assert.equal(row.saarasHeard, row.dictateHeard)
      if (id === 'hi' || id === 'od') assert.match(question.explanation, /punctuation/)
    }
  }
})

test('the reported cosine uses the lesson reading and the collector’s English phrase', () => {
  const source = readFileSync(new URL('../server/collect-diagnostics.mjs', import.meta.url), 'utf8')
  assert.ok(source.includes("semanticSimilarity(row.phonetic, '" + referencePhrase + "')"))
  assert.ok(source.includes("decideIntent(0, row.model, code, 'chai')"))
  assert.ok(source.includes("decideIntent(0, '" + diagnostics.languages.gu.saarasHeard + "', 'gu', 'chai')"))
  const differing = recordings.filter(({ id }) => {
    const { row } = diagnosticOrder(id)
    return row.phonetic !== row.mayuraSpokenRoman
  })
  assert.equal(differing.length, 8)
  assert.equal(diagnosticOrder('gu').row.embeddingSimilarity, 0.7929)
  assert.equal(diagnosticOrder('hi').row.phonetic, 'Ek cutting chai, please.')
  assert.equal(diagnosticOrder('hi').row.mayuraSpokenRoman, 'Ek cutting tea, please.')
})
