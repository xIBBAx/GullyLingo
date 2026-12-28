import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { LENS_SCENES, MOVING, coverWindow, depthMap, drawnInSoftware, ease, mapsAt, movingDepth, readPosition, steadyScale } from '../src/stage/lens-scenes.js'
import { envelopeOf } from '../src/voice-level.js'
import { keepsSounds, sameWords } from '../src/say-guard.js'
import { languages } from '../src/languages.js'
import { getLesson } from '../src/lesson.js'
import { WORLDS } from '../src/media/posters.js'

const json = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'))
const wav = name => { const b = readFileSync('public/practice/' + name); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, a + ' is not ' + b)

test('the lens crops a picture exactly as the browser does', () => {
  const wide = { width: 1280, height: 720 }
  assert.deepEqual(coverWindow({ width: 1280, height: 720 }, wide, [.5, .34]), [0, 0, 1, 1])
  const tall = coverWindow({ width: 390, height: 844 }, wide, [.8, .5])
  near(tall[2], (390 / 844) / (1280 / 720)); near(tall[0], (1 - tall[2]) * .8); assert.equal(tall[3], 1)
  const flat = coverWindow({ width: 2400, height: 600 }, wide, [.5, .34])
  near(flat[3], (1280 / 720) / 4); near(flat[1], (1 - flat[3]) * .34)
  assert.deepEqual(readPosition('80% 16%'), [.8, .16])
  assert.deepEqual(readPosition('left top'), [.5, .5])
})

test('a tall screen keeps the face in view when nothing says how to crop', () => {
  for (const scene of WORLDS) for (const form of ['desktop', 'mobile']) {
    const { face, near: close } = LENS_SCENES[scene][form]
    for (const point of [face, close]) assert.ok(point.length === 3 && point.every(n => n >= 0 && n <= 1), scene)
    const [x, y, w, h] = coverWindow({ width: 390, height: 844 }, { width: 1280, height: 720 }, null, face)
    assert.ok(x >= 0 && y >= 0 && x + w <= 1 + 1e-9 && y + h <= 1 + 1e-9, scene)
    assert.ok(face[0] > x + w * .1 && face[0] < x + w * .9, scene + ' face is cropped')
    // Depth costs less than a small photograph, and every painting has it.
    assert.ok(statSync('public/' + depthMap(scene, form)).size < 24 * 1024)
  }
})

test('both halves of every shader agree, or Safari and Firefox refuse to link them', () => {
  const source = readFileSync('src/stage/lens.ts', 'utf8')
  assert.equal(source.match(/#version 300 es/g).length, 5)
  // A vertex shader is highp unless told otherwise. Chrome on Windows forgives a mismatch. Others don't.
  assert.doesNotMatch(source, /precision (?:mediump|lowp)|(?:mediump|lowp) (?:float|vec\d|sampler)/)
})

test('the moving maps cover the whole loop and meet at the seam', () => {
  // Ten seconds of film, a map for every fifth frame.
  assert.equal(MOVING.frames * MOVING.seconds, 10)
  assert.deepEqual(mapsAt(0), { from: 0, to: 1, blend: 0 })
  const last = mapsAt(9.95)
  assert.deepEqual([last.from, last.to], [47, 0])
  assert.ok(last.blend > .7 && last.blend < .8)
  assert.equal(mapsAt(10).from, 0)
  for (const form of ['desktop', 'mobile']) assert.ok(statSync('public/' + movingDepth('pocket', form)).size < 128 * 1024)
  assert.equal(movingDepth('chai', 'desktop'), null)
})

test('the camera moves the same distance at any frame rate', () => {
  let slow = 0, fast = 0
  for (let i = 0; i < 30; i++) slow = ease(slow, 1, 3, 1 / 30)
  for (let i = 0; i < 144; i++) fast = ease(fast, 1, 3, 1 / 144)
  near(slow, fast, 1e-6)
})

test('a slow device gets a smaller picture, and a very slow one gets the film at once', () => {
  assert.equal(steadyScale(1, 1 / 144), 1)
  assert.equal(steadyScale(1, 1 / 60), 1)
  // 30 frames a second: draw about half the points and it runs smoothly again.
  const smaller = steadyScale(1, 1 / 30)
  assert.ok(smaller > .6 && smaller < .8)
  assert.equal(steadyScale(smaller, 1 / 60), smaller)
  // It always takes a real step, and never more than two before it gives up.
  assert.ok(steadyScale(smaller, 1 / 36) <= smaller - .12)
  assert.equal(steadyScale(.55, 1 / 30), 0)
  // At two frames a second, 6.0 needed about two minutes to count enough slow frames.
  assert.equal(steadyScale(1, 1 / 2), 0)
  for (const name of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)))', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Microsoft Basic Render Driver']) assert.ok(drawnInSoftware(name), name)
  for (const name of ['ANGLE (NVIDIA GeForce GTX 1660 Ti Direct3D11)', 'Apple GPU', 'Adreno (TM) 740', 'Mali-G78', 'Intel(R) UHD Graphics 620']) assert.ok(!drawnInSoftware(name), name)
})

test('the light can follow a voice, and silence is dark', () => {
  const levels = envelopeOf(wav('heard-one.wav'))
  assert.ok(Math.max(...levels) === 1 && Math.min(...levels) < .02)
  near(levels.length / 60, json('src/one-or-twenty-one.json').clips.one.ms / 1000, .03)
  assert.equal(envelopeOf(new ArrayBuffer(64)), null)
})

test('a spelling is shown only when it says the word it came from', () => {
  const pairs = []
  for (const lang of Object.keys(languages)) {
    for (const [native, roman] of json('server/say-lines.json').languages[lang]) pairs.push([native, roman])
    for (const scene of ['chai', 'auto', 'pharmacy']) for (const row of getLesson(lang, scene)) pairs.push([row.model, row.phonetic], [row.line, row.latin])
  }
  const kept = pairs.filter(([native, roman]) => keepsSounds(native, roman)).length
  assert.equal(pairs.length, 220)
  // Turning a few good spellings away is safe. The learner still hears the line.
  assert.ok(kept / pairs.length > .92, kept + ' of 220 kept')
  // Real answers from the transliteration service, each with another word in it.
  for (const [native, roman] of [
    ['ಭಾಇ', 'Bhai extra'], ['ನಿಮಗೆ cough-ಗೋಸ್ಕರ ಏನಾದ್ರೂ ಇದೆಯಾ?', 'Aapnaku cough-goskara enaadru ideyaa?'],
    ['ଭାଇ, ମିଟର ଲଗାଇ ଚାଲନ୍ତୁ', 'Bhai, meter lagaakar chalanntu'], ['கொஞ்சம் spicy-ஆ', 'Kanchchhumpa spicy-aa'],
    ['ఎక్కడికి వెళ్తుంది', 'ekadiki jaatthundi'], ['ಈ bus ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೆ?', 'Ee bus ellige jaagutte?']
  ]) assert.equal(keepsSounds(native, roman), false, roman)
  assert.equal(keepsSounds('', 'x'), false)
  assert.equal(sameWords('चाय, प्लीज़!', 'चाय प्लीज़'), 1)
  assert.ok(sameWords('ek chai', 'do coffee') < .5)
})

test('every line on the walk is there in all ten languages and lasts as long as the page says', () => {
  const say = json('src/say-lines.json'), sight = json('src/sight-lines.json')
  assert.equal(say.english.length, 4)
  for (const lang of Object.keys(languages)) {
    assert.equal(say.languages[lang].length, 4)
    assert.equal(sight.languages[lang].length, 3)
    for (const [name, ms] of [...say.languages[lang].map((line, i) => [`say-${lang}-${i}.wav`, line[2]]), ...sight.languages[lang].map((line, i) => [`sight-${lang}-${i}.wav`, line[2]])]) {
      const audio = readFileSync('public/practice/' + name)
      near((audio.length - 44) / audio.readUInt32LE(28) * 1000, ms, 40)
    }
  }
})

test('one tea became twenty-one as often as the page claims', () => {
  const { takes, clips } = json('src/one-or-twenty-one.json')
  const count = (line, model) => takes.filter(take => take.line === line && take[model].includes('21')).length
  for (const model of ['saaras', 'dictate']) assert.deepEqual([count('just', model), count('only', model), count('twenty', model)], [4, 0, 6], model)
  for (const line of ['just', 'only', 'twenty']) assert.equal(takes.filter(take => take.line === line).length, 6)
  assert.ok(clips.one.saaras.includes('21') && clips.one.dictate.includes('21'))
  assert.ok(!clips.bas.saaras.includes('21') && !clips.bas.dictate.includes('21'))
})
