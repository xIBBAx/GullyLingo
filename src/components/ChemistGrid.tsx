import { useState, type ReactNode } from 'react'
import { Choose } from './Choose'
import { Pen } from './Pen'
import { TeaSign } from './Dialogs'
import { languages } from '../languages.js'
import grid from '../chemist-grid.json'
import type { LangCode } from '../types/gullylingo'
import '../styles/chemist.css'

const CODES = Object.keys(languages) as LangCode[]
const nameOf = (code: string) => (languages as Record<string, string[]>)[code][0]
const tag = (code: string) => code === 'od' ? 'or' : code
const PEOPLE = ['son', 'brother', 'father', 'husband', 'daughter', 'sister', 'mother', 'wife']
const OTHER: Record<string, string> = { son: 'daughter', brother: 'sister', father: 'mother', husband: 'wife', daughter: 'son', sister: 'brother', mother: 'father', wife: 'husband' }
const COMPLAINTS = ['cough', 'cold', 'fever', 'headache', 'toothache', 'stomach ache', 'vomiting', 'loose motions', 'constipation', 'sore throat']

interface Change { row: string; lang: string; became: string; lines: ReactNode }

/** Rows by ten languages. A dot kept its meaning. A stroke of the pen did not, and opens. */
function Dots({ caption, rows, changes }: { caption: string; rows: readonly string[]; changes: readonly Change[] }) {
  const [open, setOpen] = useState('')
  const here = changes.filter(change => change.row + change.lang === open)
  return <>
    <table className="dots">
      <caption className="visually-hidden">{caption}</caption>
      <thead><tr><th scope="col"><span className="visually-hidden">Word</span></th>
        {CODES.map(code => <th key={code} scope="col"><TeaSign lang={code} /><span className="visually-hidden">{nameOf(code)}</span></th>)}</tr></thead>
      <tbody>{rows.map(row => (
        <tr key={row}><th scope="row">{row}</th>
          {CODES.map(code => {
            const change = changes.find(c => c.row === row && c.lang === code)
            return <td key={code}>{change
              ? <button type="button" aria-pressed={open === row + code} aria-label={`${nameOf(code)}, ${row} became ${change.became}`} onClick={() => setOpen(open === row + code ? '' : row + code)}><Pen mark="strike" /></button>
              : <span className="dot"><span className="visually-hidden">kept</span></span>}</td>
          })}
        </tr>
      ))}</tbody>
    </table>
    <div className="dots-line" role="status">
      {here.length ? here.map((change, i) => <div key={i}>{change.lines}</div>)
        : changes.length ? <p>Pick a mark to read what came back.</p> : <p>Every sentence kept its word.</p>}
    </div>
  </>
}

type Speaker = 'none' | 'Female' | 'Male' | 'own'
type Row = readonly string[]

/** What two translation models did to a person and an illness, sentence by sentence. */
export function ChemistGrid() {
  const [speaker, setSpeaker] = useState<Speaker>('none')
  const [model, setModel] = useState('mayura')
  const [into, setInto] = useState('in')
  const swapped = (speaker === 'own' ? [] : grid.people[speaker]) as readonly Row[]
  const men = swapped.filter(([who]) => PEOPLE.indexOf(who) < 4).length
  const women = swapped.length - men
  const { people: each, illness: asked } = grid.sentences
  const said = speaker === 'own'
    ? <>With the relative’s own gender in that setting, nothing changed in {each * 2} sentences. This is how <strong>Say anything</strong> asks.</>
    : <>Sarvam Translate asks who is speaking. {men ? <>{men} of {each} men became women. </> : <>No man changed. </>}{women ? <>{women} of {each} women became men.</> : <>No woman changed.</>}</>
  const wrong = (grid.illness as readonly Row[]).filter(row => row[0] === model && row[1] === into)

  return (
    <section className="chemist" aria-labelledby="chemistTitle">
      <h2 id="chemistTitle" className="chart-heading"><em>At the chemist</em></h2>
      <p>I gave both Sarvam translation models short sentences for a chemist, in ten languages. The answers read well. Some of them name the wrong person or the wrong illness. <a href="./?at=meera">Find the wrong word yourself</a>, or see <a href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/CHEMIST_STUDY.md" target="_blank" rel="noopener">every answer and how I asked</a>.</p>
      <div className="chemist-charts">
        <figure aria-labelledby="chemistWho">
          <h3 id="chemistWho">Who is ill?</h3>
          <Choose label="Speaker set to" value={speaker} onChange={next => setSpeaker(next as Speaker)}
            options={[{ value: 'none', text: 'nothing at all' }, { value: 'Female', text: 'a woman' }, { value: 'Male', text: 'a man' }, { value: 'own', text: 'the relative’s own' }]} />
          <p>{said}</p>
          <Dots key={speaker} caption="Relatives that changed, by language" rows={PEOPLE} changes={swapped.map(([who, lang, text, answer, roman]) => ({
            row: who, lang, became: OTHER[who], lines: <><p>“{text}” became</p><p className="dots-roman" lang={tag(lang) + '-Latn'}>{roman}</p><p><span lang={tag(lang)}>{answer}</span> That is a {OTHER[who]}.</p></>
          }))} />
        </figure>
        <figure aria-labelledby="chemistWhat">
          <h3 id="chemistWhat">What is wrong?</h3>
          <div className="chemist-pick">
            <Choose label="Translated by" value={model} onChange={setModel} options={[{ value: 'mayura', text: 'Mayura' }, { value: 'translate', text: 'Sarvam Translate' }]} />
            <Choose label="into" value={into} onChange={setInto} options={[{ value: 'in', text: 'ten languages' }, { value: 'en', text: 'English' }]} />
          </div>
          <p>{wrong.length ? <>{wrong.length} of {asked} sentences came back with something else.{model === 'mayura' && into === 'in' && <> In three languages loose motions became constipation.</>}{model === 'translate' && <> In five languages a child with loose motions got a fever.</>}</>
            : <>None of {asked} sentences named another illness.</>}</p>
          <Dots key={model + into} caption="Complaints that changed, by language" rows={COMPLAINTS} changes={wrong.map(([, , complaint, lang, text, answer, roman, became]) => ({
            row: complaint, lang, became, lines: into === 'en'
              ? <><p>In {nameOf(lang)} I wrote</p><p className="dots-roman" lang={tag(lang) + '-Latn'}>{roman}</p><p><span lang={tag(lang)}>{text}</span> It came back as “{answer}”</p></>
              : <><p>“{text}” became</p><p className="dots-roman" lang={tag(lang) + '-Latn'}>{roman}</p><p><span lang={tag(lang)}>{answer}</span> That says {became}.</p></>
          }))} />
        </figure>
      </div>
      <p className="dots-note">28 December 2026, formal mode, each sentence once. No native speaker has reviewed the sentences.</p>
    </section>
  )
}
