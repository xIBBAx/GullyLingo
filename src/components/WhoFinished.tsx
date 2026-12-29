import { useMemo, useRef, useState } from 'react'
import { Hear } from './Hear'
import { Steady } from './Steady'
import { DrawnVoice, inSeconds, type Voice, type VoiceLineHandle } from './VoiceLine'
import { readLessonClip } from './pocketOffline'
import { readRecording, useStudyPlayback, type StopWatch } from './useStudyPlayback'
import { fareLines } from '../fare-round.js'
import { fareClips } from '../internal-pause.js'
import { studyPath } from '../study-audio.js'
import { MOHAN, quietPair } from '../quiet-voices.js'
import type { LangCode } from '../types/gullylingo'
import '../styles/desk.css'

type Man = 'mohan' | 'ravi'
const NAMES: Record<Man, string> = { mohan: 'Mohan', ravi: 'Ravi' }

/** Voice Lab opens with something to hear. Two men go quiet. Only one is done. */
export function WhoFinished({ lang, watch, onReply }: { lang: LangCode; watch: StopWatch; onReply: () => void }) {
  const pair = useMemo(() => quietPair(lang), [lang])
  const lines = useMemo(() => fareLines(pair.lang), [pair])
  const [choice, setChoice] = useState<Man | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const mohan = useRef<VoiceLineHandle>(null)
  const ravi = useRef<VoiceLineHandle>(null)
  const audio = useStudyPlayback<Man>(watch, 'This recording is unavailable. Reconnect and try again.')
  const answered = choice !== null
  const latin = (pair.lang === 'od' ? 'or' : pair.lang) + '-Latn'

  function hear(man: Man) {
    const head = man === 'mohan' ? mohan : ravi
    void audio.play(man, NAMES[man], async signal => {
      const follow = { onTime: (time: number) => head.current?.at(time), onStop: () => head.current?.at(null) }
      if (man === 'mohan') return { bytes: await readRecording(studyPath(MOHAN.id), signal), ...follow }
      const line = await readLessonClip(lines.driver, signal)
      // Until there is an answer, Ravi stops where a hasty listener would.
      return { bytes: answered ? line : fareClips(line, pair.lang).preview, ...follow }
    })
  }

  function answer(man: Man) {
    audio.stop()
    setChoice(man)
    heading.current?.focus({ preventScroll: true })
  }

  // Every line a voice can show shares one cell, so an answer moves nothing.
  const row = (man: Man, voice: Voice, romanLang: string, said: readonly (readonly [string, string])[]) => (
    <li>
      <Steady as="div" show={answered ? said.length - 1 : 0} of={said.map(([roman, english]) => (
        <p key={roman}><strong>{NAMES[man]}</strong> <span lang={romanLang}>{roman}</span> <span>{english}</span></p>
      ))} />
      <DrawnVoice ref={man === 'mohan' ? mohan : ravi} voice={voice} heard={answered} width={voice.seconds / pair.seconds}
        label={!answered ? NAMES[man] + ' speaks, then goes quiet.' : man === 'mohan'
          ? `Mohan speaks, then the recording stays silent for ${voice.pauseMs} milliseconds.`
          : `Ravi speaks, pauses for ${voice.pauseMs} milliseconds, then asks for ₹20 more.`}
        quiet={answered ? inSeconds(voice.pauseMs) : 'quiet'} price={answered && man === 'ravi' ? '₹20' : undefined} />
      <button type="button" className="order-text-button quiet-hear" onClick={() => hear(man)}>
        <Hear on={audio.active === man} play={'Hear ' + NAMES[man]} />
      </button>
    </li>
  )

  return (
    <section className="quiet-round" data-clear="14" id="whoFinished" aria-labelledby="quietTitle">
      <header>
        <h1 id="quietTitle" ref={heading} tabIndex={-1}>
          <Steady show={choice === null ? 0 : choice === 'mohan' ? 1 : 2}
            of={['Who has finished?', 'Yes. Mohan was done.', 'Ravi wanted ₹20 more.']} />
        </h1>
        <Steady as="div" show={answered ? 1 : 0} of={[
          <p key="ask">Mohan asks about sugar. Ravi mentions the traffic. Both go quiet, but one still has something to say.</p>,
          <p key="told">Mohan left {inSeconds(pair.mohan.pauseMs)} of silence and added nothing. Ravi stopped for {inSeconds(pair.ravi.pauseMs)}, then asked for more. The shorter silence was the one worth waiting for.</p>
        ]} />
      </header>
      <ul className="quiet-voices">
        {row('mohan', pair.mohan, 'hi-Latn', [['Cheeni kitni daaloon?', 'How much sugar?']])}
        {row('ravi', pair.ravi as Voice, latin, [
          [lines.opening.roman, 'Traffic is heavy.'],
          [lines.full.roman, 'Traffic is heavy. ₹20 above the meter.']
        ])}
      </ul>
      <div className="quiet-answer">
        <Steady as="div" show={answered ? 1 : 0} of={[
          <div className="quiet-actions" key="ask" role="group" aria-labelledby="quietTitle">
            <button type="button" className="btn-primary-arch" onClick={() => answer('mohan')}>Mohan</button>
            <button type="button" className="btn-primary-arch" onClick={() => answer('ravi')}>Ravi</button>
          </div>,
          <div className="quiet-actions" key="told">
            <button type="button" className="btn-primary-arch" onClick={() => hear('ravi')}>
              <Hear on={answered && audio.active === 'ravi'} play="Hear all of Ravi" />
            </button>
            <button type="button" className="btn-secondary-arch" onClick={onReply}>Answer him</button>
          </div>
        ]} />
        <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
      </div>
    </section>
  )
}
