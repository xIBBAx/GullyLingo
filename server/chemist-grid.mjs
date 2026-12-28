// The two charts in the field report, drawn from docs/chemist-study.json and the
// hand review beside it. Makes no requests. node server/chemist-grid.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { PEOPLE, peopleIn } from '../src/careful-words.js'
import { spellOut } from '../src/spell-out.js'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const study = read('docs/chemist-study.json'), review = read('server/chemist-review.json')
const people = {}
for (const [name, speaker] of [['none', undefined], ['Female', 'Female'], ['Male', 'Male']]) {
  const rows = study.people.filter(row => row.model === 'translate' && row.speaker === speaker && row.who !== 'child')
  people[name] = rows.flatMap(row => {
    const i = PEOPLE.indexOf(row.who), there = peopleIn(row.answer, row.to)
    return there.includes(i ^ 1) && !there.includes(i) ? [[row.who, row.to, row.text, row.answer, spellOut(row.answer, row.to)]] : []
  })
}
const illness = review.changed.map(([model, into, lang, complaint, kind, became]) => {
  const row = study.illness.find(r => r.model === model && !r.speaker && r.complaint === complaint && r.kind === kind && (into === 'en' ? r.from === lang && r.to === 'en' : r.from === 'en' && r.to === lang))
  if (!row) throw Error('Not in the study: ' + [model, into, lang, complaint, kind])
  return [model, into, complaint, lang, row.text, row.answer, spellOut(into === 'en' ? row.text : row.answer, lang), became]
})
const sentences = { people: 80, illness: 300 }
writeFileSync('src/chemist-grid.json', JSON.stringify({ sentences, people, illness }) + '\n')
const men = rows => rows.filter(([who]) => PEOPLE.indexOf(who) % 2 === 0).length
console.log(Object.fromEntries(Object.entries(people).map(([name, rows]) => [name, { menToWomen: men(rows), womenToMen: rows.length - men(rows) }])))
console.log(Object.fromEntries(['mayura', 'translate'].flatMap(model => ['en', 'in'].map(into => [model + ' ' + into, illness.filter(row => row[0] === model && row[1] === into).length]))))
