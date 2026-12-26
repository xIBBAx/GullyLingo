import assert from 'node:assert/strict'
import test from 'node:test'
import { languages } from '../src/languages.js'
import { sampleAnswer } from '../src/lesson.js'
import { getSceneRows, SCENE_IDS } from '../src/scenes.js'

const codes = Object.keys(languages)

test('all 90 language pairs accept the selected familiar reply as meaning on the exact turn', () => {
  let turns = 0
  for (const target of codes) {
    for (const hints of codes) {
      if (target === hints) continue
      const unrelated = codes.find(code => code !== hints && code !== target)
      for (const scene of SCENE_IDS) {
        const rows = getSceneRows(scene, hints)
        for (const [step, row] of rows.entries()) {
          turns++
          const where = [scene, step, target, hints].join('/')
          for (const text of [row.model, row.phonetic]) {
            const answer = sampleAnswer(step, text, target, scene, hints)
            assert.equal(answer?.pass, true, where)
            assert.equal(answer.style, 'meaning', where)
            assert.equal(answer.matchedHint, hints, where)
            assert.ok(answer.feedback.includes(languages[target][0]), where)
            const normalized = '  ' + text.normalize('NFD').toUpperCase().replaceAll(' ', '   ') + '  '
            assert.deepEqual(sampleAnswer(step, normalized, target, scene, hints), answer, where)
            assert.equal(sampleAnswer(step, text, target, scene), null, where)
            assert.equal(sampleAnswer(step, text, target, scene, unrelated), null, where)
            for (const wrong of rows.keys()) {
              if (wrong !== step) assert.equal(sampleAnswer(wrong, text, target, scene, hints), null, where)
            }
          }
          for (const distractor of [row.line, row.latin, row.response, ...row.helps.filter(v => v !== row.phonetic)]) {
            assert.notEqual(sampleAnswer(step, distractor, target, scene, hints)?.pass, true, where)
          }
        }
      }
    }
  }
  assert.equal(turns, 810)
})

test('target examples and known wrong options keep their original verdicts with any hints', () => {
  for (const target of codes) {
    for (const scene of SCENE_IDS) {
      for (const [step, row] of getSceneRows(scene, target).entries()) {
        for (const text of [row.model, ...row.helps]) {
          const expected = sampleAnswer(step, text, target, scene)
          assert.equal(expected.style, 'example')
          assert.equal(expected.pass, text === row.model || text === row.phonetic)
          for (const hints of [...codes, 'en']) {
            assert.deepEqual(sampleAnswer(step, text, target, scene, hints), expected)
          }
        }
      }
    }
  }
})

test('Tamil with Kannada and Kannada with Hindi keep the existing short aliases and accept complete replies', () => {
  const full = 'ಅಣ್ಣಾ, ಮೀಟರ್ ಹಾಕಿ, ಪ್ಲೀಸ್.'
  assert.equal(sampleAnswer(0, full, 'ta', 'auto', 'kn')?.style, 'meaning')
  assert.equal(sampleAnswer(0, 'Anna, meter haaki, please.', 'ta', 'auto', 'kn')?.style, 'meaning')
  assert.equal(sampleAnswer(0, 'भैया, मीटर से चलिए, प्लीज़।', 'kn', 'auto', 'hi')?.style, 'meaning')
  assert.equal(sampleAnswer(0, 'Bhaiya, meter se chaliye, please.', 'kn', 'auto', 'hi')?.style, 'meaning')
  for (const alias of ['ಮೀಟರ್ ಹಾಕಿ', 'मीटर से चलिए', 'meter please']) {
    const existing = sampleAnswer(0, alias, 'ta', 'auto')
    assert.equal(existing.style, 'meaning')
    assert.deepEqual(sampleAnswer(0, alias, 'ta', 'auto', 'kn'), existing)
  }
  for (const invalid of ['en', 'ta', 'xx', '__proto__', 'constructor', '', null, ['kn']]) {
    assert.equal(sampleAnswer(0, full, 'ta', 'auto', invalid), null)
  }
})

test('fragments, mixed intentions and added amounts do not become familiar replies', () => {
  for (const [scene, step, text] of [
    ['auto', 0, 'ಅಣ್ಣಾ, ಮೀಟರ್ ಹಾಕಿ, ಪ್ಲೀಸ್. ₹150'],
    ['auto', 1, 'Meter ashte kodtini'],
    ['chai', 1, 'ಸಕ್ಕರೆ ಸ್ವಲ್ಪ ಕಡಿಮೆ ಹಾಕಿ. ಬೇಡ.'],
    ['pharmacy', 0, 'ಜ್ವರ ಮತ್ತು ತಲೆನೋವು ಇದೆ'],
    ['pharmacy', 0, 'Jwara mattu talenovu ide, paracetamol sigutta? 2'],
    ['pharmacy', 1, 'ಊಟದ ನಂತರ.'],
    ['pharmacy', 1, 'Howdu, ootada nantara.'],
    ['pharmacy', 1, 'Khaali hotteyalli tagobaaradu alva?'],
    ['pharmacy', 2, 'ಬಿಲ್ ಕೊಡಿ.']
  ]) {
    assert.equal(sampleAnswer(step, text, 'ta', scene, 'kn'), null, text)
  }
})
