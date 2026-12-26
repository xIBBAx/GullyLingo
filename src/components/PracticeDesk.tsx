import React, { useLayoutEffect, useRef, useState } from 'react'
import { MohanReplay, recordingSupport, type RehearsalAudio } from './MohanReplay'
import '../styles/order.css'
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

export function RepairRound({ play: start, stop, watch, stage }: RehearsalAudio & { stage: (cue: React.ReactNode) => React.ReactNode }) {
  const { play, alert } = useSavedVoice(start)
  const [hearing, setHearing] = useState('')
  const detach = useRef<(() => void) | null>(null)
  useLayoutEffect(() => () => { detach.current?.() }, [])
  const say = (key: string) => {
    if (hearing === key) {
      stop()
      return
    }
    if (key === 'ask' || key === 'confirm') heardMohan.current = true
    play('./practice/chai-' + key + '.wav')
    setHearing(key)
    detach.current = watch(() => setHearing(''))
  }
  const [phase, setPhase] = useState(0)
  const [clue, setClue] = useState('')
  const [order, setOrder] = useState(INITIAL_ORDER)
  const [draft, setDraft] = useState('')
  const reply = useRef<HTMLInputElement>(null)
  const [typedHint, setTypedHint] = useState(false)
  const heardMohan = useRef(false)
  const previousPhase = useRef(phase)
  const prompt = useRef<HTMLButtonElement>(null)
  const hint = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    if (clue) hint.current?.scrollIntoView({ block: 'nearest' })
    // Only move focus when a choice or retry button has been replaced.
    if (previousPhase.current === phase) return
    previousPhase.current = phase
    prompt.current?.focus({ preventScroll: true })
    prompt.current?.closest('.order-caption')?.scrollIntoView({ block: 'nearest' })
  }, [phase, clue, typedHint])

  const answer = (text: string, typed: boolean) => {
    if (!text.trim() || phase !== 0) return
    const result = checkOrderReply(text, order)
    setOrder(result.order)
    if (result.ready) {
      setDraft('')
      setClue('')
      setPhase(1)
      if (heardMohan.current) say('confirm')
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
    if (heardMohan.current) say('total')
    else stop()
  }

  const feedback = <p ref={hint} role="status" className="repair-feedback">{clue}</p>

  const key = ['ask', 'confirm', 'total'][phase]
  const line = lines.find(item => item.key === key)!
  const correction = lines.find(item => item.key === 'change')!
  const edited = order.cups !== INITIAL_ORDER.cups || order.lessSugar

  return (
    <section id="chaiRepair" aria-labelledby="repairTitle">
      {stage(
        <div className="order-caption">
          <button type="button" ref={prompt} onClick={() => say(key)}
            aria-label={hearing === key ? 'Stop audio' : phase === 2 ? 'Hear the price' : 'Hear Mohan'}>
            <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true">
              {hearing === key ? <path fill="currentColor" d="M5 5h14v14H5z" /> :
                <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"
                  d="M3 9h4l5-5v16l-5-5H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14"/>}
            </svg>
          </button>
          <div aria-live="polite" aria-atomic="true">
            <p lang="hi-Latn">{line.roman}</p>
            <p lang="hi">{line.text}</p>
            <p><strong>Mohan</strong> {line.english}</p>
          </div>
        </div>
      )}
      <div className="order-sheet" data-step={phase}>
        <div className="order-brief">
          <h1 id="repairTitle" tabIndex={-1}>{phase === 0 ? 'You ordered two. Now you need one.'
            : phase === 1 ? 'How much do you owe?' : 'One tea, less sugar, ₹' + exercise.totalRupees + '.'}</h1>
          {phase === 0 ? <>
            <p>Ask for one tea with less sugar. {recordingSupport()
              ? 'Check the bill, then hear your voice in the exchange.'
              : 'Check the bill, then listen to the full exchange.'}</p>
            <div className="order-readback" aria-label="Current order" role="group">
              <strong>{order.cups} {order.cups === 1 ? 'cup' : 'cups'}</strong>
              <span>{order.lessSugar ? 'Less sugar' : 'Sugar not set'}</span>
              {edited && <button type="button" className="order-text-button" onClick={startAgain}>Reset order</button>}
            </div>
          </> : phase === 1 ? <>
            <p>₹{exercise.totalRupees / exercise.correctedCups} per cup. How many did Mohan confirm?</p>
            <p lang="hi">{exercise.bill.text}</p>
            <p>“That’s right. What’s the total?”</p>
          </> : <>
            <p>“Ek hi” changed the count. “Cheeni kam” kept the sweetness clear.</p>
            <button type="button" className="order-text-button" onClick={startAgain}>Try again</button>
          </>}
        </div>
        <div className="order-work">
          {alert}
          {phase === 1 && (
            <div className="change-line">
              <strong>Example correction</strong>
              <p lang="hi">{correction.text}</p><p lang="hi-Latn">{correction.roman}</p>
              <p>{correction.english}</p>
              <button type="button" className="order-text-button" onClick={() => say('change')}>
                {hearing === 'change' ? 'Stop correction' : 'Hear the correction'}
              </button>
            </div>
          )}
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
              <p>Saved Sarvam Voice Agents exchange. Text stays on this device.</p>
            </form>
          )}
          {phase < 2 ? (
            <div className="order-choices" data-prices={phase === 1} key={phase} role="group" aria-label={phase === 0 ? 'Choose a correction' : 'Choose the total'}>
              {phase === 0 && <strong>Or choose a reply</strong>}
              <button type="button" className="btn-secondary-arch" onClick={() => select(phase === 1)}>
                {phase === 0 ? <span lang="hi-Latn">Dono mein cheeni kam.</span> : '₹' + exercise.totalRupees}
              </button>
              <button type="button" className="btn-secondary-arch" onClick={() => select(phase === 0)}>
                {phase === 0 ? <span lang="hi-Latn">Ek hi kar dijiye, cheeni kam.</span> : '₹' + exercise.originalCups * (exercise.totalRupees / exercise.correctedCups)}
              </button>
            </div>
          ) : (
            <MohanReplay play={start} stop={stop} watch={watch} />
          )}
          {(!typedHint || phase !== 0) && feedback}
        </div>
        <details className="repair-details">
          <summary>How we tested this conversation</summary>
          <p>First order · <span lang="hi">{exercise.order.text}</span></p>
          <p>Mohan’s words come from one Sarvam Voice Agents simulation on 26 December 2026. We voiced four excerpts separately with Sarvam’s latest TTS model. The exercise checks short typed replies on this device.</p>
          <p><strong>Graded by Samvaad</strong> · {exercise.reportedChecks} of {savedChecks} checks. Mohan passed by asking how much sugar to add.</p>
          <p><strong>Checked against the transcript</strong> · The Tests API left {exercise.ungradedChecks} checks ungraded. Mohan confirmed one tea with less sugar in turn 5 and quoted ₹{exercise.totalRupees} in turn 7.</p>
          <p><a href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/STREET_PRACTICE.md#sarvam-voice-agents" target="_blank" rel="noreferrer">See the test and transcript excerpts</a></p>
        </details>
      </div>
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
