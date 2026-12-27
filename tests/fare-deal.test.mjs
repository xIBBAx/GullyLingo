import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import checks from '../docs/fare-ending-checks.json' with { type: 'json' }
import endings from '../src/fare-endings.json' with { type: 'json' }
import { closingAudio, dealAudio, dealLines, dealResult } from '../src/fare-deal.js'
import { meterReadings } from '../src/fare-offers.js'
import { clipBytes, matchesLessonClip } from '../src/lesson-integrity.js'
import { clipFileFor, POCKET_CITIES } from '../src/pocket-packs.js'
import { measureStudyClip } from '../src/study-audio.js'

const { plan, results } = checks
const rate = 22050
const frame = seconds => Math.round(seconds * rate)
const hash = value => createHash('sha256').update(value).digest('hex')
const read = path => Uint8Array.from(readFileSync(path)).buffer
const refusal = lang => read(new URL('../public/practice/ride/' + lang + '.wav', import.meta.url))
const record = (lang, outcome) => results.find(r => r.lang === lang && r.outcome === outcome)
const firstWord = text => text.normalize('NFC').trim().split(/\s+/u)[0].replace(/\p{P}/gu, '')

test('both scripts share Ravi’s opening and the passenger’s counteroffer in all ten languages', () => {
  assert.equal(hash(JSON.stringify(plan, null, 2) + '\n'), checks.planSha256)
  const languages = POCKET_CITIES.map(city => city.lang).sort()
  assert.equal(languages.length, 10)
  assert.deepEqual(plan.rows.map(r => r.lang).sort(), languages)
  assert.deepEqual(Object.keys(endings).sort(), languages)
  for (const { lang, demand, answer, accepted, refusal } of plan.rows) {
    const yes = dealLines(lang, 'yes')
    const no = dealLines(lang, 'no')
    const { path, sha256, ...agreement } = accepted
    assert.equal(path, clipFileFor('auto', lang, 1, 'response-street'))
    assert.equal(sha256, record(lang, 'yes').digest)
    assert.equal(yes.tag, lang === 'od' ? 'or' : lang)
    assert.equal(yes.tag, no.tag)
    assert.deepEqual(yes.turns, [demand, { ...answer, speaker: 'Passenger' }, agreement])
    assert.deepEqual(no.turns, [yes.turns[0], yes.turns[1], {
      ...refusal, speaker: 'Ravi', gloss: 'No, please find another auto.'
    }])
    assert.deepEqual(dealLines(lang, 'yes'), yes)
  }
})

test('the saved first-word check finds the written refusal in 10 refusals and 0 agreements', () => {
  assert.equal(results.length, 20)
  for (const { lang, first, refusal } of plan.rows) {
    const expected = firstWord(first)
    assert.equal(firstWord(refusal.text), expected)
    for (const outcome of ['yes', 'no']) {
      const { transcript, words } = record(lang, outcome)
      const lead = firstWord(transcript)
      assert.equal(lead, firstWord(words[0].text))
      assert.equal(lead === expected, outcome === 'no', lang + ' ' + outcome)
    }
  }
})

test('a demand for ₹20 extra never becomes an agreed surcharge', () => {
  for (const meter of meterReadings) {
    for (const choice of ['meter', 'extra', 'none']) {
      assert.deepEqual(dealResult('yes', choice, meter), {
        correct: choice === 'meter', requested: meter + 20, agreed: meter
      })
      assert.deepEqual(dealResult('no', choice, meter), {
        correct: choice === 'none', requested: meter + 20, agreed: null
      })
    }
  }
})

test('invalid choices, language keys, damaged WAVs and mismatched lengths are rejected', () => {
  const source = refusal('hi')
  for (const lang of [undefined, 'en', '__proto__', 'constructor', ['hi']]) {
    assert.throws(() => dealLines(lang, 'yes'), RangeError)
    assert.throws(() => closingAudio(lang, 'no', source), RangeError)
  }
  for (const key of [null, undefined, 0, 'maybe', ['no']]) {
    assert.throws(() => dealLines('hi', key), RangeError)
    assert.throws(() => dealResult(key, 'meter', 120), RangeError)
    assert.throws(() => dealResult('no', key, 120), RangeError)
    assert.throws(() => closingAudio('hi', key, source))
  }
  for (const meter of ['120', 125, NaN, -1, null]) {
    assert.throws(() => dealResult('yes', 'meter', meter), RangeError)
  }
  const damaged = source.slice(0)
  new DataView(damaged).setUint32(24, 44100, true)
  const valid = closingAudio('hi', 'no', source)
  for (const bad of [null, new Uint8Array(source), source.slice(0, -2), damaged]) {
    assert.throws(() => closingAudio('hi', 'no', bad))
    assert.throws(() => dealAudio(bad, source, valid))
    assert.throws(() => dealAudio(source, bad, valid))
    assert.throws(() => dealAudio(source, source, { bytes: bad }))
  }
  assert.throws(() => closingAudio('hi', 'yes', source))
  assert.throws(() => closingAudio('mr', 'no', source))
})

function verifyEnding(lang, outcome, source) {
  const saved = record(lang, outcome)
  const before = Buffer.from(source)
  assert.equal(hash(before), saved.digest)
  assert.equal(source.byteLength, saved.bytes)
  const info = measureStudyClip(source)
  assert.equal(info.clipMs, saved.ms)
  assert.equal(info.spanMs, saved.measured)
  const closing = closingAudio(lang, outcome, source)
  const maxSize = Math.max(endings[lang].bytes, clipBytes(clipFileFor('auto', lang, 1, 'response-street')))
  assert.equal(closing.bytes.byteLength, maxSize)
  assert.equal(frame(closing.lastSound), info.activeEnd)
  assert.equal(measureStudyClip(closing.bytes).activeEnd, info.activeEnd)
  assert.ok(Buffer.from(closing.bytes, 44, source.byteLength - 44).equals(before.subarray(44)))
  assert.ok(new Uint8Array(closing.bytes, source.byteLength).every(b => b === 0))
  assert.equal(hash(Buffer.from(source)), saved.digest)
  return closing
}

test('all ten public refusal WAVs match their hashes and only gain trailing silence', () => {
  for (const { lang } of plan.rows) {
    const saved = record(lang, 'no')
    assert.equal(endings[lang].sha256, saved.digest)
    assert.equal(endings[lang].bytes, saved.bytes)
    verifyEnding(lang, 'no', refusal(lang))
  }
})

const voices = process.env.LESSON_VOICES_DIR || fileURLToPath(new URL('../dist-site/voices', import.meta.url))
async function loadVoice(lang, kind) {
  const path = clipFileFor('auto', lang, 1, kind)
  const source = read(join(voices, path.slice('./voices/'.length)))
  assert.equal(await matchesLessonClip(path, source), true, path)
  return source
}

// Reconstruct the expected PCM from the three untouched sources and cue times.
// All gaps and trailing padding must be digital zero. No source sample is mixed.
function verifyExchange(result, opening, reply, ending) {
  const { bytes, openingEnd, passengerAt, passengerEnd, driverAt, lastSound } = result
  const expected = Buffer.alloc(bytes.byteLength - 44)
  const gapFrames = Math.round(350 * rate / 1000)
  assert.equal(frame(openingEnd), measureStudyClip(opening).activeEnd)
  assert.equal(frame(passengerAt) - frame(openingEnd), gapFrames)
  assert.equal(frame(driverAt) - frame(passengerEnd), gapFrames)
  assert.equal(frame(lastSound), measureStudyClip(bytes).activeEnd)
  assert.ok(openingEnd < passengerAt && passengerAt < passengerEnd && passengerEnd < driverAt && driverAt < lastSound)
  expected.set(new Uint8Array(opening, 44))
  for (const [source, at] of [[reply, passengerAt], [ending, driverAt]]) {
    const start = frame(at) - measureStudyClip(source).activeStart
    expected.set(new Uint8Array(source, 44), 2 * start)
  }
  assert.ok(expected.equals(Buffer.from(bytes, 44)), 'Original samples or intervening silence changed')
}

test('the 20 complete rides preserve all three recordings and hide ending length', {
  skip: !process.env.LESSON_VOICES_DIR && !existsSync(voices) && 'Packaged voices are unavailable'
}, async () => {
  for (const { lang } of plan.rows) {
    const opening = await loadVoice(lang, 'line-street')
    const reply = await loadVoice(lang, 'model-clear')
    const accepted = await loadVoice(lang, 'response-street')
    const declined = refusal(lang)
    const yes = verifyEnding(lang, 'yes', accepted)
    const no = verifyEnding(lang, 'no', declined)
    assert.equal(yes.bytes.byteLength, no.bytes.byteLength, lang)
    const a = dealAudio(opening, reply, yes)
    const b = dealAudio(opening, reply, no)
    assert.equal(a.bytes.byteLength, b.bytes.byteLength, lang)
    for (const key of ['openingEnd', 'passengerAt', 'passengerEnd', 'driverAt']) {
      assert.equal(a[key], b[key], lang + ' ' + key)
    }
    verifyExchange(a, opening, reply, accepted)
    verifyExchange(b, opening, reply, declined)
  }
})
