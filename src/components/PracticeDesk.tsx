import React, { useState } from 'react'
import diagnostics from '../diagnostics.json'

type AudioProps = { play: (url: string) => void }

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

export function RepairRound({ play }: AudioProps) {
  const [phase, setPhase] = useState(0)
  const [clue, setClue] = useState('')
  const select = (correct: boolean) => {
    if (!correct) {
      setClue(phase === 0
        ? '“Dono” keeps both cups. Try “ek hi” for just one.'
        : 'Mohan changed the order to one cup. Each cutting chai costs ₹10.')
      return
    }
    setClue('')
    setPhase(v => Math.min(2, v + 1))
  }

  return (
    <section id="chaiRepair" className="practice-section" aria-labelledby="repairTitle">
      <header>
        <strong>Mumbai · Hindi · Voice Agents</strong>
        <h2 id="repairTitle">You ordered two. Now you need one.</h2>
        <p>Change your order to one tea with less sugar. Listen for what Mohan keeps.</p>
      </header>
      <div aria-live="polite" aria-atomic="true">
        {phase === 0 && <>
          <p>Your first order · <span lang="hi">{exercise.order.text}</span></p>
          <SpokenLine name="ask" who="Mohan" play={play} />
        </>}
        {phase === 1 && <>
          <SpokenLine name="change" who="the correction" play={play} />
          <SpokenLine name="confirm" who="Mohan" play={play} />
          <p lang="hi">{exercise.bill.text}</p>
          <p>One cup costs ₹{exercise.totalRupees / exercise.correctedCups}. How much should you expect to pay now?</p>
        </>}
        {phase === 2 && <>
          <SpokenLine name="total" who="the price" play={play} />
          <p><strong>One tea, less sugar, ₹{exercise.totalRupees}.</strong> “Ek hi” changed the count. “Cheeni kam” kept the sweetness clear.</p>
        </>}
      </div>
      {phase < 2 ? (
        <div className="practice-actions" key={phase} role="group" aria-label={phase === 0 ? 'Choose a correction' : 'Choose the total'}>
          <button type="button" className="btn-secondary-arch" onClick={() => select(phase === 1)}>
            {phase === 0 ? <span lang="hi-Latn">Dono mein cheeni kam.</span> : '₹' + exercise.totalRupees}
          </button>
          <button type="button" className="btn-secondary-arch" onClick={() => select(phase === 0)}>
            {phase === 0 ? <span lang="hi-Latn">Ek hi kar dijiye, cheeni kam.</span> : '₹' + exercise.originalCups * (exercise.totalRupees / exercise.correctedCups)}
          </button>
        </div>
      ) : (
        <button type="button" className="practice-listen" onClick={() => setPhase(0)}>Try again</button>
      )}
      <p role="status">{clue}</p>
      <details>
        <summary>How we tested this conversation</summary>
        <p>These are excerpts from a simulated Sarvam Voice Agents conversation with Mohan on 26 December 2026. We voiced them separately with Sarvam’s latest TTS model.</p>
        <p>The Samvaad Tests API returned {exercise.reportedChecks} grade for {savedChecks} checks on version {exercise.appVersion}. Mohan passed the sugar question. We checked the quantity and total against the transcript ourselves.</p>
        <p><a href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/STREET_PRACTICE.md#sarvam-voice-agents" target="_blank" rel="noreferrer">See the test and transcript excerpts</a></p>
      </details>
    </section>
  )
}

export function DubComparison({ play }: AudioProps) {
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
      <p>Both clips are saved. The Tamil audio is the completed Content Studio export from the Hindi clip.</p>
    </section>
  )
}
