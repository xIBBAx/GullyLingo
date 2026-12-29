import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Hear } from '../Hear'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { DrawnVoice, type Voice, type VoiceLineHandle } from '../VoiceLine'
import { readLessonClip } from '../pocketOffline'
import { useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { fareLines } from '../../fare-round.js'
import { fareVoice } from '../../voice-line.js'
import { quietLanguage } from '../../quiet-voices.js'
import { whenLens } from '../../stage/lens-door.js'
import type { Lens } from '../../stage/lens'
import type { LangCode } from '../../types/gullylingo'

type Part = 'ready' | 'before' | 'quiet' | 'after'
const HASTY = .35

/**
 * Ravi's voice, drawn from his mouth across the page. When he stops talking the
 * street is taken off the paper, and it stays off for exactly as long as he is
 * quiet. Then the line breaks where a hurried app would have stopped listening,
 * and the price falls off.
 */
export function Silence({ lang, watch }: { lang: LangCode; watch: StopWatch }) {
  const spoken = useMemo(() => quietLanguage(lang) as LangCode, [lang])
  const voice = useMemo(() => fareVoice(spoken) as Voice, [spoken])
  const lines = useMemo(() => fareLines(spoken), [spoken])
  const [part, setPart] = useState<Part>('ready')
  const [heard, setHeard] = useState(false)
  const kept = useRef<VoiceLineHandle>(null)
  const lost = useRef<VoiceLineHandle>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const place = useRef<HTMLInputElement>(null)
  const lens = useRef<Lens | null>(null)
  useEffect(() => whenLens((found: Lens) => { lens.current = found }), [])
  useEffect(() => () => lens.current?.fade(0), [])
  const fade = (to: number) => lens.current?.fade(to)
  const audio = useStudyPlayback<'ravi'>(watch, 'This recording is unavailable. Reconnect and try again.')
  const latin = (spoken === 'od' ? 'or' : spoken) + '-Latn'
  const told = heard || part === 'after'
  const gone = voice.from + HASTY / voice.seconds
  // The same place, as a share of the silence alone.
  const cut = HASTY / voice.seconds / (voice.to - voice.from)

  function hear() {
    void audio.play('ravi', 'Ravi', async signal => ({
      bytes: await readLessonClip(lines.driver, signal),
      onTime(time: number) {
        kept.current?.at(time)
        lost.current?.at(time)
        if (place.current) place.current.value = String(time)
        const at = time / voice.seconds
        const next: Part = at < voice.from ? 'before' : at < voice.to ? 'quiet' : 'after'
        fade(next === 'quiet' ? 1 : 0)
        if (clock.current && next === 'quiet') clock.current.textContent = (time - voice.from * voice.seconds).toFixed(2)
        setPart(old => old === next ? old : next)
      },
      onEnd: () => setHeard(true),
      onStop() { kept.current?.at(null); lost.current?.at(null); fade(0); setPart('ready') }
    }))
  }
  // Put a finger on the line and he speaks from there.
  function from(seconds: number) {
    if (!audio.active) hear()
    audio.seek(seconds)
  }
  const drawn = {
    voice, heard: told, unfinished: true,
    label: told ? `Ravi speaks, stays silent for ${voice.pauseMs} milliseconds, then asks for ₹20 more.` : 'Ravi speaks, then goes quiet.',
    quiet: told ? (voice.pauseMs / 1000).toFixed(2) + ' s of nothing' : 'quiet'
  }

  return (
    <Stop id="silence" scene="auto" title="He pauses before the price" word={told ? '₹20' : undefined}>
      <div className="silence" data-part={part} data-told={told || undefined}>
        {/* The last thing he said is nearest to his mouth. */}
        <div className="silence-line" data-clear="5" data-over="" style={{ '--gone': gone, '--share': cut } as CSSProperties}>
          <div className="breath"><DrawnVoice ref={kept} {...drawn} /></div>
          <div className="breath" aria-hidden="true"><DrawnVoice ref={lost} {...drawn} /></div>
          <span className="hasty">A hurried app stops here</span>
          <input ref={place} type="range" min={0} max={voice.seconds} step={.01} defaultValue={0} aria-label="Hear Ravi from another moment"
            onChange={event => from(Number(event.target.value))} />
        </div>
        <div data-clear="18" className="silence-words">
          <Steady as="div" show={told ? 1 : 0} of={[lines.opening.roman, lines.full.roman].map((words, i) => (
            <p key={i} className="spoken-line" lang={latin}>{words}</p>
          ))} />
          <Steady as="div" show={told ? 1 : 0} of={[<p key="a">Traffic is heavy.</p>, <p key="b">Traffic is heavy. ₹20 extra, on top of the meter.</p>]} />
          <div className="stop-actions">
            <button type="button" className="btn-primary-arch" onClick={hear}><Hear on={audio.active !== null} play={heard ? 'Hear him again' : 'Hear Ravi'} /></button>
            <a className="plain-word" href={'./?scene=fare&speak=' + spoken}>Answer him</a>
          </div>
          <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
        </div>
        <span className="silence-clock" aria-hidden="true"><span ref={clock}>0.00</span></span>
      </div>
    </Stop>
  )
}
