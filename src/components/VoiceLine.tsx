import { forwardRef, useImperativeHandle, useRef } from 'react'
import { fareVoice } from '../voice-line.js'
import type { LangCode } from '../types/gullylingo'
import '../styles/voice-line.css'

export interface VoiceLineHandle { at: (seconds: number | null) => void }

/**
 * Ravi's own voice, drawn from the recording. Until the learner has heard past
 * the pause, the rest stays a plain line. It shows that he has not finished
 * without showing what he says. The playhead follows the audio clock directly.
 */
export const VoiceLine = forwardRef<VoiceLineHandle, { lang: LangCode; heard: boolean; named: boolean }>(
  function VoiceLine({ lang, heard, named }, ref) {
    const root = useRef<HTMLDivElement>(null)
    const voice = fareVoice(lang)
    useImperativeHandle(ref, () => ({
      at(seconds) {
        const line = root.current
        if (!line) return
        if (seconds === null) line.removeAttribute('data-playing')
        else {
          line.dataset.playing = seconds / voice.seconds > voice.from && seconds / voice.seconds < voice.to ? 'pause' : 'voice'
          line.style.setProperty('--at', String(Math.min(1, seconds / voice.seconds)))
        }
      }
    }), [voice.seconds, voice.from, voice.to])
    return (
      <div className="voice-line" ref={root} data-heard={heard || undefined} style={{ '--from': voice.from, '--to': voice.to } as React.CSSProperties}
        role="img" aria-label={heard ? `Ravi speaks, pauses for ${voice.pauseMs} milliseconds, then names the price.` : 'Ravi speaks, then pauses. He may not have finished.'}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          {(voice.bars as { at: number; height: number; part: string }[]).map(({ at, height, part }, i) => part !== 'pause' && (part === 'before' || heard) &&
            <line key={i} x1={at * 1000} x2={at * 1000} y1={50 - Math.max(3, height * .46)} y2={50 + Math.max(3, height * .46)} />)}
        </svg>
        <span className="voice-pause"><span>{named ? (voice.pauseMs / 1000).toFixed(2) + ' s of silence' : 'He pauses'}</span></span>
        {named && <span className="voice-price">₹20</span>}
      </div>
    )
  })
