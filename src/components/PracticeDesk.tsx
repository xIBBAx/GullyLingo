import React, { useLayoutEffect, useRef, useState } from 'react'
import diagnostics from '../diagnostics.json'
import { INITIAL_ORDER, checkOrderReply } from '../order-repair.js'

type AudioProps = { play: (url: string, preserve?: boolean, onError?: (message: string) => void) => void }

function useSavedVoice(start: AudioProps['play']) {
  const [error, setError] = useState('')
  const message = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (error) message.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  const play = (url: string) => {
    setError('')
    start(url, false, setError)
  }
  return { play, alert: error && <p ref={message} role="alert">{error}</p> }
}

const { transcriptExcerpts: lines, testsApi: exercise, savedChecks } = diagnostics.samvaadVoiceAgent

function Clip({ name, label, play }: AudioProps & { name: string; label: string }) {
  return (
    <button type="button" className="practice-listen" onClick={() => play('./practice/chai-' + name + '.wav')}>
      {label}
    </button>
  )
}

function SpokenLine({ name, who, play }: AudioProps & { name: string; who: string }) {
  const row = lines.find(item => item.key === name)
  if (!row) return null
  return (
    <div className="practice-line">
      <div>
        <p lang="hi">{row.text}</p>
        <p lang="hi-Latn">{row.roman}</p>
        <p>{row.english}</p>
      </div>
      <Clip name={name} label={'Hear ' + who} play={play} />
    </div>
  )
}

export function RepairRound({ play: start, stop }: AudioProps & { stop: () => void }) {
  const { play, alert } = useSavedVoice(start)
  const [phase, setPhase] = useState(0)
  const [clue, setClue] = useState('')
  const [order, setOrder] = useState(INITIAL_ORDER)
  const [draft, setDraft] = useState('')
  const reply = useRef<HTMLInputElement>(null)
  const [typedHint, setTypedHint] = useState(false)
  const heardMohan = useRef(false)
  const listen = (url: string) => {
    heardMohan.current = true
    play(url)
  }
  const previousPhase = useRef(phase)
  const exchange = useRef<HTMLDivElement>(null)
  const hint = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    if (clue) hint.current?.scrollIntoView({ block: 'nearest' })
    // Only move focus when a choice or retry button has been replaced.
    if (previousPhase.current === phase) return
    previousPhase.current = phase
    exchange.current?.scrollIntoView({ block: 'nearest' })
    exchange.current?.querySelector('button')?.focus()
  }, [phase, clue, typedHint])

  const answer = (text: string, typed: boolean) => {
    if (!text.trim() || phase !== 0) return
    const result = checkOrderReply(text, order)
    setOrder(result.order)
    if (result.ready) {
      setDraft('')
      setClue('')
      setPhase(1)
      if (heardMohan.current) play('./practice/chai-confirm.wav')
      return
    }
    setTypedHint(typed)
    setClue(typed ? result.feedback : '“Dono” keeps both cups. Try “ek hi” for just one.')
    if (typed) {
      if (result.order !== order) setDraft('')
      else reply.current?.select()
      reply.current?.focus({ preventScroll: true })
    }
  }

  const startAgain = () => {
    stop()
    heardMohan.current = false
    setOrder(INITIAL_ORDER)
    setDraft('')
    setClue('')
    if (phase === 0) reply.current?.focus()
    setPhase(0)
  }

  const select = (correct: boolean) => {
    if (phase === 0) {
      answer(correct ? 'Ek hi kar dijiye, cheeni kam.' : 'Dono mein cheeni kam.', false)
      return
    }
    if (!correct) {
      setTypedHint(false)
      setClue('Mohan changed the order to one cup. Each cutting chai costs ₹10.')
      return
    }
    setClue('')
    setPhase(2)
    if (heardMohan.current) play('./practice/chai-total.wav')
  }

  const feedback = <p ref={hint} role="status" className="repair-feedback">{clue}</p>

  return (
    <section id="chaiRepair" className="practice-section" aria-labelledby="repairTitle">
      <div className="repair-brief">
        <header>
          <h1 id="repairTitle">You ordered two. Now you need one.</h1>
          <p>Tell Mohan you want one tea with less sugar. Try one detail at a time.</p>
        </header>
        {phase < 2 && (
          <div className="order-readback" aria-label="Current order" role="group">
            <strong>{order.cups} {order.cups === 1 ? 'cup' : 'cups'}</strong>
            <span>{order.lessSugar ? 'Less sugar' : 'Sugar not set'}</span>
            {phase === 0 && (order.cups !== INITIAL_ORDER.cups || order.lessSugar) && (
              <button type="button" className="practice-listen" onClick={startAgain}>Reset order</button>
            )}
          </div>
        )}
      </div>
      <div className="repair-main">
        <div ref={exchange} aria-live="polite" aria-atomic="true">
          {phase === 0 && <>
            <p>First order · <span lang="hi">{exercise.order.text}</span></p>
            <SpokenLine name="ask" who="Mohan" play={listen} />
          </>}
          {phase === 1 && <>
            <p><strong>Example correction</strong></p>
            <SpokenLine name="change" who="the correction" play={play} />
            <SpokenLine name="confirm" who="Mohan" play={listen} />
            <p lang="hi">{exercise.bill.text}</p>
            <p>One cup costs ₹{exercise.totalRupees / exercise.correctedCups}. How much should you expect to pay now?</p>
          </>}
          {phase === 2 && <>
            <SpokenLine name="total" who="the price" play={play} />
            <p><strong>One tea, less sugar, ₹{exercise.totalRupees}.</strong> “Ek hi” changed the count. “Cheeni kam” kept the sweetness clear.</p>
          </>}
        </div>
        {alert}
        {phase === 0 && (
          <form className="repair-compose" onSubmit={event => {
            event.preventDefault()
            answer(draft, true)
          }}>
            <label htmlFor="repairInput">Try Hindi or Roman Hindi</label>
            <div className="repair-entry">
              <input id="repairInput" ref={reply} type="text" dir="auto" inputMode="text"
                maxLength={200} autoComplete="off" spellCheck={false}
                placeholder="Ek hi kar dijiye…"
                value={draft} onChange={e => setDraft(e.target.value)} />
              <button type="submit" className="btn-primary-arch" disabled={!draft.trim()}>Reply</button>
            </div>
            {typedHint && feedback}
            <p>Saved Voice Agents conversation. Replies stay on this device.</p>
          </form>
        )}
        {phase < 2 ? (
          <div className="practice-actions" key={phase} role="group" aria-label={phase === 0 ? 'Choose a correction' : 'Choose the total'}>
            {phase === 0 && <strong>Or choose a reply</strong>}
            <button type="button" className="btn-secondary-arch" onClick={() => select(phase === 1)}>
              {phase === 0 ? <span lang="hi-Latn">Dono mein cheeni kam.</span> : '₹' + exercise.totalRupees}
            </button>
            <button type="button" className="btn-secondary-arch" onClick={() => select(phase === 0)}>
              {phase === 0 ? <span lang="hi-Latn">Ek hi kar dijiye, cheeni kam.</span> : '₹' + exercise.originalCups * (exercise.totalRupees / exercise.correctedCups)}
            </button>
          </div>
        ) : (
          <button type="button" className="practice-listen" onClick={startAgain}>Try again</button>
        )}
        {(!typedHint || phase !== 0) && feedback}
      </div>
      <details className="repair-details">
        <summary>How we tested this conversation</summary>
        <p>Mohan’s words come from one Sarvam Voice Agents simulation on 26 December 2026. We voiced four excerpts separately with Sarvam’s latest TTS model. The exercise checks short typed replies on this device.</p>
        <p><strong>Graded by Samvaad</strong> · {exercise.reportedChecks} of {savedChecks} checks. Mohan passed by asking how much sugar to add.</p>
        <p><strong>Checked against the transcript</strong> · The Tests API left {exercise.ungradedChecks} checks ungraded. Mohan confirmed one tea with less sugar in turn 5 and quoted ₹{exercise.totalRupees} in turn 7.</p>
        <p><a href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/STREET_PRACTICE.md#sarvam-voice-agents" target="_blank" rel="noreferrer">See the test and transcript excerpts</a></p>
      </details>
    </section>
  )
}

export function DubComparison({ play: start }: AudioProps) {
  const { play, alert } = useSavedVoice(start)
  return (
    <section className="practice-section" id="dubComparison" aria-labelledby="dubTitle">
      <header>
        <strong>Content Studio · Hindi to Tamil</strong>
        <h2 id="dubTitle">What would you like?</h2>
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
