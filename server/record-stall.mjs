// Voice the lines for "Now order for yourself". The learner's six lines are ours.
// Mohan's three saved answers are what Sarvam 105B really said, right or wrong,
// for the days when the live service is resting. Saaras hears every clip without
// the script, and a clip is only published if it heard the same sentence.
// Publisher task. Uses your own credits. node server/record-stall.mjs --record
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { listen, orderTurn, phrase, ready } from './sarvam.mjs'
import { duration } from './benchmark.mjs'
import { keepsSounds, sameWords } from '../src/say-guard.js'
import { spellOut } from '../src/spell-out.js'
import { addUp, askedFor } from '../src/stall-order.js'

const record = process.argv.includes('--record')
if (record && !ready) throw Error('Check the publisher environment.')
const { english, languages } = JSON.parse(readFileSync('server/stall-lines.json', 'utf8'))
const PATH = ['two', 'dry', 'bill'], WANT = ['cutting usual,cutting usual', 'cutting none,cutting usual', 'cutting none,cutting usual']

// Saaras may write 2 for a word, ₹30 for thirty rupees, or Punjabi in Hindi
// letters. None of that is a different sentence.
const NUMBERS = {
  hi: { एक: 1, दो: 2, दस: 10, पंद्रह: 15, बीस: 20, तीस: 30 }, mr: { एक: 1, दोन: 2, दहा: 10, पंधरा: 15, वीस: 20, तीस: 30 },
  ta: { ஒண்ணு: 1, ஒன்னு: 1, ஒரு: 1, ரெண்டு: 2, இரண்டு: 2, பத்து: 10, பதினைந்து: 15, இருபது: 20, முப்பது: 30 }, kn: { ಒಂದು: 1, ಎರಡು: 2, ಹತ್ತು: 10, ಹದಿನೈದು: 15, ಇಪ್ಪತ್ತು: 20, ಮೂವತ್ತು: 30 },
  te: { ఒకటి: 1, ఒక: 1, రెండు: 2, పది: 10, పదిహేను: 15, ఇరవై: 20, ముప్పై: 30 }, ml: { ഒരു: 1, രണ്ട്: 2, പത്ത്: 10, പതിനഞ്ച്: 15, ഇരുപത്: 20, മുപ്പത്: 30 },
  bn: { এক: 1, দুই: 2, দুটো: '2টো', দুটি: '2টি', দশ: 10, পনেরো: 15, বিশ: 20, কুড়ি: 20, ত্রিশ: 30, তিরিশ: 30 }, gu: { એક: 1, બે: 2, દસ: 10, પંદર: 15, વીસ: 20, ત્રીસ: 30 },
  pa: { ਇੱਕ: 1, ਦੋ: 2, ਦਸ: 10, ਪੰਦਰਾਂ: 15, ਵੀਹ: 20, ਤੀਹ: 30 }, od: { ଏକ: 1, ଗୋଟିଏ: 1, ଦୁଇଟି: '2ଟି', ଦୁଇ: 2, ଦଶ: 10, ପନ୍ଦର: 15, କୋଡ଼ିଏ: 20, ତିରିଶ: 30 }
}
const RUPEES = /₹\s*(\d+)/g, WORD = /[\p{L}\p{M}\p{N}]+/gu
const DIGITS = { hi: 0x966, mr: 0x966, bn: 0x9e6, pa: 0xa66, gu: 0xae6, od: 0xb66, ta: 0xbe6, te: 0xc66, kn: 0xce6, ml: 0xd66 }
// A danda belongs to no language, though Unicode keeps it with Hindi.
const scriptOf = text => /[ऄ-ह]/.test(text) ? 'hi' : /[ਁ-ੴ]/.test(text) ? 'pa' : /[a-z]/i.test(text) ? 'en' : ''
function plain(text, lang) {
  const words = NUMBERS[lang] ?? {}
  return text.normalize('NFC').replace(/\p{Nd}/gu, d => { const at = d.codePointAt(0) - DIGITS[lang]; return at >= 0 && at < 10 ? String(at) : d })
    .replace(RUPEES, '$1').replace(WORD, word => words[word] ?? word)
    .replace(/(\d+) (?:रुपये|रुपए|ரூபாய்|ರೂಪಾಯಿ|రూపాయలు|രൂപ|টাকা|રૂપિયા|ਰੁਪਏ|ଟଙ୍କା)/gu, '$1')
}
function same(native, roman, heard, lang) {
  const best = [sameWords(native, heard), sameWords(plain(native, lang), plain(heard, lang))]
  const written = scriptOf(heard)
  if (written === 'en') best.push(sameWords(roman.toLowerCase(), heard.toLowerCase()))
  else if (written && written !== scriptOf(native)) best.push(sameWords(spellOut(plain(native, lang), lang), spellOut(plain(heard, written), written)))
  return Math.max(...best)
}
const cache = '.private/stall', problems = []
mkdirSync(cache, { recursive: true, mode: 0o700 })
const read = file => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const answers = read(cache + '/answers.json'), report = read(cache + '/report.json')
const save = () => { writeFileSync(cache + '/answers.json', JSON.stringify(answers, null, 1), { mode: 0o600 }); writeFileSync(cache + '/report.json', JSON.stringify(report, null, 1), { mode: 0o600 }) }

for (const [lang, lines] of Object.entries(languages)) {
  if (answers[lang]?.length === PATH.length) continue
  if (!record) { problems.push(lang + ' has no saved answers'); continue }
  // An order that is not on the counter would teach the wrong thing. Ask again, but never for a better sum.
  let spare = null
  for (let attempt = 0; attempt < 8; attempt++) {
    const turns = []
    for (const key of PATH) {
      const { cups, bill, say, english: meaning } = await orderTurn({ lang, text: lines[key][0], turns, ready: true })
      turns.push({ you: lines[key][0], cups, bill, say, english: meaning })
      await pause(650)
    }
    const right = turns.every((turn, i) => turn.cups.map(cup => cup.size + ' ' + cup.sugar).sort().join() === WANT[i])
    const amounts = turns.map(turn => askedFor(turn, lang))
    if (right && amounts[0] === null && amounts[1] === null && amounts[2] !== null) { answers[lang] = turns; save(); break }
    // In one language he always names a sum before anyone asks. Then that is what he does.
    if (right && amounts[2] !== null) spare ??= turns
    console.log(lang, 'again:', turns.map(turn => turn.english).join(' / '))
  }
  if (!answers[lang] && spare) { answers[lang] = spare; save() }
  if (!answers[lang]) problems.push(lang + ' never put the order on the counter')
}

const clips = Object.entries(languages).flatMap(([lang, lines]) => [
  ...Object.entries(lines).map(([key, [native, roman]]) => [`${lang}-${key}`, lang, 'model', 'clear', native, roman]),
  ...(answers[lang] ?? []).map((turn, i) => [`${lang}-mohan-${i}`, lang, 'line', 'street', turn.say, spellOut(turn.say, lang)])
])
for (const [name, lang, part, style, native, roman] of clips) {
  if (part === 'model' && !keepsSounds(native, roman) && !/\bcha\b|tharoo|kudunga|full tea/i.test(roman)) problems.push(name + ' is spelled differently: ' + native + ' / ' + roman)
  const body = { ...phrase(0, part, style, 1, lang, 'chai'), text: native }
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
  const close = same(native, roman, entry.heard, lang)
  if (close < .74) problems.push(`${name} heard ${(close * 100).toFixed(0)}%: ${native} / ${entry.heard}`)
  save()
  console.log(name, '|', native, '|', entry.heard, '|', close.toFixed(2))
}
if (problems.length) { console.error('\n' + problems.join('\n')); process.exit(1) }

for (const name of readdirSync('public/practice')) if (/^stall-.*\.wav$/.test(name)) unlinkSync('public/practice/' + name)
const hashes = {}
for (const [name] of clips) {
  copyFileSync(report[name].path, `public/practice/stall-${name}.wav`)
  hashes[`stall-${name}.wav`] = createHash('sha256').update(readFileSync(report[name].path)).digest('hex')
}
const saved = Object.fromEntries(Object.entries(answers).map(([lang, turns]) => [lang, turns.map(({ cups, bill, say, english: meaning }) => ({ cups, bill, say, roman: spellOut(say, lang), english: meaning, asked: askedFor({ cups, bill, say, english: meaning }, lang) }))]))
writeFileSync('src/stall-lines.json', JSON.stringify({ english, path: PATH, lines: languages, mohan: saved }) + '\n')
writeFileSync('server/stall-hashes.json', JSON.stringify(hashes, null, 1) + '\n')
console.log('Published', clips.length, 'clips. His last sum was right in', Object.entries(answers).filter(([lang, turns]) => askedFor(turns[2], lang) === addUp(turns[2].cups)).length, 'of', Object.keys(answers).length, 'languages.')
