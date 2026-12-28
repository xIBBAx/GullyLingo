// Voice the lines for "One word went wrong". Saaras hears each clip without the
// script, and a clip is only published if it heard the same sentence.
// Publisher task. Uses your own credits. node server/record-meera.mjs --record
// Without --record it publishes what is already saved.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { listen, phrase, ready } from './sarvam.mjs'
import { duration } from './benchmark.mjs'
import { keepsSounds, sameWords } from '../src/say-guard.js'
import { illnessIn, peopleIn, whatChanged } from '../src/careful-words.js'

const record = process.argv.includes('--record')
if (record && !ready) throw Error('Check the publisher environment.')
const { person, party, opposite } = JSON.parse(readFileSync('server/meera-lines.json', 'utf8'))
const study = JSON.parse(readFileSync('docs/chemist-study.json', 'utf8'))
const answers = new Set([...study.illness, ...study.people].map(row => row.answer))
const clips = [
  ...Object.entries(person).flatMap(([lang, line]) => [[`${lang}-son-wrong`, lang, line.wrong], [`${lang}-son-right`, lang, line.right]]),
  [`${party.lang}-party`, party.lang, party.asked],
  ...Object.entries(opposite).flatMap(([lang, line]) => [[`${lang}-opposite-wrong`, lang, line.wrong], [`${lang}-opposite-right`, lang, line.right, line.ours]])
]
const cache = '.private/meera', problems = []
mkdirSync(cache, { recursive: true, mode: 0o700 })
const file = cache + '/report.json'
const report = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
for (const [name, lang, [native, roman], ours] of clips) {
  if (!ours && !answers.has(native) && !study.illness.some(row => row.text === native)) problems.push(name + ' is not in the study: ' + native)
  if (!keepsSounds(native, roman)) problems.push(name + ' is spelled differently: ' + native + ' / ' + roman)
  const body = { ...phrase(0, 'line', 'street', 1, lang, 'chai'), text: native, pace: 1, pitch: 0 }
  const path = `${cache}/${name}-${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16)}.wav`
  if (!existsSync(path)) {
    if (!record) { problems.push(name + ' is not recorded'); continue }
    const response = await fetch('https://api.sarvam.ai/text-to-speech', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!response.ok) throw Error('Speech returned HTTP ' + response.status)
    writeFileSync(path, Buffer.from((await response.json()).audios?.[0] || '', 'base64'), { flag: 'wx', mode: 0o600 })
    await pause(700)
  }
  if (report[name]?.path !== path) report[name] = { path, heard: (await listen(readFileSync(path), 'audio/wav')).text }
  const entry = report[name]
  entry.ms = duration(readFileSync(path)).clipMs
  const same = sameWords(native, entry.heard)
  if (same < .8) problems.push(`${name} heard ${(same * 100).toFixed(0)}%: ${native} / ${entry.heard}`)
  writeFileSync(file, JSON.stringify(report, null, 1), { mode: 0o600 })
  console.log(name, '|', native, '|', entry.heard, '|', same.toFixed(2))
}
// The page may only call a line wrong if our own check would have caught it.
for (const [lang, line] of Object.entries(person)) {
  const you = line.home ? 'My son is at home.' : 'My son has a fever.'
  if (whatChanged(you, 'en', line.wrong[0], lang)?.got !== 'daughter' || whatChanged(you, 'en', line.right[0], lang)) problems.push('The check disagrees about ' + lang)
}
for (const [lang, line] of Object.entries(opposite)) if (whatChanged(line.you, 'en', line.wrong[0], lang)?.got !== 'constipation' || whatChanged(line.you, 'en', line.right[0], lang)) problems.push('The check disagrees about the illness in ' + lang)
if (problems.length) { console.error('\n' + problems.join('\n')); process.exit(1) }

// The numbers on the page are counted here, never typed.
const son = study.people.filter(row => row.text === 'My son has a fever.' && row.model === 'translate')
const isSon = row => peopleIn(row.answer, row.to).includes(0) && !peopleIn(row.answer, row.to).includes(1)
const parties = study.repeats.find(row => row.from === party.lang && row.text === party.asked[0])
const counts = {
  languages: son.filter(row => !row.speaker).length,
  daughters: son.filter(row => !row.speaker && !isSon(row)).length,
  fixed: son.filter(row => row.speaker === 'Male' && isSon(row)).length,
  party: parties.answers.filter(answer => answer === party.answer).length,
  partyTries: parties.answers.length,
  opposite: [...new Set(study.illness.filter(row => row.from === 'en' && row.complaint === 'loose motions' && row.model === 'mayura' && illnessIn(row.answer, row.to).includes(8)).map(row => row.to))]
}
console.log(counts)
for (const name of readdirSync('public/practice')) if (/^meera-.*\.wav$/.test(name)) unlinkSync('public/practice/' + name)
const hashes = {}
for (const [name] of clips) {
  copyFileSync(report[name].path, `public/practice/meera-${name}.wav`)
  hashes[`meera-${name}.wav`] = createHash('sha256').update(readFileSync(report[name].path)).digest('hex')
}
writeFileSync('src/meera-lines.json', JSON.stringify({ counts, person, party, opposite }) + '\n')
writeFileSync('server/meera-hashes.json', JSON.stringify(hashes, null, 1) + '\n')
console.log('Published', clips.length, 'clips.')
