import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compareFares, fareRound, meterReadings } from '../src/fare-offers.js'
import { fareLines } from '../src/fare-round.js'
import { getLesson } from '../src/lesson.js'
import { clipBytes, matchesLessonClip } from '../src/lesson-integrity.js'
import { POCKET_CITIES, getPocketPack } from '../src/pocket-packs.js'
import guides from '../src/scene-guides.json' with { type: 'json' }

test('offer order and starting meter use separate draws, with either offer able to win', () => {
  for (const [order, steps] of [[0, [0, 1]], [0.5, [1, 0]]]) {
    for (const [reading, meter] of [[0.499, 120], [0.999, 140]]) {
      const draws = [order, reading]
      const round = fareRound(() => draws.shift())
      assert.deepEqual(round, { steps, meter })
      assert.equal(draws.length, 0)
      assert.equal(compareFares(round.steps, round.meter).saving, 10)
    }
  }
})

test('the flat quote stays at ₹150 and only the extra-charge quote follows the meter', () => {
  assert.deepEqual(meterReadings, [100, 110, 120, 130, 140, 150, 160])
  assert.ok(Object.isFrozen(meterReadings))
  for (const [meter, extraTotal, first, reversed, saving] of [
    [100, 120, 'B', 'A', 30],
    [110, 130, 'B', 'A', 20],
    [120, 140, 'B', 'A', 10],
    [130, 150, 'same', 'same', 0],
    [140, 160, 'A', 'B', 10],
    [150, 170, 'A', 'B', 20],
    [160, 180, 'A', 'B', 30]
  ]) {
    assert.deepEqual(compareFares(Object.freeze([0, 1]), meter), { totals: [150, extraTotal], winner: first, saving })
    assert.deepEqual(compareFares(Object.freeze([1, 0]), meter), { totals: [extraTotal, 150], winner: reversed, saving })
  }
})

test('invalid draws, recordings and readings cannot produce a fare', () => {
  assert.throws(() => fareRound(null), TypeError)
  for (const invalid of [-0.01, 1, NaN, Infinity, '0', null, undefined]) {
    for (const values of [[invalid, 0], [0, invalid]]) {
      assert.throws(() => fareRound(() => values.shift()), RangeError)
    }
  }
  for (const steps of [null, undefined, '01', { 0: 0, 1: 1, length: 2 }, [], [0], [0, 1, 2], [0, 0], [1, 1],
    [0, 2], [1, -1], [1, '0'], [false, 1], [0, NaN], Array(2)]) {
    assert.throws(() => compareFares(steps, 130), RangeError)
  }
  for (const meter of [null, undefined, '130', [130], 90, 125, 130.5, 170, NaN, Infinity]) {
    assert.throws(() => compareFares([1, 0], meter), RangeError)
  }
})

// Spellings are those in Ravi's lines, including the published Roman readings.
const flatWords = {
  hi: ['डेढ़ सौ', 'dedh sau'], mr: ['दीडशे', 'dedshe'],
  ta: ['நூற்று ஐம்பது', 'nootru aimbadhu'], kn: ['ನೂರಾ ಐವತ್ತು', 'noora aivattu'],
  te: ['నూట యాభై', 'noota yaabhai'], ml: ['നൂറ്റമ്പത്', 'noottambathu'],
  bn: ['দেড়শো', 'dersho'], gu: ['દોઢસો', 'dodhso'],
  pa: ['ਡੇਢ ਸੌ', 'dedh sau'], od: ['ଦେଢ଼ଶହ', 'dedhashaha']
}

test('all ten native and Roman transcripts and eleven hint languages agree on the offer order', () => {
  assert.deepEqual(POCKET_CITIES.map(city => city.lang).sort(), Object.keys(flatWords).sort())
  assert.deepEqual(Object.keys(guides.auto).sort(), [...Object.keys(flatWords), 'en'].sort())
  for (const [lang, [native, roman]] of Object.entries(flatWords)) {
    const [flat, extra] = getLesson(lang, 'auto')
    const fare = fareLines(lang)
    assert.ok(flat.line.includes(native) && flat.latin.includes(roman), lang)
    assert.ok(extra.line.includes(fare.native) && extra.latin.includes(fare.twenty), lang)
    assert.ok(extra.latin.includes(fare.extra), lang)
    assert.equal(flat.meaning, 'Indiranagar will be ₹150 flat.')
    assert.equal(extra.meaning, 'Traffic is heavy. Give me ₹20 over the meter.')
  }
  for (const [lang, lines] of Object.entries(guides.auto)) {
    assert.deepEqual(lines[1].match(/\d+/g), ['150'], lang)
    assert.deepEqual(lines[3].match(/\d+/g), ['20'], lang)
  }
})

const voices = process.env.LESSON_VOICES_DIR || fileURLToPath(new URL('../dist-site/voices', import.meta.url))
const verifyAudio = Boolean(process.env.LESSON_VOICES_DIR || existsSync(voices))

test('every full city pack includes both offers in clear and street recordings', async () => {
  for (const { id, lang } of POCKET_CITIES) {
    const pack = getPocketPack(id)
    assert.equal(pack.lang, lang)
    for (const step of [0, 1]) {
      for (const voice of ['clear', 'street']) {
        const name = `auto-${lang}-${step}-line-${voice}.wav`
        const path = './voices/' + name
        assert.equal(pack.downloadClips.filter(clip => clip === path).length, 1, path)
        assert.ok(clipBytes(path) > 44, path)
        // A source-only checkout has the manifest. A site build also has the WAVs.
        if (verifyAudio) {
          const bytes = Uint8Array.from(readFileSync(join(voices, name))).buffer
          assert.equal(await matchesLessonClip(path, bytes), true, path)
        }
      }
    }
  }
})
