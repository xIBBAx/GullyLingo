import { SpeakerIcon } from './SpeakerIcon'
import React, { useLayoutEffect, useRef, useState } from 'react'
import { MohanReplay, type RehearsalAudio } from './MohanReplay'
import { revealAnswers, revealDetails } from './revealDetails'
import '../styles/order.css'
import diagnostics from '../diagnostics.json'
import { START_TEA, applyTeaReply } from '../order-repair.js'
import { CHAI_PRICE } from '../vendor-dialogue.js'
import orders from '../mohan-orders.json'

function useSavedVoice(start: RehearsalAudio['play']) {
  const [error, setError] = useState('')
  const message = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (!error) return
    message.current?.scrollIntoView({ block: 'nearest' })
    message.current?.closest('.tea-example')?.querySelector('button:focus')?.scrollIntoView({ block: 'nearest' })
  }, [error])
  const play = (url: string, after?: () => void) => {
    setError('')
    start(url, false, setError, after)
  }
  return { play, clear: () => setError(''), alert: error && <p ref={message} role="alert">{error}</p> }
}

function Clip({ name, label, play }: { play: (url: string) => void; name: string; label: string }) {
  return (
    <button type="button" className="practice-listen" onClick={() => play('./practice/chai-' + name + '.wav')}>
      {label}
    </button>
  )
}

const { transcriptExcerpts: original, testsApi: exercise, savedChecks } = diagnostics.samvaadVoiceAgent

type Tea = 'one' | 'split' | 'both'
const cups = (tea: Tea) => tea === 'one' ? exercise.correctedCups : orders.cups
const menu = (tea: Tea) => cups(tea) * CHAI_PRICE
const price = (tea: Tea) => tea === 'one' ? exercise.totalRupees : orders[tea].quotedRupees

const scripts = {
  one: {
    lines: original,
    title: 'You ordered two. Now you need one.',
    instruction: 'Ask for one tea with less sugar.',
    label: 'Just one tea',
    reply: 'Ek hi kar dijiye, cheeni kam.',
    prompt: 'Ek hi kar dijiye…',
    clue: '“Ek hi” means just one tea.',
    lesson: '“Ek hi” changed the count. “Cheeni kam” asked for less sugar.',
    end: 'One tea, less sugar, ₹' + exercise.totalRupees + '.',
    next: 'split'
  },
  split: {
    lines: orders.split.lines,
    title: 'Only yours needs less sugar.',
    instruction: 'Your friend wants a regular tea. Keep both cups.',
    label: 'Less sugar in one',
    reply: 'Ek mein cheeni kam.',
    prompt: 'Ek mein…',
    clue: '“Ek mein” means in one of the two teas.',
    lesson: '“Ek mein” changed the sugar in one cup. Samvaad checked the ₹' + menu('split') + ' total.',
    end: 'One regular, one with less sugar.',
    next: 'both'
  },
  both: {
    lines: [...orders.both.lines, orders.suggestedReply],
    title: 'Less sugar in both teas.',
    instruction: 'Order for two, then check what Mohan charges.',
    label: 'Less sugar in both',
    reply: 'Dono mein cheeni kam.',
    prompt: 'Dono mein…',
    clue: '“Dono” keeps both cups.',
    lesson: 'Mohan passed Samvaad’s sugar check. He priced one tea.',
    end: 'Two teas cost ₹' + menu('both') + '.',
    next: 'one'
  }
} as const

function TestNotes({ tea }: { tea: Tea }) {
  return (
    <details className="repair-details" onToggle={revealDetails}>
      <summary>What Samvaad checked</summary>
      {tea === 'one' ? <>
        <p>First order · <span lang="hi">{exercise.order.text}</span></p>
        <p><strong>Graded by Samvaad</strong> · {exercise.reportedChecks} of {savedChecks} checks. Mohan passed by asking how much sugar to add.</p>
        <p><strong>Checked against the transcript</strong> · The Tests API left {exercise.ungradedChecks} checks ungraded. Mohan confirmed one tea with less sugar in turn 5 and quoted ₹{exercise.totalRupees} in turn 7.</p>
      </> : <>
        <p>First order · <span lang="hi-Latn">{orders.openingOrder}</span></p>
        <p><strong>Graded by Samvaad</strong> · {orders[tea].check} The agent passed that check.</p>
        <p><strong>Checked against the menu</strong> · Mohan quoted ₹{price(tea)} in turn 5. Two teas cost ₹{menu(tea)}.
          {tea === 'both' && ' The test only graded sweetness. We added the question about the price as a suggested reply.'}</p>
        {tea === 'both' && <p>In a separate conversation, Mohan quoted ₹20 and passed both checks. <a href="./mohan/#retest" target="_blank" rel="noreferrer">Compare the new reply</a>.</p>}
      </>}
      <p>These words come from a Sarvam Voice Agents simulation. We generated the voices separately with Sarvam’s latest speech model. This exercise checks short written replies on this device.</p>
      <p><a href="./mohan/" target="_blank" rel="noreferrer">Compare all three bills on a worksheet</a></p>
      <p><a href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/STREET_PRACTICE.md#sarvam-voice-agents" target="_blank" rel="noreferrer">See the tests and transcript excerpts</a></p>
    </details>
  )
}

function initialOrder(): Tea {
  const value = new URL(location.href).searchParams.get('tea')
  return value === 'both' || value === 'split' ? value : 'one'
}

function setOrderLink(tea: Tea) {
  const link = new URL(location.href)
  if (tea === 'one') link.searchParams.delete('tea')
  else link.searchParams.set('tea', tea)
  window.history.replaceState(null, '', link)
}

export function RepairRound({ play: start, stop, watch, stage, onOrderChange, onTimeReply }: RehearsalAudio & {
  stage: (cue: React.ReactNode) => React.ReactNode
  onOrderChange?: () => void
  onTimeReply: () => void
}) {
  const { play, alert, clear } = useSavedVoice(start)
  const [tea, setTea] = useState<Tea>(initialOrder)
  const [phase, setPhase] = useState<0 | 1 | 2>(0)
  const [hearing, setHearing] = useState('')
  const [clue, setClue] = useState('')
  const [order, setOrder] = useState(START_TEA)
  const [alternate, setAlternate] = useState<Tea | null>(null)
  const [draft, setDraft] = useState('')
  const [typedHint, setTypedHint] = useState(false)
  const [examples, setExamples] = useState(false)
  const [previewKey, setPreviewKey] = useState('')
  const compareButton = useRef<HTMLButtonElement>(null)
  const exampleList = useRef<HTMLDivElement>(null)
  const heardMohan = useRef(false)
  const reply = useRef<HTMLInputElement>(null)
  const prompt = useRef<HTMLButtonElement>(null)
  const hint = useRef<HTMLDivElement>(null)
  const detach = useRef<(() => void) | null>(null)
  const prior = useRef({ phase, tea })
  const scene = scripts[tea]
  const line = scene.lines[phase === 0 ? 0 : phase === 2 && tea === 'one' ? 3 : 2]
  const correction = scene.lines[1]
  const changed = order !== START_TEA
  const mismatch = price(tea) !== menu(tea)

  useLayoutEffect(() => () => { detach.current?.() }, [])
  useLayoutEffect(() => {
    if (clue) hint.current?.scrollIntoView({ block: 'nearest' })
    if (prior.current.phase === phase && prior.current.tea === tea) return
    prior.current = { phase, tea }
    const sheet = prompt.current?.closest('#chaiRepair')
    const action = phase === 2 ? sheet?.querySelector<HTMLButtonElement>('.replay-listening button') : prompt.current
    action?.focus({ preventScroll: true })
    const target = phase === 1 ? sheet?.querySelector('.order-choices') : phase === 2
      ? sheet?.querySelector('.replay-listening') : sheet?.querySelector('#repairTitle')
    const top = prompt.current?.closest('.order-caption')
    if (top && (top.getBoundingClientRect().top < 0 || top.getBoundingClientRect().bottom > window.innerHeight)) {
      top.scrollIntoView({ block: 'nearest' })
    }
    // On small screens the quoted bill can be several lines tall. Keep the
    // next decision visible and the focused control within the viewport.
    if (target && target.getBoundingClientRect().bottom > window.innerHeight) {
      target.scrollIntoView({ block: 'nearest' })
      if (phase === 2 && action && action.getBoundingClientRect().top < 0) {
        action.scrollIntoView({ block: 'start' })
      }
      if (phase === 1 && prompt.current && prompt.current.getBoundingClientRect().top < 0) {
        sheet?.querySelector<HTMLHeadingElement>('#repairTitle')?.focus({ preventScroll: true })
      }
    }
  }, [phase, tea, clue, typedHint])

  useLayoutEffect(() => {
    if (!examples) return
    const toggle = compareButton.current
    const first = exampleList.current?.firstElementChild
    if (!toggle || !first) return
    if (first.getBoundingClientRect().bottom > window.innerHeight) {
      toggle.scrollIntoView({ block: 'start' })
    }
  }, [examples])

  const say = (key: string, preview = false) => {
    if (hearing === key) {
      stop()
      return
    }
    setPreviewKey(preview ? key : '')
    if (!preview) heardMohan.current = true
    const after = phase === 0 && key === line.key ? revealAnswers(prompt.current) : undefined
    play('./practice/chai-' + key + '.wav', after)
    setHearing(key)
    detach.current = watch(() => setHearing(''))
  }

  const reset = (next: Tea) => {
    stop()
    clear()
    heardMohan.current = false
    setTea(next)
    onOrderChange?.()
    setOrderLink(next)
    setOrder(START_TEA)
    setDraft('')
    setClue('')
    setExamples(false)
    setTypedHint(false)
    setAlternate(null)
    if (phase === 0 && tea === next) reply.current?.focus()
    setPhase(0)
  }

  const checkBill = (next: Tea) => {
    clear()
    setTea(next)
    onOrderChange?.()
    setOrderLink(next)
    setDraft('')
    setClue('')
    setExamples(false)
    setAlternate(null)
    setPhase(1)
    if (heardMohan.current) say(scripts[next].lines[2].key)
    else stop()
  }

  const answer = (text: string, typed: boolean) => {
    if (!text.trim() || phase !== 0) return
    if (examples) {
      stop()
      clear()
      setExamples(false)
    }
    const { order: next, result } = applyTeaReply(text, order)
    setOrder(next)
    if (result === tea) return checkBill(tea)
    setTypedHint(typed)
    setAlternate(result)
    if (result) setClue(scripts[result].clue + ' ' + scene.clue)
    else if (next === order) setClue('I couldn’t tell which order you meant. Try a shorter reply.')
    else if (!next.lessSugar && next.choice) setClue(scripts[next.choice].clue + ' Try “cheeni kam” for less sugar.')
    else setClue((next.lessSugar ? 'Less sugar, still two cups. ' : 'Two cups. ') + scene.clue)
    if (typed) {
      if (next !== order) setDraft('')
      else reply.current?.select()
      reply.current?.focus({ preventScroll: true })
    } else if (examples) {
      reply.current?.focus({ preventScroll: true })
    }
  }

  const pay = (amount: number) => {
    if (phase !== 1) return
    if (amount !== menu(tea)) {
      setTypedHint(false)
      setClue(mismatch ? 'Mohan did say ten. At ₹10 each, what do two cups cost?'
        : tea === 'one' ? 'Mohan confirmed one cup at ₹10.' : 'One cup has less sugar. Both still cost ₹10 each.')
      return
    }
    clear()
    setClue('')
    setPhase(2)
    if (tea === 'one' && heardMohan.current) say('total')
    else stop()
  }
  const feedback = <div ref={hint} className="repair-feedback" data-empty={!clue}>
    <p role="status" aria-atomic="true">{clue}</p>
    {typedHint && phase === 0 && !alternate && clue && <button type="button" ref={compareButton}
      className="order-text-button" aria-expanded={examples} aria-controls={examples ? 'teaExamples' : undefined}
      onClick={() => {
        stop()
        clear()
        setExamples(!examples)
        compareButton.current?.focus({ preventScroll: true })
      }}>{examples ? 'Show short replies' : 'Compare spoken replies'}</button>}
    {alternate && <button type="button" className="order-text-button" onClick={() => checkBill(alternate)}>
      Check that bill instead
    </button>}
  </div>

  return (
    <section className="street-round" id="chaiRepair" aria-labelledby="repairTitle" data-tea={tea} data-step={phase}>
      {stage(
        <div className="order-caption">
          <button type="button" ref={prompt} onClick={() => say(line.key)}
            aria-label={hearing === line.key ? 'Stop audio' : phase === 2 ? 'Hear the price' : 'Hear Mohan'}>
            <SpeakerIcon playing={hearing === line.key} />
          </button>
          <div aria-live="polite" aria-atomic="true">
            <p lang="hi-Latn">{line.roman}</p>
            <p lang="hi">{line.text}</p>
            <p><strong>{phase === 2 ? 'Mohan’s price quote' : 'Mohan'}</strong> {line.english}</p>
          </div>
        </div>
      )}
      <div className="order-sheet" data-step={phase}>
        <div className="order-brief">
          <p className="order-source">Saved Hindi · Sarvam Voice Agents</p>
          <h1 id="repairTitle" tabIndex={-1} aria-live="polite">{phase === 0 ? scene.title
            : phase === 1 ? tea === 'one' ? 'How much do you owe?' : 'What should the bill be?' : scene.end}</h1>
          {phase === 0 ? <>
            <p>{scene.instruction}</p>
            <div className="order-readback" aria-label="Current order" role="group">
              <strong>{order.cups} {order.cups === 1 ? 'cup' : 'cups'}</strong>
              <span>{order.lessSugar ? order.choice === 'split' ? 'Less sugar in one' : 'Less sugar' : '₹' + CHAI_PRICE + ' each'}</span>
              {changed && <button type="button" className="order-text-button" onClick={() => reset(tea)}>Reset order</button>}
            </div>
          </> : phase === 1 ? <>
            <p>₹{CHAI_PRICE} per cup. {tea === 'one' ? 'How many did Mohan confirm?' : 'Check what Mohan said against the menu.'}</p>
            {tea === 'one' && <><p lang="hi">{exercise.bill.text}</p><p>“That’s right. What’s the total?”</p></>}
          </> : <>
            {tea !== 'one' && <div className="order-readback" aria-label="Bill check" role="group">
              <strong>{cups(tea)} × ₹{CHAI_PRICE} = ₹{menu(tea)}</strong>
              <span>Mohan quoted ₹{price(tea)}</span>
            </div>}
            <p>{scene.lesson}</p>
            {tea === 'both' && (
              <button type="button" className="order-text-button" onClick={onTimeReply}>
                Time your reply to Ravi
              </button>
            )}
          </>}
        </div>
        <div className="order-work">
          {(!examples || !previewKey) && alert}
          {phase === 0 && (
            <form className="repair-compose" onSubmit={event => {
              event.preventDefault()
              answer(draft, true)
            }}>
              <div className="order-entry-label">
                <label htmlFor="repairInput">Try Hindi or Roman Hindi</label>
                <span>Checked on this device</span>
              </div>
              <div className="repair-entry">
                <input id="repairInput" ref={reply} type="text" dir="auto" inputMode="text"
                  maxLength={200} autoComplete="off" spellCheck={false}
                  placeholder={scene.prompt} value={draft} onChange={e => setDraft(e.target.value)} />
                <button type="submit" className="btn-primary-arch" disabled={!draft.trim()}>Reply</button>
              </div>
              {typedHint && feedback}
            </form>
          )}
          {phase === 0 && examples ? <>
            <div id="teaExamples" role="group" aria-label="Spoken replies" ref={exampleList}>
              {(['one', 'split', 'both'] as const).map(key => {
                const sample = scripts[key].lines[1]
                const label = scripts[key].label.toLowerCase()
                const active = hearing === sample.key
                return <div key={key} className="tea-example">
                  <div className="order-actions">
                    <button type="button" className="order-text-button tea-hear" aria-pressed={active}
                      onClick={() => say(sample.key, true)}>
                      <SpeakerIcon playing={active} />
                      <span aria-hidden={active}>{'Hear ' + label}</span>
                      <span aria-hidden={!active}>Stop example</span>
                    </button>
                    <button type="button" className="order-text-button tea-use" onClick={() => answer(sample.text, false)}>
                      Use<span className="visually-hidden">{' ' + label}</span>
                    </button>
                  </div>
                  {previewKey === sample.key && alert}
                  <p lang="hi-Latn">{sample.roman}</p>
                  <p lang="hi">{sample.text}</p>
                  <p>{sample.english}</p>
                </div>
              })}
            </div>
          </> : phase === 0 ? <>
            <p className="reply-help">Or choose a reply</p>
            <div className="order-choices" role="group" aria-label="Choose a reply">
              {(['both', 'one', 'split'] as const).map(key => {
                const [first, second, ...rest] = scripts[key].reply.split(' ')
                return (
                  <button key={key} type="button" className="btn-secondary-arch" onClick={() => answer(scripts[key].reply, false)}>
                    <span lang="hi-Latn"><strong>{first} {second}</strong> {rest.join(' ')}</span>
                  </button>
                )
              })}
            </div>
          </> : phase === 1 ? <>
            <div className="order-choices" data-prices="true" role="group" aria-label="Choose the total">
              {[CHAI_PRICE, CHAI_PRICE * 2].map(amount =>
                <button key={amount} type="button" className="btn-secondary-arch" onClick={() => pay(amount)}>₹{amount}</button>
              )}
            </div>
            {feedback}
            <div className="change-line">
              <strong>{tea === 'one' ? 'Example correction' : 'Example reply'}</strong>
              <p lang="hi">{correction.text}</p><p lang="hi-Latn">{correction.roman}</p>
              <p>{correction.english}</p>
              <button type="button" className="order-text-button" onClick={() => say(correction.key)}>
                {hearing === correction.key ? 'Stop correction' : tea === 'one' ? 'Hear the correction' : 'Hear the reply'}
              </button>
            </div>
          </> : (
            <MohanReplay key={tea} play={start} stop={stop} watch={watch} lines={scene.lines}
              lastHint={mismatch ? 'Mohan quoted ₹10. Your question checks the ₹20 total.' : scene.lesson} />
          )}
          {!typedHint && phase === 0 && feedback}
        </div>
        <div className="order-more">
          <div className="order-actions">
            {phase !== 0 && <button type="button" className="order-text-button" onClick={() => reset(tea)}>Try again</button>}
            <button type="button" className="order-text-button" onClick={() => reset(scene.next)}>
              Next order · {scripts[scene.next].label}
            </button>
              {tea !== 'one' && <a href="./watch/bill/" className="text-tool" target="_blank" rel="noreferrer">Watch both orders</a>}
          </div>
          <TestNotes key={tea} tea={tea} />
        </div>
      </div>
    </section>
  )
}

export function DubComparison({ play: start }: Pick<RehearsalAudio, 'play'>) {
  const { play, alert } = useSavedVoice(start)
  return (
    <section className="practice-section" id="dubComparison" aria-labelledby="dubTitle">
      <header>
        <strong>Content Studio · Hindi to Tamil</strong>
        <h2 id="dubTitle" tabIndex={-1}>What would you like?</h2>
        <p>Compare the same invitation at two tea stalls. Listen for the pause after the opening word.</p>
      </header>
      <div className="practice-line">
        <div><p lang="hi">{diagnostics.contentStudioDub.samplePrompt}</p><p lang="hi-Latn">Bataiye, kya lenge?</p></div>
        <Clip play={play} name="source-hi" label="Hear Hindi" />
      </div>
      <div className="practice-line">
        <div><p lang="ta">{diagnostics.contentStudioDub.targetTranscript}</p><p lang="ta-Latn">Sollunga. Enna venum?</p></div>
        <Clip play={play} name="dub-ta" label="Hear Tamil dub" />
      </div>
      {alert}
      <p>Content Studio dubbed this Hindi recording into Tamil.</p>
    </section>
  )
}
