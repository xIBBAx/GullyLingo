import { forwardRef, useImperativeHandle, useRef, type CSSProperties, type ReactNode } from 'react'
import { fareVoice } from '../voice-line.js'
import type { LangCode } from '../types/gullylingo'
import '../styles/voice-line.css'

export interface VoiceLineHandle { at: (seconds: number | null) => void }
export interface Voice {
  from: number; to: number; seconds: number; pauseMs: number
  bars: { at: number; height: number; part: string }[]
}
interface Drawing {
  voice: Voice
  /** Draw what comes after the silence. */
  heard: boolean
  /** Show, before that, that the voice has not finished. */
  unfinished?: boolean
  label: string
  quiet: ReactNode
  price?: string
  /** Share of the row, so two voices can be compared on one time scale. */
  width?: number
}

/** A voice drawn from its recording. The playhead follows the audio clock directly. */
export const DrawnVoice = forwardRef<VoiceLineHandle, Drawing>(
  function DrawnVoice({ voice, heard, unfinished, label, quiet, price, width }, ref) {
    const root = useRef<HTMLDivElement>(null)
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
      <div className="voice-line" ref={root} data-unfinished={(unfinished && !heard) || undefined} role="img" aria-label={label}
        style={{ '--from': voice.from, '--to': voice.to, inlineSize: width ? width * 100 + '%' : undefined } as CSSProperties}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          {voice.bars.map(({ at, height, part }, i) => part !== 'pause' && (part === 'before' || heard) &&
            <line key={i} x1={at * 1000} x2={at * 1000} y1={50 - Math.max(3, height * .46)} y2={50 + Math.max(3, height * .46)} />)}
        </svg>
        <span className="voice-pause"><span>{quiet}</span></span>
        {price && <span className="voice-price">{price}</span>}
      </div>
    )
  })

export const inSeconds = (ms: number) => (ms / 1000).toFixed(2) + ' s'

/**
 * Ravi's own voice. Until the learner has heard past the pause, the rest stays a
 * plain line. It shows that he has not finished without showing what he says.
 */
export const VoiceLine = forwardRef<VoiceLineHandle, { lang: LangCode; heard: boolean; named: boolean }>(
  function VoiceLine({ lang, heard, named }, ref) {
    const voice = fareVoice(lang) as Voice
    return <DrawnVoice ref={ref} voice={voice} heard={heard} unfinished
      label={heard ? `Ravi speaks, pauses for ${voice.pauseMs} milliseconds, then names the price.` : 'Ravi speaks, then pauses. He may not have finished.'}
      quiet={named ? inSeconds(voice.pauseMs) + ' of silence' : 'He pauses'} price={named ? '₹20' : undefined} />
  })
