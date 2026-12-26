import assert from 'node:assert/strict'
import test from 'node:test'
import { lessonFiles } from '../scripts/lesson-files.mjs'
import { languages } from '../src/languages.js'
import { getPocketPack, POCKET_CITIES, restoredHints } from '../src/pocket-packs.js'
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

test('a city save includes every scripted voice the three playable scenes request', () => {
  const released = new Set(lessonFiles)
  const total = new Set()
  for (const { id, lang } of POCKET_CITIES) {
    const city = getPocketPack(id)
    assert.equal(city.sceneClips.length, 23)
    // Nine prompts in two deliveries, nine models, eight spoken confirmations.
    assert.equal(new Set(city.downloadClips).size, 35)
    const onlyLocal = lessonFiles.filter(path => path.match(new RegExp('/(?:auto-|pharmacy-)?' + lang + '-')) &&
      !path.endsWith('pharmacy-' + lang + '-1-response-street.wav'))
    assert.deepEqual([...city.downloadClips].sort(), onlyLocal)
    for (const hint of ['en', ...Object.keys(languages)]) {
      const pack = getPocketPack(id, hint)
      const expected = hint === 'en' || hint === lang ? 35 : 41
      assert.equal(pack.downloadClips.length, expected)
      assert.equal(new Set(pack.downloadClips).size, expected)
      assert.deepEqual(pack.downloadClips.slice(0, 12), city.clipUrls)
      assert.deepEqual(pack.downloadClips.slice(12, -23), pack.hintClips)
      assert.deepEqual(pack.downloadClips.slice(-23), city.sceneClips)
      for (const file of pack.downloadClips) {
        assert.ok(released.has(file))
        total.add(file)
      }
    }
  }
  assert.equal(total.size, 350)
})

test('a bare offline launch uses a complete familiar language for that city', async () => {
  const kn = getPocketPack('chennai', 'kn')
  const hi = getPocketPack('chennai', 'hi')
  const saved = new Set([...kn.hintClips, ...hi.hintClips.slice(0, 5)])
  const count = async paths => paths.filter(path => saved.has(path)).length
  const restore = (...choices) => restoredHints('chennai', choices, count)
  assert.equal(await restore('kn', 'hi'), 'kn')
  assert.equal(await restore('hi', 'kn'), 'kn')
  assert.equal(await restore(undefined, 'kn'), 'kn')
  assert.equal(await restore('hi'), 'en')
  assert.equal(await restore('en', 'kn'), 'en')
  assert.equal(await restore('ta', 'kn'), 'ta')
  assert.equal(await restore('constructor', '', null), 'en')
  saved.add(hi.hintClips[5])
  assert.equal(await restore('hi', 'kn'), 'hi')
})
