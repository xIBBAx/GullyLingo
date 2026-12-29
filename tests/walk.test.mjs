import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { LENS_SCENES, boxForWord, coverOf, coverWindow, drawnInSoftware, ease, mixCovers, readPosition, steadyScale, walkedTo } from '../src/stage/lens-scenes.js'
import { frameFor, frameInGap } from '../src/stage/frames.js'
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

// Where a point of the painting lies on the page, in pixels.
const onPage = (page, shape, frame, [x, y]) => {
  const [left, top, w, h] = coverOf(page, { width: shape * 1000, height: 1000 }, frame)
  return [(x - left) / w * page.width, (y - top) / h * page.height]
}
const shapeOf = (scene, form) => form === 'mobile' && ['chai', 'auto', 'pharmacy'].includes(scene) ? 1.25 : 16 / 9

test('on a narrow page nobody is ever behind the words above them', () => {
  const pages = [[320, 568], [360, 640], [390, 664], [390, 844], [430, 932], [768, 1024], [834, 1112], [1000, 1300], [844, 390]]
  const stops = { chai: ['opening', 'chai', 'order', 'bill', 'thanks'], auto: ['auto', 'ride', 'silence'], pharmacy: ['pharmacy', 'meera', 'say'], lab: ['lab', 'heard', 'pause', 'tools'], pocket: ['pocket', 'station', 'credits'] }
  for (const [width, height] of pages) for (const scene of WORLDS) for (const stop of stops[scene]) {
    const page = { width, height }, form = width <= 820 ? 'mobile' : 'desktop', shape = shapeOf(scene, form), [x, y] = LENS_SCENES[scene][form].face
    for (const gap of [[0, .55], [.12, .5], [.2, .8], [.3, .9], [.45, 1]]) {
      const free = gap.map(n => n * height), name = [stop, width, height, gap].join(' ')
      const frame = frameInGap(stop, scene, page, free), face = onPage(page, shape, frame, [x, y]), hair = onPage(page, shape, frame, [x, frame.point[1]])
      assert.ok(hair[1] >= free[0], name + ': the title covers their hair')
      assert.ok(face[0] > width * .15 && face[0] < width * .9, name + ': the face is not on the page')
      // The painting is never narrower than the page, so there is no hole beside it.
      assert.ok(frame.size * height * shape >= width, name)
    }
  }
})

test('with room enough, a narrow page shows everyone from their hair down to their hands', () => {
  const hands = { chai: .8, auto: .62, pharmacy: .8, lab: .8, pocket: .84 }
  for (const scene of WORLDS) {
    const page = { width: 390, height: 664 }, free = [150, 560], frame = frameInGap(scene, scene, page, free)
    const [, foot] = onPage(page, shapeOf(scene, 'mobile'), frame, [.5, hands[scene]])
    assert.ok(foot <= free[1] + 1, scene + ' ends at ' + foot.toFixed(0))
  }
})

test('on a wide page the words are on the left and whoever speaks is on the right', () => {
  for (const [width, height] of [[1024, 700], [1280, 720], [1440, 900], [1920, 1080], [2560, 1080]]) {
    for (const [stop, scene] of Object.entries({ opening: 'chai', signs: 'chai', silence: 'auto', meera: 'pharmacy', heard: 'lab', station: 'pocket', thanks: 'chai', chai: 'chai', auto: 'auto', pharmacy: 'pharmacy', lab: 'lab', pocket: 'pocket', bill: 'chai', ride: 'auto', pause: 'lab', tools: 'lab' })) {
      const [x, y] = onPage({ width, height }, 16 / 9, frameFor(stop), LENS_SCENES[scene].desktop.face)
      assert.ok(x > width * .6 && x < width, stop + ' ' + width)
      assert.ok(y > height * .15 && y < height * .75, stop + ' ' + width)
    }
  }
})

test('a word in the street stays inside the room it was given', () => {
  for (const [width, height] of [[390, 664], [768, 1024], [1440, 900]]) for (const ratio of [.7, 1.5, 2.6, 6]) {
    const page = { width, height }, room = [.045, .66, .6, .3], whole = [0, 0, 1, 1]
    const [x, y, w, h] = boxForWord(page, whole, ratio, room)
    near(w * width / (h * height), ratio, 1e-6)
    assert.ok(x >= room[0] - 1e-9 && x + w <= room[0] + room[2] + 1e-9, 'across')
    assert.ok(y >= room[1] - room[3] - 1e-9 && y + h <= room[1] + 1e-9, 'up and down')
  }
})

test('the camera goes from one view to the next without a jump at either end', () => {
  const page = { width: 1440, height: 900 }, painting = { width: 1600, height: 900 }
  const a = coverOf(page, painting, frameFor('signs')), b = coverOf(page, painting, frameFor('order'))
  assert.deepEqual(mixCovers(a, b, 0), a)
  assert.deepEqual(mixCovers(a, b, 1), b)
  mixCovers(a, b, 1e-6).forEach((n, i) => near(n, a[i], 1e-4))
  mixCovers(a, b, 1 - 1e-6).forEach((n, i) => near(n, b[i], 1e-4))
  // Standing still changes nothing, and what is near moves more than what is far.
  walkedTo([.7, .3, .5], [.2, .5], 0).forEach((n, i) => near(n, [.7, .3][i]))
  assert.ok(walkedTo([.7, .3, .9], [.2, .5], .4)[0] > walkedTo([.7, .3, .1], [.2, .5], .4)[0])
})

test('both halves of every shader agree, or Safari and Firefox refuse to link them', () => {
  const source = readFileSync('src/stage/pen.ts', 'utf8')
  assert.equal(source.match(/#version 300 es/g).length, 5)
  // A vertex shader is highp unless told otherwise. Chrome on Windows forgives a mismatch. Others don't.
  assert.equal(source.match(/^precision highp float;$/gm).length, 4)
  assert.doesNotMatch(source, /precision (?:mediump|lowp)|(?:mediump|lowp) (?:float|vec\d|sampler)/)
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
