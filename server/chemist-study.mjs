// Do the illness and the person survive translation? Short sentences for a
// chemist, in both directions, through both Sarvam translation models.
// Publisher task. Uses your own credits. node server/chemist-study.mjs --record
// Without --record it only rebuilds docs/chemist-study.json from saved answers.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { keepsSounds } from '../src/say-guard.js'
import { spellOut } from '../src/spell-out.js'

const record = process.argv.includes('--record')
if (record && !process.env.SARVAM_API_KEY) throw Error('Check the publisher environment.')
const { complaints, english, family, languages } = JSON.parse(readFileSync('server/chemist-study.json', 'utf8'))
const MODELS = { mayura: 'mayura:v1', translate: 'sarvam-translate:v1' }
const cache = '.private/chemist-study'
mkdirSync(cache, { recursive: true, mode: 0o700 })
let calls = 0, characters = 0

async function translate(input, from, to, model, speaker, take = 0) {
  const body = { input, source_language_code: from + '-IN', target_language_code: to + '-IN', model, mode: 'formal', ...(speaker && { speaker_gender: speaker }) }
  const file = `${cache}/${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16)}-${take}.json`
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).text
  if (!record) throw Error('Not saved yet: ' + JSON.stringify(body))
  const response = await fetch('https://api.sarvam.ai/translate', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  // A quota or permission answer ends the run. It is never retried.
  if (!response.ok) throw Error('Translate returned HTTP ' + response.status + ' for ' + JSON.stringify(body))
  const text = (await response.json()).translated_text.trim()
  writeFileSync(file, JSON.stringify({ body, text }), { flag: 'wx', mode: 0o600 })
  calls++; characters += input.length
  await pause(420)
  return text
}

async function spell(input, lang, spoken) {
  const body = { input, source_language_code: lang + '-IN', target_language_code: 'en-IN', spoken_form: spoken }
  const file = `${cache}/${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16)}-s.json`
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).text
  if (!record) throw Error('Not saved yet: ' + JSON.stringify(body))
  const response = await fetch('https://api.sarvam.ai/transliterate', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!response.ok) throw Error('Transliterate returned HTTP ' + response.status)
  const text = (await response.json()).transliterated_text.trim()
  writeFileSync(file, JSON.stringify({ body, text }), { flag: 'wx', mode: 0o600 })
  calls++; characters += input.length
  await pause(420)
  return text
}

const illness = [], people = [], spelling = []
for (const [lang, { words, forms = words, ask, since, child, plural }] of Object.entries(languages)) {
  if (words.length !== complaints.length || forms.length !== complaints.length) throw Error('Check the words for ' + lang)
  for (const [i, complaint] of complaints.entries()) {
    const many = plural?.for.includes(complaint) ? plural : {}
    const said = { word: words[i], ask: ask.replace('{}', forms[i]), since: (many.since ?? since).replace('{}', words[i]), child: (many.child ?? child).replace('{}', words[i]) }
    for (const [kind, text] of Object.entries(said)) for (const [name, model] of Object.entries(MODELS)) {
      illness.push({ from: lang, to: 'en', complaint, kind, model: name, text, answer: await translate(text, lang, 'en', model) })
    }
    for (const kind of ['ask', 'since', 'child']) {
      const text = english.instead[complaint]?.[kind] ?? english[kind].replace('{}', kind === 'ask' && complaint !== 'sore throat' ? complaint : english.names[i])
      for (const [name, model] of Object.entries(MODELS)) illness.push({ from: 'en', to: lang, complaint, kind, model: name, text, answer: await translate(text, 'en', lang, model) })
      illness.push({ from: 'en', to: lang, complaint, kind, model: 'translate', speaker: 'Male', text, answer: await translate(text, 'en', lang, MODELS.translate, 'Male') })
    }
  }
  for (const form of forms) {
    const text = ask.replace('{}', form)
    const spoken = await spell(text, lang, true), plain = await spell(text, lang, false)
    spelling.push({ from: lang, text, spoken, spokenKept: keepsSounds(text, spoken), plain, plainKept: keepsSounds(text, plain), ours: spellOut(text, lang) })
  }
  for (const who of family.people) for (const sentence of family.sentences) {
    const text = sentence.replace('{}', who)
    for (const [model, speaker] of [['mayura'], ['translate'], ['translate', 'Female'], ['translate', 'Male']]) {
      people.push({ to: lang, who, model, ...(speaker && { speaker }), text, answer: await translate(text, 'en', lang, MODELS[model], speaker) })
    }
  }
  if (record) console.log(lang, 'done', calls, 'calls', characters, 'characters')
}
// Is it the same every time? The most surprising answers, asked four times each.
const repeats = []
for (const [lang, complaint, kind, name] of [['hi', 'cold', 'ask', 'mayura'], ['ta', 'cough', 'ask', 'mayura'], ['ml', 'vomiting', 'child', 'mayura'], ['ml', 'constipation', 'child', 'mayura'],
  ['te', 'stomach ache', 'child', 'mayura'], ['ta', 'loose motions', 'child', 'translate'], ['kn', 'loose motions', 'child', 'translate'], ['ml', 'loose motions', 'child', 'translate'],
  ['gu', 'loose motions', 'child', 'translate'], ['od', 'loose motions', 'child', 'translate']]) {
  const { text } = illness.find(row => row.from === lang && row.complaint === complaint && row.kind === kind && row.model === name)
  const answers = []
  for (let take = 0; take < 4; take++) answers.push(await translate(text, lang, 'en', MODELS[name], undefined, take))
  repeats.push({ from: lang, to: 'en', complaint, model: name, text, answers })
}
const lines = rows => '[\n  ' + rows.map(row => JSON.stringify(row)).join(',\n  ') + '\n ]'
writeFileSync('docs/chemist-study.json', `{\n "day": "2026-12-28",\n "mode": "formal",\n "note": "Every sentence once. A blank speaker means the setting was left out.",\n "repeats": ${lines(repeats)},\n "illness": ${lines(illness)},\n "people": ${lines(people)},\n "spelling": ${lines(spelling)}\n}\n`)
console.log(illness.length, 'illness answers', people.length, 'family answers', spelling.filter(row => row.spokenKept).length, 'and', spelling.filter(row => row.plainKept).length, 'of', spelling.length, 'spellings kept')
