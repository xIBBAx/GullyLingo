import { useState } from 'react'
import { Hear } from '../Hear'
import { Pen } from '../Pen'
import { Stop } from './Stop'
import { readRecording, useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { languages } from '../../languages.js'
import study from '../../meera-lines.json'
import type { LangCode } from '../../types/gullylingo'

type Written = readonly [native: string, roman: string]
interface Round {
  id: string
  ask: React.ReactNode
  /** The line with the mistake, one button to a word. */
  words: readonly string[]
  wrong: readonly number[]
  lang: string
  /** The same line in its own script, or what was said before it was translated. */
  under: { text: string; lang: string } | null
  why: React.ReactNode
  right: { line: Written; lang: LangCode; clip: string } | null
  first?: { play: string; clip: string }
}
const tag = (lang: string) => lang === 'od' ? 'or' : lang
const nameOf = (lang: string) => (languages as Record<string, string[]>)[lang][0]

function roundsFor(lang: LangCode): Round[] {
  const son = study.person[lang]
  const other = (lang === 'ta' || lang === 'kn' ? lang : 'te') as 'te'
  const ill = study.opposite[other]
  const { party, counts } = study
  return [{
    id: 'son',
    ask: <>Your son {'home' in son ? 'is at home' : 'has a fever'}. Sarvam puts it into {nameOf(lang)} for Meera. Tap the word that went wrong.</>,
    words: (son.wrong[1] as string).split(' '), wrong: son.wrong[2] as number[], lang: tag(lang) + '-Latn',
    under: { text: son.wrong[0] as string, lang: tag(lang) },
    why: <><em lang={tag(lang) + '-Latn'}>{son.said}</em> is a daughter. <em lang={tag(lang) + '-Latn'}>{son.meant}</em> is a son. Sarvam Translate wants to know who is speaking. If nobody says, it assumes a woman, and makes the people she talks about women too. That happened in {counts.daughters} of our {counts.languages} languages. Say it is a man, and all {counts.fixed} are right.</>,
    right: { line: son.right as unknown as Written, lang, clip: lang + '-son-right' }
  }, {
    id: 'party',
    ask: <>In {nameOf(party.lang)}, a mother tells Meera that her child is vomiting. This is the English you get. Tap what went wrong.</>,
    words: party.answer.split(' '), wrong: party.wrong, lang: 'en',
    under: { text: party.asked[1], lang: party.lang + '-Latn' },
    why: <>Throwing up became throwing a party. This was Mayura, Sarvam’s other translation model. It wrote the same thing in {counts.party} of our {counts.partyTries} tries.</>,
    right: null, first: { play: 'Hear the mother', clip: party.lang + '-party' }
  }, {
    id: 'opposite',
    ask: <>{ill.you.startsWith('My child') ? 'Your child has loose motions.' : 'You have had loose motions since yesterday.'} Mayura puts it into {nameOf(other)}. Tap the word that went wrong.</>,
    words: (ill.wrong[1] as string).split(' '), wrong: ill.wrong[2] as number[], lang: tag(other) + '-Latn',
    under: { text: ill.wrong[0] as string, lang: tag(other) },
    why: <><em lang={tag(other) + '-Latn'}>{ill.said}</em> is constipation, the opposite problem. The same swap happened in {counts.opposite.map(nameOf).join(', ').replace(/, ([^,]*)$/, ' and $1')}. So <strong>Say anything</strong>, just below, looks for the illness and the person before it speaks.</>,
    right: { line: ill.right as unknown as Written, lang: other, clip: other + '-opposite-right' }
  }]
}

/** Three lines from our own test that came back wrong. The visitor finds the word. */
export function Meera({ lang, watch, onSay }: { lang: LangCode; watch: StopWatch; onSay: () => void }) {
  const [at, setAt] = useState(0)
  const [found, setFound] = useState(false)
  const [miss, setMiss] = useState('')
  const [fine, setFine] = useState<readonly number[]>([])
  const audio = useStudyPlayback<string>(watch, 'This recording is unavailable. Reconnect and try again.')
  const rounds = roundsFor(lang)
  const round = rounds[at]
  const play = (clip: string) => void audio.play(clip, 'the line', async signal => ({ bytes: await readRecording(`./practice/meera-${clip}.wav`, signal) }))
  const go = (next: number) => { audio.stop(); setAt(next); setFound(false); setMiss(''); setFine([]) }
  const tap = (i: number) => {
    if (round.wrong.includes(i)) { setFound(true); setMiss(''); if (round.right) play(round.right.clip) }
    else { setMiss(round.words[i].replace(/[.,?]/g, '')); setFine(old => old.includes(i) ? old : [...old, i]) }
  }

  return (
    <Stop id="meera" scene="pharmacy" title="One word went wrong">
      <div className="meera" data-found={found || undefined}>
        <div data-clear="18" className="meera-words">
          <p className="meera-told" key={round.id + found}>{found ? round.why : round.ask}</p>
          <div>
            <p className="meera-line" lang={round.lang} aria-label={round.words.join(' ')}>
              {round.words.map((word, i) => {
                const struck = found && round.wrong.includes(i)
                return found
                  ? <span key={at + '-' + i} data-struck={struck || undefined}>{struck ? <del>{word}</del> : word}{struck && <Pen mark="strike" draw stretch />}</span>
                  : <button key={at + '-' + i} type="button" onClick={() => tap(i)}>{word}{fine.includes(i) && <Pen mark="tick" draw />}</button>
              })}
            </p>
            {/* The right line is written under the wrong one, in the same hand. */}
            {found && round.right ? <>
              <p className="spoken-line meera-right" key={round.id} lang={tag(round.right.lang) + '-Latn'}>{round.right.line[1]}</p>
              <p lang={tag(round.right.lang)}>{round.right.line[0]}</p>
            </> : round.under && <p lang={round.under.lang}>{round.under.text}</p>}
          </div>
          <div className="stop-actions">
            {found
              ? <button type="button" className="btn-primary-arch" onClick={() => at < 2 ? go(at + 1) : onSay()}>{at < 2 ? 'Next line' : 'Say something to Meera'}</button>
              : round.first
                ? <button type="button" className="btn-primary-arch" onClick={() => play(round.first!.clip)}><Hear on={audio.active !== null} play={round.first.play} /></button>
                : <button type="button" className="plain-word" onClick={() => { setFound(true); setMiss('') }}>Show me</button>}
            {found && round.right && <button type="button" className="plain-word" onClick={() => play(round.right!.clip)}><Hear on={audio.active !== null} play="Hear it right" /></button>}
            {found && at === 2 && <button type="button" className="plain-word" onClick={() => go(0)}>Start again</button>}
            {!found && round.first && <button type="button" className="plain-word" onClick={() => { setFound(true); setMiss('') }}>Show me</button>}
            <p role="status">{audio.failed ? audio.message : miss ? <>“{miss}” is fine. Try another word.</> : ''}</p>
          </div>
        </div>
      </div>
    </Stop>
  )
}
