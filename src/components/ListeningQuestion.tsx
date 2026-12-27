import { useEffect, useRef, useState } from 'react'
import { languages } from '../languages.js'
import { contrastTurns } from '../listen-first.js'
import { guidesFor } from '../scene-hints'
import type { HintLangCode, SceneId } from '../types/gullylingo'

export type Meaning = 'matched' | 'missed' | 'skipped'
interface Props {
  item: { scene: string; step: number; vendorLine: string; vendorLatin: string }
  lang: string
  hints: HintLangCode
  primary: boolean
  saving: boolean
  playing: boolean
  started: boolean
  error: string
  play: (onHeard: () => void) => void
  onHints: (lang: HintLangCode) => void
  onAnswer: (result: Meaning) => void
}

export function ListeningQuestion({ item, lang, hints, primary, saving, playing, started, error, play, onHints, onAnswer }: Props) {
  const [turns] = useState(() => contrastTurns(item))
  const [reading, setReading] = useState(false)
  const [ready, setReady] = useState(false)
  const group = useRef<HTMLDivElement>(null)
  const actions = useRef<HTMLDivElement>(null)

  // Keep the answers and the controls that unlocked them within reach. Never
  // pull a learner back if they have already scrolled to a different section.
  useEffect(() => {
    if (!ready) return
    const frame = requestAnimationFrame(() => {
      const box = group.current?.getBoundingClientRect()
      const bar = actions.current?.getBoundingClientRect()
      if (!box || !bar || bar.bottom < 0 || bar.top > innerHeight) return
      const sticky = Math.max(0, document.querySelector('.mobile-header-shell')?.getBoundingClientRect().bottom ?? 0)
      const space = Math.max(0, bar.top - sticky - 8)
      const below = box.bottom + (innerHeight <= 660 ? 6 : 12) - innerHeight
      if (below > 0 && space) window.scrollBy(0, Math.min(space, below))
    })
    return () => cancelAnimationFrame(frame)
  }, [ready, reading, hints, error])

  const Heading = primary ? 'h2' : 'h3'
  const vendor = item.scene === 'auto' ? 'Ravi' : item.scene === 'chai' ? 'Mohan' : 'Meera'
  const tag = hints === 'od' ? 'or' : hints
  const instruction = ready ? (error ? 'Audio unavailable. Choose the meaning.' : 'Choose the meaning.')
    : error || (started ? 'Listen to the full prompt.' : playing ? 'Loading audio…' : 'Listen or read, then choose the meaning.')

  return (
    <div className="listen-question">
      <div className="recall-settings">
        <Heading id="listenQuestion" className="recall-goal">What did {vendor} say?</Heading>
        <label>Meaning in
          <select className="pocket-select" disabled={saving} value={hints} onChange={e => onHints(e.target.value as HintLangCode)}>
            <option value="en">English</option>
            {Object.entries(languages).map(([code, [name, native]]) =>
              <option key={code} value={code}>{name} · {native}</option>)}
          </select>
        </label>
      </div>
      {item.scene === 'pharmacy' && <p>Fictional dialogue. Ask a pharmacist about your own medicine.</p>}
      <div className="recall-actions" ref={actions}>
        <button type="button" className="btn-primary-arch" onClick={() => play(() => setReady(true))}>
          {playing ? 'Stop audio' : 'Play prompt'}
        </button>
        <button type="button" className="btn-ghost-link" aria-expanded={reading}
          onClick={() => { setReading(!reading); setReady(true) }}>
          {reading ? 'Hide prompt' : 'Read prompt'}
        </button>
      </div>
      {reading && (
        <div className="listen-transcript">
          <p lang={lang}>{item.vendorLine}</p>
          <p lang={lang + '-Latn'}>{item.vendorLatin}</p>
        </div>
      )}
      <p className="recall-status" role="status">{instruction}</p>
      {ready && (
        <div className="listen-choices" ref={group} role="group" aria-labelledby="listenQuestion">
          {turns.map(turn => (
            <button key={turn} type="button" lang={tag} className="btn-secondary-arch"
              onClick={() => onAnswer(turn === item.step ? 'matched' : 'missed')}>
              {guidesFor(item.scene as SceneId, hints, turn).meaning}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="btn-ghost-link listen-skip" onClick={() => onAnswer('skipped')}>Skip question</button>
    </div>
  )
}
