import assert from 'node:assert/strict'
import test from 'node:test'
import { lessonFiles } from '../scripts/lesson-files.mjs'
import { languages } from '../src/languages.js'
import { getPocketPack, POCKET_CITIES } from '../src/pocket-packs.js'
import { getSceneRows } from '../src/scenes.js'

test('all 540 familiar replies use the same scene and turn as the local model', () => {
  const released = new Set(lessonFiles)
  const pairs = new Set()
  for (const { id, lang } of POCKET_CITIES) {
    const base = getPocketPack(id)
    for (const hints of Object.keys(languages)) {
      if (hints === lang) continue
      const pack = getPocketPack(id, hints)
      assert.equal(pack.hintCode, hints)
      assert.equal(pack.hintName, languages[hints][0])
      assert.equal(pack.lang, lang)
      assert.deepEqual(pack.clipUrls, base.clipUrls)
      assert.equal(pack.clipUrls.length, 12)
      assert.equal(pack.hintClips.length, 6)
      assert.equal(new Set([...pack.clipUrls, ...pack.hintClips]).size, 18)
      assert.deepEqual(pack.phrases.map(p => ({ ...p, hint: null })), base.phrases)
      for (const [i, phrase] of pack.phrases.entries()) {
        const { scene, step, hint, modelClip } = phrase
        const expected = getSceneRows(scene, hints)[step]
        const prefix = './voices/' + (scene === 'chai' ? '' : scene + '-')
        const clip = prefix + hints + '-' + step + '-model-clear.wav'
        assert.deepEqual(hint, { text: expected.model, phonetic: expected.phonetic, clip })
        assert.equal(pack.hintClips[i], clip)
        assert.equal(modelClip, prefix + lang + '-' + step + '-model-clear.wav')
        assert.ok(released.has(clip) && released.has(modelClip))
        pairs.add(clip + ' ' + modelClip)
      }
    }
  }
  assert.equal(pairs.size, 540)
})

test('a familiar reply can come from a turn absent from the familiar city pack', () => {
  const chennai = getPocketPack('chennai', 'kn')
  const bengaluru = getPocketPack('bengaluru', 'hi')
  const mumbai = getPocketPack('mumbai')
  assert.equal(chennai.phrases[0].hint.text, 'ಅಣ್ಣಾ, ಮೀಟರ್ ಹಾಕಿ, ಪ್ಲೀಸ್.')
  assert.equal(bengaluru.phrases[0].hint.text, 'भैया, मीटर से चलिए, प्लीज़।')
  assert.ok(chennai.hintClips.includes('./voices/pharmacy-kn-1-model-clear.wav'))
  assert.ok(!bengaluru.clipUrls.includes('./voices/pharmacy-kn-1-model-clear.wav'))
  assert.ok(bengaluru.hintClips.includes('./voices/auto-hi-1-model-clear.wav'))
  assert.ok(!mumbai.clipUrls.includes('./voices/auto-hi-1-model-clear.wav'))
})

test('English, the local language and unsupported hints leave the original pack intact', () => {
  for (const { id, lang } of POCKET_CITIES) {
    const base = getPocketPack(id)
    assert.equal(base.hintCode, null)
    assert.equal(base.hintName, null)
    assert.deepEqual(base.hintClips, [])
    assert.ok(base.phrases.every(phrase => phrase.hint === null))
    for (const hints of ['en', lang, null, '', 'xx', '__proto__', 'constructor', ['kn'], { code: 'hi' }]) {
      assert.deepEqual(getPocketPack(id, hints), base)
    }
  }
})
