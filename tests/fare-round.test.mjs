import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { fareLines, fareQuestions } from '../src/fare-round.js'
import { fareBreaks } from '../src/internal-pause.js'
import { getLesson } from '../src/lesson.js'
import { POCKET_CITIES, getPocketPack } from '../src/pocket-packs.js'
import { plateStill } from '../src/stage/lens-scenes.js'

test('each fare prompt and answer come from its own offline pack and preserve both clauses', () => {
  assert.equal(POCKET_CITIES.length, 10)
  for (const city of POCKET_CITIES) {
    const pack = getPocketPack(city.id)
    const { lang, downloadClips } = pack
    assert.equal(downloadClips.length, 35)
    const fare = fareLines(lang)
    const row = getLesson(lang, 'auto')[1]
    for (const path of [fare.driver, fare.learner]) assert.ok(downloadClips.includes(path), path)
    assert.equal(fare.driver, './voices/auto-' + lang + '-1-line-street.wav')
    assert.equal(fare.learner, './voices/auto-' + lang + '-1-model-clear.wav')
    assert.equal(fare.opening.text.slice(0, -1) + ', ' + fare.clause.text, row.line)
    assert.equal(fare.opening.roman.slice(0, -1) + ', ' + fare.clause.roman.toLowerCase(), row.latin)
    assert.equal(fare.reply.text, row.model)
    assert.equal(fare.reply.roman, row.phonetic)
    assert.equal(fare.full.text, row.line)
    assert.equal(fare.full.roman, row.latin)
    assert.ok(!fare.opening.text.includes(fare.native), lang)
    assert.ok(fare.clause.text.includes(fare.native), lang)
    for (const word of [fare.twenty, fare.extra]) assert.ok(fare.clause.roman.toLowerCase().includes(word), lang)
  }
  assert.throws(() => fareLines('en'))
  assert.throws(() => fareLines('toString'))
})

test('the spoken number is distinct from the extra charge and absent before the pause', () => {
  const accepted = fareQuestions.map(q => q.choices.filter(c => !c.hint).map(c => c.label))
  assert.deepEqual(accepted, [['No price yet'], ['₹20 above the meter']])
  for (const q of fareQuestions) assert.equal(new Set(q.choices.map(c => c.label)).size, 3)
  for (const [lang, split] of Object.entries(fareBreaks)) {
    const fare = fareLines(lang)
    assert.equal(fare.pauseMs, Math.round((split.end - split.start) * 1000 / 22050))
    assert.equal(fare.reaches350, split.end - split.start >= 7718)
  }
  assert.equal(fareLines('mr').pauseMs, 459)
  assert.equal(fareLines('kn').pauseMs, 175)
})

test('the first image request matches each exercise at the phone and desktop cutoffs', () => {
  const html = readFileSync('index.html', 'utf8')
  const script = html.match(/<script id="stage-preload">([\s\S]*?)<\/script>/)[1]
  const paintings = (search, innerWidth) => {
    const requests = []
    const document = { head: { append: link => requests.push(link.href) }, createElement: () => ({}) }
    runInNewContext(script, { URLSearchParams, innerWidth, document, navigator: { onLine: true }, location: { search } })
    return requests
  }
  for (const [scene, world] of [['turn&speak=mr', 'auto'], ['fare&speak=mr', 'auto'], ['agent&tea=both', 'chai'], ['pause', 'lab'], ['auto', 'auto']]) {
    for (const [width, size] of [[320, 'mobile'], [820, 'mobile'], [821, 'desktop'], [1440, 'desktop']]) {
      assert.deepEqual(paintings('?scene=' + scene, width), [plateStill(world, size)])
      assert.ok(statSync('public/' + plateStill(world, size)).size > 4096)
    }
  }
  assert.deepEqual(paintings('?scene=pocket&practice=reply', 390), [])
})
