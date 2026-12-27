// Publish the saved "Say anything" lines. A clip ships only if Saaras, which
// never saw the script, heard the same sentence. Makes no requests.
import { copyFileSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { sameWords } from '../src/say-guard.js'

const { english, languages } = JSON.parse(readFileSync('server/say-lines.json', 'utf8'))
const report = JSON.parse(readFileSync('.private/say/report.json', 'utf8'))
const out = {}, hashes = {}, problems = []
for (const [lang, lines] of Object.entries(languages)) out[lang] = lines.map(([native, roman], i) => {
  const entry = report[lang + '-' + i]
  const same = entry?.native === native ? sameWords(native, entry.heard) : 0
  if (same < .82) problems.push(`${lang}-${i} heard ${(same * 100).toFixed(0)}%: ${native} / ${entry?.heard}`)
  hashes[`say-${lang}-${i}.wav`] = entry && createHash('sha256').update(readFileSync(entry.street.path)).digest('hex')
  return [native, roman, entry?.street.ms]
})
if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
for (const name of readdirSync('public/practice')) if (/^say-.*\.wav$/.test(name)) unlinkSync('public/practice/' + name)
for (const [lang, lines] of Object.entries(languages)) lines.forEach((_, i) => copyFileSync(report[lang + '-' + i].street.path, `public/practice/say-${lang}-${i}.wav`))
writeFileSync('src/say-lines.json', JSON.stringify({ english, languages: out }) + '\n')
writeFileSync('server/say-hashes.json', JSON.stringify(hashes, null, 1) + '\n')
console.log('Published', Object.keys(hashes).length, 'lines.')
