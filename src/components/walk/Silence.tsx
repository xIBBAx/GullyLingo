import { useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Hear } from '../Hear'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { DrawnVoice, type Voice, type VoiceLineHandle } from '../VoiceLine'
import { readLessonClip } from '../pocketOffline'
import { useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { fareLines } from '../../fare-round.js'
import { fareVoice } from '../../voice-line.js'
import { quietLanguage } from '../../quiet-voices.js'
import type { LangCode } from '../../types/gullylingo'

type Part = 'ready' | 'before' | 'quiet' | 'after'
const HASTY = .35

/** Ravi stops talking and the whole street goes dark with him. Then the price. */
export function Silence({ lang, watch, mood }: { lang: LangCode; watch: StopWatch; mood: RefObject<number | null> }) {
  const spoken = useMemo(() => quietLanguage(lang) as LangCode, [lang])
  const voice = useMemo(() => fareVoice(spoken) as Voice, [spoken])
  const lines = useMemo(() => fareLines(spoken), [spoken])
  const [part, setPart] = useState<Part>('ready')
  const [heard, setHeard] = useState(false)
  const line = useRef<VoiceLineHandle>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const audio = useStudyPlayback<'ravi'>(watch, 'This recording is unavailable. Reconnect and try again.')
  const latin = (spoken === 'od' ? 'or' : spoken) + '-Latn'
  const told = heard || part === 'after'
  const gone = voice.from + HASTY / voice.seconds

  function hear() {
    void audio.play('ravi', 'Ravi', async signal => ({
      bytes: await readLessonClip(lines.driver, signal),
      onTime(time: number) {
        line.current?.at(time)
        const at = time / voice.seconds
        const next: Part = at < voice.from ? 'before' : at < voice.to ? 'quiet' : 'after'
        mood.current = next === 'quiet' ? .94 : null
        if (clock.current && next === 'quiet') clock.current.textContent = (time - voice.from * voice.seconds).toFixed(2)
        setPart(old => old === next ? old : next)
      },
      onEnd: () => setHeard(true),
      onStop() { line.current?.at(null); mood.current = null; setPart('ready') }
    }))
  }

  return (
    <Stop id="silence" scene="auto" dark={.3} shade={.75} title="He pauses before the price">
      <div className="silence" data-part={part} data-told={told || undefined}>
        <Steady as="div" show={told ? 1 : 0} of={[lines.opening.roman, lines.full.roman].map((words, i) => (
          <p key={i} className="spoken-line" lang={latin}>{words}</p>
        ))} />
        <Steady as="div" show={told ? 1 : 0} of={[<p key="a">Traffic is heavy.</p>, <p key="b">Traffic is heavy. ₹20 extra, on top of the meter.</p>]} />
        <div className="silence-line">
          <DrawnVoice ref={line} voice={voice} heard={told} unfinished
            label={told ? `Ravi speaks, stays silent for ${voice.pauseMs} milliseconds, then asks for ₹20 more.` : 'Ravi speaks, then goes quiet.'}
            quiet={told ? (voice.pauseMs / 1000).toFixed(2) + ' s of nothing' : 'quiet'} />
          <span className="hasty" data-late={gone > .55 || undefined} style={{ '--gone': gone } as CSSProperties}>
            A hurried app stops listening here
          </span>
          <span className="silence-clock" aria-hidden="true"><span ref={clock}>0.00</span></span>
          <strong className="silence-price">₹20</strong>
        </div>
        <div className="stop-actions">
          <button type="button" className="btn-on-street" onClick={hear}><Hear on={audio.active !== null} play={heard ? 'Hear him again' : 'Hear Ravi'} /></button>
          <a className="word-on-street" href={'./?scene=fare&speak=' + spoken}>Answer him yourself</a>
        </div>
        <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
      </div>
    </Stop>
  )
}
