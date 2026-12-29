import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from '../stage/CinematicStage'
import { Hear, Spoken } from './Hear'
import { Steady } from './Steady'
import { TeaPair } from './TeaPair'
import { revealDetails } from './revealDetails'
import { requestPracticeAudio } from './pocketOffline'
import { billClip, billLine, billRoundsIn, billStart, isCorrect, splitCue } from '../bill-round.js'
import { CHAI_PRICE } from '../vendor-dialogue.js'
import diagnostics from '../diagnostics.json'
import orders from '../mohan-orders.json'
import voices from '../bill-voices.json'
import { languages } from '../languages.js'
import type { LangCode } from '../types/gullylingo'
import type { ExchangeLine, RehearsalAudio } from './MohanReplay'
import '../styles/desk.css'

type Order = 'both' | 'one' | 'split'
type Phase = 'listen' | 'decide' | 'reveal' | 'done'
type Playing = { kind: 'order' | 'cue' | 'ask'; line: number }

const rupees = (amount: number) => '₹' + amount

const copy: Record<Order, { title: string; caught: string; missed: string; lesson: string; tally: string }> = {
  both: {
    title: 'Did Mohan get the bill right?',
    caught: 'You caught it. Two teas are ₹20.',
    missed: 'He left out a cup. Two teas are ₹20.',
    lesson: 'means both. Only the sugar changed, so there were still two cups to pay for.',
    tally: '2 cups, less sugar in both'
  },
  one: {
    title: 'New order. Is this bill right?',
    caught: 'You’re right. One tea is ₹10.',
    missed: 'He had it right. One tea is ₹10.',
    lesson: 'means just one. The second cup came off the order, so ₹10 was fair.',
    tally: '1 cup, less sugar'
  },
  split: {
    title: 'Last order. Is this bill right?',
    caught: 'You’re right. Two teas are ₹20.',
    missed: 'He had it right. Two teas are ₹20.',
    lesson: 'means in one of them. The other cup stayed the same, and so did the price.',
    tally: '2 cups, less sugar in one'
  }
}
const meanings: Record<Order, string> = { both: 'both', one: 'just one', split: 'in one of them' }

function Cue({ text, cue, on }: { text: string; cue: string; on: boolean }) {
  const [before, word, after] = splitCue(text, cue)
  return <>{before}{word && (on ? <mark>{word}</mark> : word)}{after}</>
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1)

export function BillCheck({ lang, play, stop, watch }: RehearsalAudio & { lang: LangCode }) {
  const hindi = lang === 'hi'
  const name = (languages as Record<string, string[]>)[lang][0]
  const native = lang === 'od' ? 'or' : lang
  const latin = native + '-Latn'
  const clip = (key: string) => billClip(lang, key)
  const { rounds, ask } = useMemo(() => ({
    rounds: billRoundsIn(lang, voices, orders, diagnostics.samvaadVoiceAgent),
    ask: hindi ? orders.suggestedReply : billLine(lang, voices, orders.suggestedReply.key, 'user')
  }), [lang, hindi])
  const [index, setIndex] = useState(() => billStart(location.search))
  const [phase, setPhase] = useState<Phase>('listen')
  const [playing, setPlaying] = useState<Playing | null>(null)
  const [shown, setShown] = useState<{ line: number; ask: boolean }>({ line: 0, ask: false })
  const [reading, setReading] = useState(false)
  const [choice, setChoice] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const detach = useRef<(() => void) | null>(null)
  const moved = useRef(false)

  const round = rounds[index]
  const text = copy[round.id as Order]
  const lines = useMemo(() => [...round.lines, ...(round.right ? [] : [ask])], [round, ask])
  const quote = round.lines.length - 1
  const answered = phase === 'reveal' || phase === 'done'
  const visible = shown.ask ? lines.length - 1 : shown.line
  const mohanSpeaks = Boolean(playing) && lines[visible].role !== 'user'

  useEffect(() => requestPracticeAudio(lang), [lang])
  useLayoutEffect(() => () => { detach.current?.() }, [])

  // Moving on should never scroll someone who can already see the question.
  useLayoutEffect(() => {
    if (!moved.current) return
    moved.current = false
    const title = heading.current
    title?.focus({ preventScroll: true })
    const box = title?.getBoundingClientRect()
    if (box && (box.top < 0 || box.bottom > window.innerHeight)) title?.scrollIntoView({ block: 'nearest' })
  }, [phase, index])

  function go(next: Phase) {
    moved.current = true
    setPhase(next)
  }

  function start(kind: Playing['kind'], line: number, after?: () => void) {
    setError('')
    const key = kind === 'ask' ? ask.key : round.lines[line].key
    play(clip(key), true, reason => {
      setPlaying(null)
      setError(reason)
      // Without sound the written order still gives everything needed to decide.
      if (phase === 'listen') {
        setReading(true)
        setShown({ line: quote, ask: false })
        go('decide')
      }
    }, after)
    setPlaying({ kind, line })
    setShown({ line, ask: kind === 'ask' })
    detach.current = watch(() => setPlaying(null))
  }

  function playOrder(line = 0) {
    // Fetch the next voice while this one speaks, so the exchange has no gaps.
    const next = round.lines[line + 1]
    if (next) void fetch(clip(next.key), { priority: 'low' }).catch(() => {})
    start('order', line, () => {
      if (line < quote) playOrder(line + 1)
      else if (phase === 'listen') go('decide')
    })
  }

  function toggle(kind: Playing['kind']) {
    if (playing?.kind === kind) stop()
    else if (kind === 'order') playOrder()
    else if (kind === 'cue') start('cue', round.change)
    else start('ask', 0)
  }

  function read() {
    stop()
    setReading(true)
    setShown({ line: quote, ask: false })
    go('decide')
  }

  function decide(saysRight: boolean) {
    stop()
    setError('')
    setReading(false)
    setChoice(saysRight)
    setShown({ line: quote, ask: false })
    go('reveal')
  }

  function open(next: number) {
    stop()
    setError('')
    setReading(false)
    setChoice(null)
    setIndex(next)
    setShown({ line: 0, ask: false })
    const url = new URL(location.href)
    url.searchParams.set('tea', rounds[next].id)
    history.replaceState(history.state, '', url)
    go('listen')
  }

  // Every title this round can show, so an answer never changes the height of the page.
  const titles = [text.title, text.caught, text.missed, 'Three small words changed three bills.']
  const title = phase === 'done' ? 3 : phase === 'reveal' ? (isCorrect(round, Boolean(choice)) ? 1 : 2) : 0
  const sugar = answered ? round.sugar : [2, 2]
  const tally = answered ? text.tally : '2 cups to start'
  const pending = phase === 'listen'

  return (
    <section className="street-round bill-check" id="billCheck" aria-labelledby="billTitle" data-step={phase} data-tea={round.id}>
      <CinematicStage sceneId="chai" view="bill" word={phase === 'listen' || phase === 'done' ? '' : rupees(answered ? round.due : round.quoted)} showSubtitle={false}
        isPlayingAudio={Boolean(playing)} animState={mohanSpeaks ? 'speaking' : 'idle'}
        headerOverlay={
          <div className="order-caption" data-clear="14">
            <button type="button" onClick={() => playing ? stop() : toggle(shown.ask ? 'ask' : 'order')}
              aria-label={playing ? 'Stop audio' : shown.ask ? 'Hear the question' : 'Hear the order'}>
              <Hear on={Boolean(playing)} />
            </button>
            {/* Every line shares one cell, so the picture and the controls below
                keep their place while the conversation moves on. */}
            <Steady as="div" className="bill-lines" show={visible} of={lines.map((line, i) => <>
              <p lang={latin}><Spoken key={String(playing && i === visible)} on={Boolean(playing) && i === visible} ms={line.ms}>
                <Cue text={line.roman} cue={round.cue.roman} on={i === round.change && answered} /></Spoken></p>
              <p lang={native}><Cue text={line.text} cue={round.cue.native} on={i === round.change && answered} /></p>
              <p><strong>{line.role !== 'user' ? 'Mohan' : line.key === ask.key ? 'You could ask' : 'You'}</strong> {line.english}</p>
            </>)} />
          </div>
        } />
      <div className="order-sheet" data-clear="14">
        <div className="order-brief">
          <p className="order-source">{(phase === 'done' ? 'All three orders' : 'Order ' + (index + 1) + ' of ' + rounds.length) + ' in ' + name}</p>
          <h1 id="billTitle" ref={heading} tabIndex={-1}><Steady show={title} of={titles} /></h1>
        </div>
        {phase !== 'done' ? <>
          <div className="bill-counter">
            <div className="bill-cups">
              <TeaPair sugar={sugar} label={answered ? text.tally : 'Two cutting chais, two sugar cubes beside each'} />
              <p>{tally}</p>
            </div>
            <table className="bill-slip">
              <caption className="visually-hidden">The bill</caption>
              <tbody>
                <tr><th scope="row">Each cup</th><td>{rupees(CHAI_PRICE)}</td></tr>
                <tr><th scope="row">Mohan asked for</th><td>{pending ? <span aria-label="Listen to find out">?</span> : rupees(round.quoted)}</td></tr>
                <tr data-due={answered || undefined}>
                  <th scope="row">You owe{answered && <> <span>{round.cups} × {rupees(CHAI_PRICE)}</span></>}</th>
                  <td>{answered ? rupees(round.due) : <span aria-label="Your call">?</span>}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="bill-work">
            {phase === 'listen' && <>
              <p>You order two teas, then change your mind. Listen for what changed and what he charges.</p>
              <div className="bill-actions">
                <button type="button" className="btn-primary-arch" onClick={() => toggle('order')}>
                  <Hear on={Boolean(playing)} play="Hear the order" />
                </button>
                <button type="button" className="order-text-button" onClick={read}>Read it instead</button>
              </div>
            </>}
            {phase === 'decide' && <>
              <p>Think about the cups you ended up with.</p>
              <div className="bill-actions" role="group" aria-labelledby="billTitle">
                <button type="button" className="btn-primary-arch" onClick={() => decide(true)}>Yes, it’s right</button>
                <button type="button" className="btn-primary-arch" onClick={() => decide(false)}>No, it’s wrong</button>
              </div>
              <div className="order-actions">
                <button type="button" className="order-text-button" onClick={() => toggle('order')}>
                  {playing ? 'Stop' : 'Hear it again'}
                </button>
                <button type="button" className="order-text-button" aria-expanded={reading} aria-controls="billScript"
                  onClick={() => setReading(!reading)}>{reading ? 'Hide the words' : 'Read the words'}</button>
              </div>
              {reading && <ol className="bill-script" id="billScript">
                {round.lines.map((line: ExchangeLine) => <li key={line.key}>
                  <strong>{line.role === 'user' ? 'You' : 'Mohan'}</strong>
                  <p lang={latin}>{line.roman}</p>
                  <p lang={native}>{line.text}</p>
                  <p>{line.english}</p>
                </li>)}
              </ol>}
            </>}
            {phase === 'reveal' && <>
              <p>“<strong lang={latin}>{capital(round.cue.roman)}</strong>” {text.lesson}</p>
              <div className="bill-actions">
                {!round.right && <button type="button" className="btn-secondary-arch" onClick={() => toggle('ask')}>
                  <Hear on={playing?.kind === 'ask'} play="Ask him to check" />
                </button>}
                <button type="button" className="btn-primary-arch" onClick={() => index + 1 < rounds.length ? open(index + 1) : go('done')}>
                  {index + 1 < rounds.length ? 'Next order' : 'See all three'}
                </button>
              </div>
              <div className="order-actions">
                <button type="button" className="order-text-button" onClick={() => toggle('cue')}>
                  {playing?.kind === 'cue' ? 'Stop' : <>Hear “<span lang={latin}>{round.cue.roman.toLowerCase()}</span>” again</>}
                </button>
                <button type="button" className="order-text-button" onClick={() => toggle('order')}>
                  {playing?.kind === 'order' ? 'Stop' : 'Replay the order'}
                </button>
              </div>
              <details className="repair-details" key={round.id} onToggle={revealDetails}>
                <summary>{round.right ? 'Where this conversation came from' : 'How this got past the test'}</summary>
                {!hindi && <p>We wrote this {name} version from the saved Hindi conversation. Sarvam’s speech model heard the right words back, but no native speaker has checked them yet.</p>}
                {round.right ? <p>Mohan’s {hindi ? '' : 'Hindi '}words come from a Sarvam Voice Agents simulation. We checked his price against the menu ourselves.</p> : <>
                  <p>Mohan’s {hindi ? '' : 'Hindi '}words come from a Sarvam Voice Agents simulation. The saved test asked one thing, whether he kept the sugar low in both teas. He did, so it passed with the wrong total.</p>
                  <p>In a separate run with a price check, he quoted ₹20 and passed both. The dialogue changed too, so one run can’t show that the check fixed it. <a href="./mohan/#retest" target="_blank" rel="noreferrer">Compare the two runs</a></p>
                </>}
                <p>The voices were made separately with Sarvam’s latest TTS model.</p>
              </details>
            </>}
            {error && <p role="alert">{error}</p>}
          </div>
        </> : (
          <div className="bill-work">
            <ul className="bill-words">
              {rounds.map((item, i) => <li key={item.id}>
                <strong lang={latin}>{capital(item.cue.roman)}</strong>
                <span lang={native}>{item.cue.native}</span>
                <span>{meanings[item.id as Order]}</span>
                <button type="button" className="order-text-button" onClick={() => open(i)}>
                  Try again<span className="visually-hidden"> with {item.cue.roman}</span>
                </button>
              </li>)}
            </ul>
            <div className="bill-actions">
              <a className="btn-primary-arch" href="./?scene=agent&tea=both">Say it to Mohan</a>
              <a className="btn-secondary-arch" href={'./?scene=fare&speak=' + (hindi ? 'mr' : lang)}>Catch Ravi’s fare</a>
            </div>
            <p>Say the line yourself, or listen to an auto driver who pauses before the price.</p>
          </div>
        )}
      </div>
    </section>
  )
}
