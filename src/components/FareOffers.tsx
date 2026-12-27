import { Shelf } from './Shelf'
import { useLayoutEffect, useRef, useState } from 'react'
import { compareFares, fareRound, meterReadings } from '../fare-offers.js'
import { farePrice, priceClip } from '../fare-price.js'
import { languages } from '../languages.js'
import { getLesson } from '../lesson.js'
import { clipFileFor } from '../pocket-packs.js'
import { guidesFor } from '../scene-hints'
import { CinematicStage } from '../stage/CinematicStage'
import type { HintLangCode, LangCode } from '../types/gullylingo'
import { readLessonClip } from './pocketOffline'
import { useStudyPlayback, type StopWatch } from './useStudyPlayback'

interface Props {
  lang: LangCode
  hints: HintLangCode
  watch: StopWatch
}

const labels = ['A', 'B'] as const
type Label = typeof labels[number]
type Track = Label | `price-${Label}`
type Pick = Label | 'same'
const tag = (lang: string) => lang === 'od' ? 'or' : lang
const summary = ({ winner, saving }: ReturnType<typeof compareFares>) => winner === 'same'
  ? 'Both cost ₹150.' : 'Offer ' + winner + ' costs ₹' + saving + ' less.'

function emphasize(text: string, phrase: string) {
  const start = text.indexOf(phrase)
  if (start < 0) return text
  return <>{text.slice(0, start)}<strong>{phrase}</strong>{text.slice(start + phrase.length)}</>
}

export function FareOffers({ lang, hints, watch }: Props) {
  const [round, setRound] = useState(() => fareRound())
  const [heard, setHeard] = useState<Label[]>([])
  const [reading, setReading] = useState(false)
  const [pick, setPick] = useState<Pick | null>(null)
  const [meter, setMeter] = useState<number>(round.meter)
  const heading = useRef<HTMLHeadingElement>(null)
  const choices = useRef<HTMLDivElement>(null)
  const written = useRef<HTMLDivElement>(null)
  const previous = useRef({ pick, reading })
  const recordings = useRef(new Map<string, ArrayBuffer>())
  const audio = useStudyPlayback<Track>(watch, 'This offer is unavailable. Read both lines or try again when connected.')
  const rows = getLesson(lang, 'auto')
  const help = hints === lang ? 'en' : hints
  const ready = reading || heard.length === 2
  const original = compareFares(round.steps, round.meter)
  const current = compareFares(round.steps, meter)
  const description = pick === 'same' ? 'the same price' : 'offer ' + pick

  function play(key: Label, step: number, phrase = false) {
    const track: Track = phrase ? `price-${key}` : key
    void audio.play(track, (phrase ? 'price in offer ' : 'offer ') + key, async signal => {
      const path = clipFileFor('auto', lang, step, 'line-street')
      const bytes = recordings.current.get(path) ?? await readLessonClip(path, signal)
      recordings.current.set(path, bytes)
      if (phrase) return { bytes: priceClip(bytes, farePrice(lang, step)) }
      return { bytes, onEnd: () => setHeard(before => before.includes(key) ? before : [...before, key]) }
    })
  }

  function choose(answer: Pick) {
    audio.stop()
    setPick(answer)
  }

  function restart() {
    audio.stop()
    const next = fareRound()
    setRound(next)
    setMeter(next.meter)
    setPick(null)
    setHeard([])
    setReading(false)
  }

  useLayoutEffect(() => {
    const last = previous.current
    previous.current = { pick, reading }
    // Only direct user actions move focus. Finishing a recording must not steal it.
    if (last.pick !== pick) {
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'nearest' })
    } else if (reading && !last.reading) {
      written.current?.focus({ preventScroll: true })
      written.current?.scrollIntoView({ block: 'start' })
    }
  }, [pick, reading])

  useLayoutEffect(() => {
    if (!reading && heard.length === 2 && !pick && choices.current?.parentElement?.contains(document.activeElement)) {
      choices.current.scrollIntoView({ block: 'nearest' })
    }
  }, [heard, reading, pick])

  return (
    <section id="fareOffers" className="street-round" aria-labelledby="offerQuestion">
      <CinematicStage sceneId="auto" stageVariant="lab" step={1}
        showSubtitle={false} isPlayingAudio={!!audio.active} animState={audio.active ? 'speaking' : 'idle'}
        headerOverlay={<div className="order-caption"><div>
          <p>Meter ₹{meter}</p>
          <p>Ravi · To Indiranagar</p>
        </div></div>} />
      <div className="order-sheet">
        <div className="order-brief">
          <p className="order-source">{languages[lang][0]} · Auto ride</p>
          <h1 id="offerQuestion" tabIndex={-1} ref={heading}>
            {pick ? pick === original.winner ? 'You got it.' : 'Check the fare.' : 'Which offer costs less?'}
          </h1>
          {pick ? <p id="offerResult">You chose {description}. With ₹{round.meter} on the meter, {original.winner === 'same'
            ? 'both cost ₹150.' : <>offer {original.winner} costs <strong>₹{original.saving} less</strong>.</>}</p>
            : <p>Hear Ravi’s two prices for the same ride. Imagine the meter reads <strong>₹{round.meter}</strong>.</p>}
        </div>
        <div className="order-work">
          {pick && <div className="fare-math turn-timer">
            <p>Change the meter reading to see where the prices meet.</p>
            <label>Meter reading
              <select aria-label="Meter reading" value={meter} onChange={e => setMeter(Number(e.target.value))}>
                {meterReadings.map(amount => <option key={amount} value={amount}>₹{amount}</option>)}
              </select>
            </label>
            <div id="offerTotals" aria-live="polite" aria-atomic="true">
              {round.steps.map((step, i) => <p key={step}>{labels[i]} · {step === 0 ? '₹150 flat'
                : <>₹{meter} + ₹20 = ₹{current.totals[i]}</>}</p>)}
              <p><strong>{summary(current)}</strong></p>
            </div>
          </div>}
          {pick && <a className="btn-primary-arch" onClick={audio.stop}
            href={'./?scene=turn&check=deal&speak=' + lang + '&hints=' + hints + '&meter=' + meter}>
            Hear how the ride ends
          </a>}
          <div className="order-choices offer-plays">
            {labels.map((key, i) => <button key={key} type="button" className="btn-secondary-arch"
              aria-pressed={audio.active === key} onClick={() => play(key, round.steps[i])}>
              {audio.active === key ? 'Stop ' : heard.includes(key) ? 'Replay ' : 'Play '}{key}
            </button>)}
          </div>
          {audio.failed && !audio.failed.startsWith('price-') && <p role="alert">{audio.message}</p>}
          {!audio.failed && <span className="visually-hidden" role="status">
            {audio.message || (!pick && ready ? 'Both offers are ready. Choose the lower fare.' : '')}
          </span>}
          {(pick || reading) && <div id="offerLines" ref={written} tabIndex={-1} role="group" aria-label="Ravi’s two offers">
            {round.steps.map((step, i) => {
              const key = labels[i]
              const track = `price-${key}`
              const active = audio.active === track
              const cue = pick && farePrice(lang, step)
              const { line, latin } = rows[step]
              return <div key={step} className="fare-reply">
                <div className="order-actions">
                  <h2>Offer {key}</h2>
                  {cue && <button type="button" className="order-text-button" aria-pressed={active}
                    onClick={() => play(key, step, true)}>
                    {active ? 'Stop ' : 'Hear '}{step === 0 ? '₹150' : '₹20'}
                  </button>}
                </div>
                {audio.failed === track && <div role="alert">{audio.message}</div>}
                <p lang={tag(lang) + '-Latn'}>{cue ? emphasize(latin, cue.latin) : latin}</p>
                <p lang={tag(lang)}>{cue ? emphasize(line, cue.native) : line}</p>
                {pick && <p lang={tag(help)}>{guidesFor('auto', help, step).meaning}</p>}
              </div>
            })}
          </div>}
          {!pick && ready && <div id="offerPicks" ref={choices} className="order-choices" role="group" aria-labelledby="offerQuestion">
            {labels.map(key => <button key={key} type="button" className="btn-secondary-arch" onClick={() => choose(key)}>Offer {key}</button>)}
            <button type="button" className="btn-secondary-arch" onClick={() => choose('same')}>Same price</button>
          </div>}
          {pick ? <button type="button" className="order-text-button" onClick={restart}>Try again</button>
            : !reading && <button type="button" className="order-text-button" onClick={() => {
              audio.stop()
              setReading(true)
            }}>Read both</button>}
        </div>
        <div className="order-more">
          <a className="text-tool" href={'./?scene=turn&speak=' + lang + '&hints=' + hints}>Time your reply</a>
        </div>
        <Shelf object="meter" fare={meter} title={'The meter reads ₹' + meter} />
      </div>
    </section>
  )
}
