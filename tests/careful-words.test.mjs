import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COMPLAINTS, PEOPLE, illnessIn, peopleIn, speakerFor, whatChanged } from '../src/careful-words.js'
import { spellOut } from '../src/spell-out.js'
import { keepsSounds, sameWords } from '../src/say-guard.js'
import { languages } from '../src/languages.js'
import { getLesson } from '../src/lesson.js'

const json = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'))
const study = json('docs/chemist-study.json')
const codes = Object.keys(languages)

test('the check knows every sentence we wrote for the chemist', () => {
  const asked = study.illness.filter(row => row.model === 'mayura' && !row.speaker)
  assert.equal(asked.length, 700)
  for (const row of asked) assert.ok(illnessIn(row.text, row.from).includes(COMPLAINTS.indexOf(row.complaint)), row.text)
  for (const row of study.people) assert.ok(peopleIn(row.text, 'en').includes(PEOPLE.indexOf(row.who)), row.text)
})

test('it catches the swaps the report is about', () => {
  for (const [text, to, answer, expected] of [
    ['My child has loose motions.', 'te', 'మా బిడ్డకు మలబద్ధకం ఉంది.', ['illness', 'loose motions', 'constipation']],
    ['I have had loose motions since yesterday.', 'ta', 'நேற்று முதல் எனக்கு மலச்சிக்கல் ஏற்படுகிறது.', ['illness', 'loose motions', 'constipation']],
    ['Do you have any medicine for vomiting?', 'te', 'విరోచనాలకు ఏదైనా మందు ఉందా?', ['illness', 'vomiting', 'loose motions']],
    ['Do you have any medicine for loose motions?', 'od', 'ଝାଳ ବୋହିବା ପାଇଁ ଆପଣଙ୍କ ପାଖରେ କିଛି ଔଷଧ ଅଛି କି?', ['illness', 'loose motions', '']],
    ['My son has a fever.', 'hi', 'मेरी बेटी को बुखार है।', ['person', 'son', 'daughter']],
    ['My father is at home.', 'mr', 'माझी आई घरी आहे.', ['person', 'father', 'mother']],
    ['My child is vomiting.', 'gu', 'મારી દીકરીને ઊલટી થઈ રહી છે.', ['child', 'child', 'daughter']]
  ]) {
    const changed = whatChanged(text, 'en', answer, to)
    assert.deepEqual([changed?.kind, changed?.asked, changed?.got], expected, answer)
  }
  // It works from the learner's own language as well, and leaves other sentences alone.
  assert.equal(whatChanged('मेरे बेटे को दस्त हैं।', 'hi', 'నా కొడుకుకి విరేచనాలు.', 'te'), null)
  assert.equal(whatChanged('मेरे बेटे को दस्त हैं।', 'hi', 'నా కూతురికి విరేచనాలు.', 'te').got, 'daughter')
  assert.equal(whatChanged('Where does this bus go?', 'en', 'यह बस कहाँ जाती है?', 'hi'), null)
})

test('the right answers in the study pass, so a good line is not sent back', () => {
  // With a relative's own gender, Sarvam Translate kept every man a man.
  for (const row of study.people) {
    if (row.model !== 'translate' || row.who === 'child' || row.speaker !== speakerFor(row.text, 'en')) continue
    if (['son', 'brother', 'father', 'husband'].includes(row.who)) assert.equal(whatChanged(row.text, 'en', row.answer, row.to), null, row.to + ' ' + row.answer)
  }
  const kept = study.illness.filter(row => row.from === 'en' && row.model === 'translate' && row.speaker === 'Male')
  assert.equal(kept.length, 300)
  assert.ok(kept.filter(row => whatChanged(row.text, 'en', row.answer, row.to)?.kind === 'illness').length <= 3)
})

test('the speaker setting follows the relative, then the learner', () => {
  assert.equal(speakerFor('My son is ill', 'en', 'Female'), 'Male')
  assert.equal(speakerFor('My wife is ill', 'en', 'Male'), 'Female')
  assert.equal(speakerFor('My son and my daughter are ill', 'en', 'Female'), 'Female')
  assert.equal(speakerFor('I am going home', 'en', 'Male'), 'Male')
  assert.equal(speakerFor('I am going home', 'en'), undefined)
  assert.equal(speakerFor('मेरे भाई को बुखार है', 'hi'), 'Male')
})

test('our own spelling says the word, and reads like the lessons', () => {
  const pairs = codes.flatMap(lang => [...json('server/say-lines.json').languages[lang],
    ...['chai', 'auto', 'pharmacy'].flatMap(scene => getLesson(lang, scene).flatMap(row => [[row.model, row.phonetic], [row.line, row.latin]]))].map(pair => [lang, ...pair]))
  assert.equal(pairs.length, 220)
  let close = 0
  for (const [lang, native, reviewed] of pairs) {
    const ours = spellOut(native, lang)
    assert.ok(keepsSounds(native, ours), native + ' / ' + ours)
    assert.match(ours, /^[A-Za-z0-9 ,.?!₹'’“”:;()-]+$/)
    close += sameWords(reviewed, ours)
  }
  assert.ok(close / pairs.length > .92, String(close / pairs.length))
  assert.equal(spellOut('मेरे बेटे को बुखार है।', 'hi'), 'Mere bete ko bukhaar hai.')
  assert.equal(spellOut('என் மகனுக்கு காய்ச்சல்.', 'ta'), 'En maganukku kaaicchal.')
  assert.equal(spellOut('ଏହା କେତେ |', 'od'), 'Eha kete.')
  for (const [lang, line] of [['bn', '২০ টাকা হলো।'], ['hi', '२० रुपये।'], ['ta', '௨௦ ரூபாய்.'], ['ml', '൨൦ രൂപ.'], ['pa', '੨੦ ਰੁਪਏ।']]) assert.match(spellOut(line, lang), /^20 /, line)
})

test('a line of our own exists for every illness in every language', () => {
  const lines = json('src/chemist-lines.json')
  for (const lang of codes) COMPLAINTS.forEach((_, i) => {
    assert.ok(illnessIn(lines[lang][i], lang).includes(i), lines[lang][i])
    assert.ok(keepsSounds(lines[lang][i], spellOut(lines[lang][i], lang)))
  })
})

test('the stop on the street shows real answers and counts them from the study', () => {
  const { counts, person, party, opposite } = json('src/meera-lines.json')
  const answers = new Set([...study.illness, ...study.people].map(row => row.answer))
  assert.deepEqual([counts.languages, counts.daughters, counts.fixed], [10, 9, 10])
  assert.deepEqual(counts.opposite, ['ta', 'te', 'kn'])
  assert.deepEqual(Object.keys(person).sort(), [...codes].sort())
  for (const line of [...Object.values(person), ...Object.values(opposite)]) {
    assert.ok(answers.has(line.wrong[0]), line.wrong[0])
    assert.ok(line.ours || answers.has(line.right[0]), line.right[0])
    const words = line.wrong[1].split(' ')
    assert.equal(words.length, line.wrong[0].split(' ').length)
    for (const i of line.wrong[2]) assert.ok(words[i])
  }
  assert.ok(answers.has(party.answer))
  assert.equal(party.wrong.map(i => party.answer.split(' ')[i]).join(' '), 'throwing a party.')
  const hashes = json('server/meera-hashes.json')
  assert.equal(Object.keys(hashes).length, 27)
})

test('the charts and the written study say the same numbers', () => {
  const { sentences, people, illness } = json('src/chemist-grid.json')
  const men = rows => rows.filter(([who]) => ['son', 'brother', 'father', 'husband'].includes(who)).length
  assert.deepEqual(sentences, { people: 80, illness: 300 })
  assert.deepEqual([men(people.none), people.none.length - men(people.none)], [44, 0])
  assert.deepEqual([men(people.Male), people.Male.length], [0, 13])
  // Given the relative's own gender, all 160 sentences keep the person.
  const own = study.people.filter(row => row.model === 'translate' && row.who !== 'child' && row.speaker === speakerFor(row.text, 'en'))
  assert.equal(own.length, 160)
  assert.equal(own.filter(row => whatChanged(row.text, 'en', row.answer, row.to)).length, 0)
  const count = (model, into) => illness.filter(row => row[0] === model && row[1] === into).length
  assert.deepEqual([count('mayura', 'in'), count('translate', 'in'), count('mayura', 'en'), count('translate', 'en')], [11, 0, 11, 6])
  assert.equal(illness.filter(row => row[0] === 'translate' && row[7] === 'fever').length, 5)
  const written = readFileSync(new URL('../docs/CHEMIST_STUDY.md', import.meta.url), 'utf8')
  for (const line of ['| Left out | 44 of 80 | 0 of 80 |', '| Male | 0 of 80 | 13 of 80 |', '| The relative’s own | 0 of 80 | 0 of 80 |',
    '| Mayura | 11 of 300 | 11 of 300 |', '| Sarvam Translate | 0 of 300 | 6 of 300 |']) assert.ok(written.includes(line), line)
})
