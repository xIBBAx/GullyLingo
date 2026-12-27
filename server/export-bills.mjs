// Publish Mohan's bills in the other nine languages. A clip ships only when
// Saaras, which never sees the script, hears the right language, the word that
// changes the order and the right amount. Publisher task. Makes no requests.
import { readFileSync, writeFileSync, copyFileSync, readdirSync, unlinkSync } from 'node:fs'
import { createHash } from 'node:crypto'

const { english, languages } = JSON.parse(readFileSync('server/bill-lines.json', 'utf8'))
const report = JSON.parse(readFileSync('.private/bill-voices/report.json', 'utf8'))
const NAMES = { mr: 'Marathi', ta: 'Tamil', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', bn: 'Bengali', gu: 'Gujarati', pa: 'Punjabi', od: 'Odia' }
// Saaras writes some numbers as digits. Any of these counts as hearing the amount.
const AMOUNTS = {
  mr: [['दहा'], ['वीस']], ta: [['பத்து'], ['இருபது']], te: [['పది'], ['ఇరవై']], kn: [['ಹತ್ತು'], ['ಇಪ್ಪತ್ತು']],
  ml: [['പത്ത്'], ['ഇരുപത്']], bn: [['দশ'], ['কুড়ি', 'কুড়ি', 'বিশ']], gu: [['દસ'], ['વીસ']], pa: [['ਦਸ', 'ਦੱਸ'], ['ਵੀਹ']], od: [['ଦଶ'], ['କୋଡ଼ିଏ', 'କୋଡିଏ']]
}
// The same deciding word as Saaras writes it: a digit for the number, or the
// formal Tamil spelling of a spoken form. Each one was read before it was added.
const ALSO = { 'ta-split': 'ஒன்றுல', 'ta-one': '1மட்டும்', 'gu-one': '1જ', 'pa-one': 'ਬਸ1', 'ml-one': '1മതി', 'od-one': 'ଖାଲି1', 'od-both': '2ଟାଯାକରେ' }
const letters = text => text.normalize('NFC').toLowerCase().replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g, d => String((d.codePointAt(0) - 0x966) % 0x80))
  .replace(/[^\p{L}\p{M}\p{N}]/gu, '')
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
// A long deciding word may be spelled a letter or two differently. A short one
// must match exactly, or "one" would pass for "just one".
function hears(text, word) {
  const slack = word.length > 7 ? 2 : word.length > 4 ? 1 : 0
  for (let size = word.length - slack; size <= word.length + slack; size++)
    for (let at = 0; at + size <= text.length; at++) if (distance(text.slice(at, at + size), word) <= slack) return true
  return false
}

const problems = []
const voices = {}
const hashes = {}
const rows = []
for (const [lang, { cues, lines }] of Object.entries(languages)) {
  voices[lang] = { cues, lines: {} }
  for (const [key, [text, roman]] of Object.entries(lines)) {
    const entry = report[lang + '-' + key]
    const fail = why => problems.push(`${lang} ${key}: ${why}\n    wrote ${text}\n    heard ${entry?.saaras}`)
    if (!entry?.saaras || entry.text !== text) { fail('no check for this wording'); continue }
    const heard = letters(entry.saaras)
    if (!new RegExp('^' + (lang === 'od' ? '(od|or)' : lang) + '-').test(entry.heardAs || '')) fail('heard as ' + entry.heardAs)
    if (key.endsWith('-change')) {
      const order = key.split('-')[0]
      if (!hears(heard, letters(cues[order][1])) && !(ALSO[lang + '-' + order] && heard.includes(letters(ALSO[lang + '-' + order])))) fail('deciding word missing')
    }
    const due = key === 'both-confirm' || key === 'one-total' ? 0 : key === 'split-confirm' || key === 'check-bill' ? 1 : -1
    if (due >= 0 && !heard.includes(due ? '20' : '10') && !AMOUNTS[lang][due].some(word => heard.includes(letters(word)))) fail('amount missing')
    if (due === 0 && (heard.includes('20') || AMOUNTS[lang][1].some(word => heard.includes(letters(word))))) fail('wrong amount')
    const bytes = readFileSync(entry.file)
    voices[lang].lines[key] = [text, roman, entry.ms]
    hashes[`bill-${lang}-${key}.wav`] = createHash('sha256').update(bytes).digest('hex')
    rows.push(`| ${NAMES[lang]} | ${key} | ${text} | ${entry.saaras.replaceAll('|', '/')} |`)
  }
}
if (problems.length) { console.error(problems.join('\n')); console.error(problems.length + ' clips need another look. Nothing was published.'); process.exit(1) }
for (const name of readdirSync('public/practice')) if (/^bill-.*\.wav$/.test(name)) unlinkSync('public/practice/' + name)
for (const [lang, { lines }] of Object.entries(voices)) for (const key of Object.keys(lines)) copyFileSync(report[lang + '-' + key].file, `public/practice/bill-${lang}-${key}.wav`)
writeFileSync('src/bill-voices.json', JSON.stringify({ english, languages: voices }) + '\n')
writeFileSync('server/bill-hashes.json', JSON.stringify(hashes, null, 1) + '\n')
writeFileSync('docs/BILL_VOICES.md', `# Mohan's bill in nine more languages

The Hindi words come from a saved Sarvam Voice Agents conversation. We wrote these nine versions from it and voiced them with Sarvam's latest TTS model. No native speaker has checked them yet.

Saaras heard each recording without seeing the script. A clip was published only if Saaras named the right language, heard the word that changed the order and heard the right amount. That shows the words are clear. It does not show that a local would say them this way.

| Language | Line | Written | Heard by Saaras |
| --- | --- | --- | --- |
${rows.join('\n')}
`)
console.log('Published', rows.length, 'recordings in', Object.keys(voices).length, 'languages.')
