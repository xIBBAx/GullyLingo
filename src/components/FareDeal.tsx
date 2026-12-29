import { Shelf } from './Shelf'
import { useLayoutEffect, useRef, useState } from 'react'
import { closingAudio, dealAudio, dealLines, dealResult } from '../fare-deal.js'
import { meterReadings } from '../fare-offers.js'
import { languages } from '../languages.js'
import { clipFileFor } from '../pocket-packs.js'
import { CinematicStage } from '../stage/CinematicStage'
import type { HintLangCode, LangCode } from '../types/gullylingo'
import { readLessonClip, readRefusal } from './pocketOffline'
import { useStudyPlayback, type StopWatch } from './useStudyPlayback'

interface Props {
  lang: LangCode
  hints: HintLangCode
  watch: StopWatch
}

type Ending = 'yes' | 'no'
type Track = 'full' | 'ending' | 'other'
const answers = { meter: 'Meter only', extra: 'Meter + ₹20', none: 'No deal' }
type Answer = keyof typeof answers

function readingFromOffer() {
  const value = typeof location === 'undefined' ? 0 : Number(new URLSearchParams(location.search).get('meter'))
  return meterReadings.includes(value) ? value : 120
}

export function FareDeal({ lang, hints, watch }: Props) {
  const [meter] = useState(readingFromOffer)
  const [ending, setEnding] = useState<Ending>(() => Math.random() < .5 ? 'yes' : 'no')
  const [heard, setHeard] = useState(false)
  const [reading, setReading] = useState(false)
  const [pick, setPick] = useState<Answer | null>(null)
  const [speaker, setSpeaker] = useState(-1)
  const [alternate, setAlternate] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const script = useRef<HTMLDivElement>(null)
  const options = useRef<HTMLDivElement>(null)
  const previous = useRef({ pick, reading })
  const audio = useStudyPlayback<Track>(watch, 'This recording is unavailable. Read the conversation or try again when connected.')
  const { turns, tag } = dealLines(lang, ending)
  const help = hints !== 'en' && hints !== lang ? dealLines(hints, ending) : null
  const result = pick && dealResult(ending, pick, meter)
  const driver = speaker === 0 || speaker === 2
  const activeSpeaker = turns[speaker]?.speaker
  const showText = reading || !!pick

  function play(track: Track, which = ending) {
    void audio.play(track, track === 'full' ? 'the conversation' : 'the last line', async signal => {
      const line = (name: string) => readLessonClip(clipFileFor('auto', lang, 1, name), signal)
      const end = which === 'yes' ? line('response-street') : readRefusal(lang, signal)
      const events = { onStop: () => setSpeaker(-1), onEnd: () => setHeard(true) }
      if (track !== 'full') {
        const last = closingAudio(lang, which, await end)
        return { ...events, bytes: last.bytes, onTime: (t: number) => setSpeaker(t < last.lastSound ? 2 : -1) }
      }
      const [first, middle, last] = await Promise.all([line('line-street'), line('model-clear'), end])
      const take = dealAudio(first, middle, closingAudio(lang, which, last))
      return { ...events, bytes: take.bytes, onTime: (t: number) => {
        setSpeaker(t < take.openingEnd ? 0 : t < take.passengerAt ? -1 : t < take.passengerEnd ? 1
          : t < take.driverAt ? -1 : t < take.lastSound ? 2 : -1)
      } }
    })
  }

  function otherEnding() {
    const next = ending === 'yes' ? 'no' : 'yes'
    audio.stop()
    setEnding(next)
    setPick(null)
    setHeard(false)
    setAlternate(true)
    if (!reading) play('other', next)
  }

  useLayoutEffect(() => {
    const last = previous.current
    previous.current = { pick, reading }
    const target = pick !== last.pick ? heading.current : reading && !last.reading ? script.current : null
    if (target) {
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: target === script.current ? 'start' : 'nearest' })
    }
  }, [pick, reading])

  useLayoutEffect(() => {
    if (!heard || pick || reading || !options.current) return
    // Keep all three answers together on small screens, without moving focus
    // or pulling a reader back after they leave the controls.
    const active = document.activeElement
    if (active === heading.current || options.current.parentElement?.contains(active)) {
      options.current.scrollIntoView({ block: 'nearest' })
    }
  }, [heard, pick, reading])

  return (
    <section id="fareDeal" className="street-round" aria-labelledby="dealTitle">
      <CinematicStage sceneId="auto" view="ride"
        showSubtitle={false} isPlayingAudio={driver} animState={driver ? 'speaking' : 'idle'}
        headerOverlay={<div className="order-caption" data-clear="14"><div>
          <p>{activeSpeaker ?? 'Auto stand'}</p>
          <p>To Indiranagar, meter ₹{meter}</p>
        </div></div>} />
      <div className="order-sheet" data-clear="14">
        <div className="order-brief">
          <p className="order-source">{languages[lang][0]} on an auto ride</p>
          <h1 id="dealTitle" tabIndex={-1} ref={heading}>
            {result ? result.agreed === null ? 'No deal.' : 'Meter only.' : 'What did they agree on?'}
          </h1>
          {result ? <p id="dealResult">
            <strong>{result.correct ? 'That’s right.' : 'Listen for the last line.'}</strong>{' '}
            {result.agreed === null ? 'Ravi tells the passenger to find another auto. They never settle on a fare.'
              : <>Ravi drops the extra ₹20. With ₹{meter} on the meter, the passenger pays ₹{result.agreed}.</>}
          </p> : <p>{alternate ? 'Only Ravi’s last line changes.' : 'Listen for Ravi’s reply to the passenger.'}</p>}
        </div>
        <div className="order-work">
          {result && <button type="button" className="btn-primary-arch" onClick={otherEnding}>
            {reading ? 'Read' : 'Hear'} the other ending
          </button>}
          <div className="order-choices offer-plays">
            <button type="button" aria-pressed={audio.active === 'full'} className="btn-secondary-arch"
              onClick={() => play('full')}>
              {audio.active === 'full' ? 'Stop audio' : heard ? 'Replay conversation' : 'Play conversation'}
            </button>
            {(pick || alternate || heard) && <button type="button" className="btn-secondary-arch"
              aria-pressed={audio.active === 'ending' || audio.active === 'other'} onClick={() => play(audio.active === 'other' ? 'other' : 'ending')}>
              {audio.active === 'ending' || audio.active === 'other' ? 'Stop last line' : 'Replay last line'}
            </button>}
          </div>
          {audio.failed ? <p role="alert">{audio.message}</p> : <span className="visually-hidden" role="status">
            {audio.message || (!pick && (heard || reading) ? 'Choose the final agreement.' : '')}
          </span>}
          {showText && <div id="dealLines" ref={script} role="group" aria-label="Conversation at the auto stand" tabIndex={-1}>
            {turns.map((turn, i) => <div key={i} className="fare-reply" data-cue={speaker === i ? 'turn' : undefined}>
              <h2>{turn.speaker}</h2>
              <p lang={tag + '-Latn'}>{turn.roman}</p>
              <p lang={tag}>{turn.text}</p>
              {pick && <p lang={help?.tag ?? 'en'}>{help?.turns[i].text ?? turn.gloss}</p>}
            </div>)}
          </div>}
          {!pick && (heard || reading) && <div id="dealOptions" ref={options} className="order-choices" role="group" aria-labelledby="dealTitle">
            {(Object.keys(answers) as Answer[]).map(key => <button key={key} type="button" className="btn-secondary-arch"
              onClick={() => { audio.stop(); setPick(key) }}>{answers[key]}</button>)}
          </div>}
          {!showText && <button type="button" className="order-text-button" onClick={() => { audio.stop(); setReading(true) }}>
            Read conversation
          </button>}
        </div>
        <div className="order-more">
          <a className="text-tool" href={'./?scene=turn&check=offers&speak=' + lang + '&hints=' + hints}>Compare two offers</a>
        </div>
        <Shelf object="meter" fare={meter} title={'The meter reads ₹' + meter} />
      </div>
    </section>
  )
}
