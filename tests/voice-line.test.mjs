import test from 'node:test'
import assert from 'node:assert/strict'
import { fareVoice } from '../src/voice-line.js'
import { fareBreaks } from '../src/internal-pause.js'
import { errand } from '../src/errand.js'

test('the drawn pause matches the silence measured in all ten recordings', () => {
  for (const lang of Object.keys(fareBreaks)) {
    const voice = fareVoice(lang)
    assert.ok(voice.from > 0 && voice.to > voice.from && voice.to < 1, lang)
    assert.equal(voice.pauseMs, Math.round((fareBreaks[lang].end - fareBreaks[lang].start) * 1000 / 22050))
    for (const part of ['before', 'after']) assert.ok(voice.bars.some(bar => bar.part === part && bar.height > 20), lang + ' ' + part)
  }
  assert.throws(() => fareVoice('constructor'))
})

test('nothing stands on the shelf until the learner has asked for it', () => {
  for (const scene of ['chai', 'auto', 'pharmacy']) {
    assert.equal(errand(scene, 0), null)
    for (const done of [1, 2, 3]) assert.ok(errand(scene, done).object && errand(scene, done).words)
  }
  assert.equal(errand('chai', 1).sugar, 2)
  assert.equal(errand('chai', 2).sugar, 1)
  assert.throws(() => errand('chai', 4))
  assert.throws(() => errand('market', 1))
})
