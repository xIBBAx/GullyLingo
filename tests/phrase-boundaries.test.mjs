import test from 'node:test'
import assert from 'node:assert/strict'
import { languages } from '../src/languages.js'
import { sampleAnswer } from '../src/lesson.js'
import { SCENE_IDS, getSceneRows } from '../src/scenes.js'

test('pauses separate complete words in native and Roman examples', () => {
  for (const source of Object.keys(languages)) {
    const target = source === 'ta' ? 'kn' : 'ta'
    for (const scene of SCENE_IDS) {
      for (const [i, row] of getSceneRows(scene, source).entries()) {
        for (const line of [row.model, row.phonetic]) {
          const compact = line.replace(/([.,!?।]) +/gu, '$1') + '…'
          assert.equal(sampleAnswer(i, compact, source, scene)?.style, 'example', compact)
          assert.equal(sampleAnswer(i, compact, target, scene, source)?.style, 'meaning', compact)
          assert.equal(sampleAnswer(i, compact, target, scene), null, compact)
        }
      }
    }
  }
})

test('do not collapse numbers, split words, extra requests or unsafe additions into a pass', () => {
  const accepts = (step, text, scene = 'auto') => sampleAnswer(step, text, 'ta', scene, 'kn')?.pass === true
  assert.ok(accepts(2, '100 Feet Road.'))
  for (const s of ['1.00 feet road', '10,0 feet road', '1..0!0 feet road', '100.0 feet road', '100 feet road? airport!', '₹100 feet road']) {
    assert.ok(!accepts(2, s), s)
  }
  for (const s of ["met'er", 'met’er', 'met-er', 'met.er', 'met,er', 'met…er', 'no,meter', 'meter?no', 'Anna,meter haaki,please.₹150']) {
    assert.ok(!accepts(0, s), s)
  }
  for (const s of ['after food,4 tablets', 'after,food?no', 'not,after food', 'Howdu,ootada nantara. Khaali hotteyalli tagobaaradu alva?4mg']) {
    assert.ok(!accepts(1, s, 'pharmacy'), s)
  }
})

test('only the complete Malayalam station-u example gets these suffix variants', () => {
  const row = getSceneRows('auto','ml')[2]
  for (const spelling of ['station-u','stationu','station u']) {
    const text = row.phonetic.replace('station-u', spelling)
    assert.equal(sampleAnswer(2, text, 'ml', 'auto')?.style, 'example')
    assert.equal(sampleAnswer(2, text, 'ta', 'auto', 'ml')?.style, 'meaning')
    assert.equal(sampleAnswer(2, text, 'ta', 'auto', 'kn'), null)
    assert.equal(sampleAnswer(2, text + ' airport', 'ta', 'auto', 'ml'), null)
    assert.equal(sampleAnswer(2, spelling, 'ta', 'auto', 'ml'), null)
  }
})
