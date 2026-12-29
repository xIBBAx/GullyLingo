import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { readRecording, useStudyPlayback, type StopWatch } from './useStudyPlayback'
import { CinematicStage } from '../stage/CinematicStage'
import { createPauseTrial } from '../pause-trial.js'
import { languages } from '../languages.js'
import { pocketCityForLanguage } from '../pocket-packs.js'
import '../styles/desk.css'

type Trial = ReturnType<typeof createPauseTrial>
type Round = NonNullable<Trial['current']>
type Reveal = Trial['reveals'][number]
type Choice = Reveal['choice']
type Pair = Awaited<ReturnType<Round['prepare']>>
type Side = 'A' | 'B'
const sides: Side[] = ['A', 'B']
const labels = { A: 'A', B: 'B', same: 'Same', unsure: 'Unsure' } as const
const ms = (n: number) => n.toLocaleString('en-IN') + ' ms'

interface Props {
  headerOverlay?: ReactNode
  watch: StopWatch
  direct: boolean
  back: () => void
  openReport: () => void
}

function usePairAudio(watch: StopWatch) {
  const audio = useStudyPlayback<Side>(watch)
  const pairs = useRef(new Map<string, Pair>())
  const [heard, setHeard] = useState<Side[]>([])

  function play(item: Round | Reveal, side: Side) {
    return audio.play(side, side, async signal => {
      let pair = pairs.current.get(item.id)
      if (!pair && 'urls' in item) {
        const buffers = await Promise.all(item.urls.map(url => readRecording(url, signal)))
        signal.throwIfAborted()
        pair = await item.prepare(buffers)
        signal.throwIfAborted()
        pairs.current.set(item.id, pair)
      }
      if (!pair) throw Error('No audio for this comparison')
      const finish = 'urls' in item ? pair.start(side) : null
      return {
        bytes: pair[side],
        onEnd() {
          if (finish?.()) setHeard(past => past.includes(side) ? past : [...past, side])
        },
        onStop: pair.stop
      }
    })
  }

  function reset(clear = false) {
    audio.stop()
    setHeard([])
    if (clear) pairs.current.clear()
  }
  return { ...audio, play, reset, heard, hasAudio: (id: string) => pairs.current.has(id) }
}

function Script({ item }: { item: Round | Reveal }) {
  return <section className="pause-script" aria-label="Transcript for both versions">
    <h2>At the tea stall</h2>
    <ol>
      {item.transcript.map((line, i) => <li key={i}>
        <strong>{line.speaker}</strong>
        <div>
          <p lang={item.lang}>{line.text}</p>
          <p>{line.meaning}</p>
        </div>
      </li>)}
    </ol>
  </section>
}

function finding(item: Reveal) {
  if (!item.gaps) return 'Pair skipped.'
  const delta = item.gaps.A.beforeMs - item.gaps.B.beforeMs
  return delta ? (delta > 0 ? 'A' : 'B') + ' gave you ' + ms(Math.abs(delta)) + ' longer.'
    : 'The pauses are identical.'
}

// Both strips use the same clock. The customer's part occupies the dark
// middle block. Every value needed to compare the gaps is also in plain text.
function Evidence({ item }: { item: Reveal }) {
  const { spans, gaps, durationMs, choice } = item
  if (!spans || !gaps || choice === 'skip') return <p>You skipped this comparison. No answer was recorded.</p>
  const same = gaps.A.beforeMs === gaps.B.beforeMs
  return <div className="pause-evidence">
    <p>{choice === 'read' ? 'You chose to read the timings.' : 'You chose ' + labels[choice] + '.'}{' '}
      {same ? 'Both versions play the same audio.' : 'One version moves some silence from before your reply to after it.'}
    </p>
    <figure>
      <figcaption>Each version lasts {(durationMs / 1000).toFixed(2)} seconds. The dark block is your line.</figcaption>
      {sides.map(side => <div key={side} className="pause-strip">
        <strong>{side}</strong>
        <div>
          <div className="pause-scale" aria-hidden="true">
            {spans[side].map(([start, end], i) => <span key={i} style={{
              left: (100 * start / durationMs) + '%',
              width: (100 * (end - start) / durationMs) + '%'
            }} />)}
          </div>
          <p><strong>{ms(gaps[side].beforeMs)} before</strong>, {ms(gaps[side].afterMs)} after</p>
        </div>
      </div>)}
    </figure>
  </div>
}

export function PausePractice({ headerOverlay, watch, back, openReport, direct }: Props) {
  const [trial, setTrial] = useState(() => createPauseTrial())
  const [position, setPosition] = useState(0)
  const [shown, setShown] = useState<Reveal | null>(null)
  const audio = usePairAudio(watch)
  const heading = useRef<HTMLHeadingElement>(null)
  const overview = useRef<HTMLTableElement>(null)
  const firstTrial = useRef(trial)
  const round = trial.current
  const finished = !round
  const item = shown ?? round!
  const name = languages[item.lang][0]
  const reviewing = Boolean(shown)
  const ready = audio.heard.length === 2 && !audio.active
  const number = finished ? trial.reveals.indexOf(item as Reveal) + 1 : shown ? position : position + 1
  const hint = ready ? 'Which version gave you more time to answer?'
    : audio.heard.length === 1 ? 'Listen to ' + (audio.heard[0] === 'A' ? 'B' : 'A') + ' to compare.'
      : 'Play both versions to the end, then choose.'

  useLayoutEffect(() => {
    if (!direct || trial !== firstTrial.current || position || shown) heading.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [position, shown, trial, direct])

  function choose(answer: Choice) {
    if (!round || shown) return
    audio.reset()
    if (!round.choose(answer)) return
    setPosition(n => n + 1)
    const result = trial.reveals.find(row => row.id === round.id)
    if (!trial.current || (answer !== 'skip' && (round.warmup || answer === 'read'))) {
      setShown(result ?? null)
    }
  }

  function restart() {
    audio.reset(true)
    setShown(null)
    setPosition(0)
    setTrial(createPauseTrial())
  }

  return (
    <div id="labView" className="desk pause-view" role="tabpanel" aria-labelledby="tab-lab">
      <CinematicStage sceneId="lab" view="pause" leaves animState="idle" showSubtitle={false}
        isPlayingAudio={Boolean(audio.active)} headerOverlay={headerOverlay} />
      <section className="pause-desk" aria-labelledby="pauseHeading">
        <div className="pause-turn" data-clear="14">
          <div className="pause-top">
            <button type="button" className="text-tool" onClick={back}>Voice Lab</button>
            <span>{name}{item.warmup ? ' warm-up' : ''}, {number} of 4</span>
          </div>
          <h1 ref={heading} tabIndex={-1} id="pauseHeading">{shown ? finding(shown) : 'Which reply starts later?'}</h1>
          {shown ? <Evidence item={shown} /> : <p>Listen for the gap between Mohan’s first line and your reply.</p>}
          {(!reviewing || (shown?.choice !== 'skip' && audio.hasAudio(item.id))) && <div className="pause-listen" role="group" aria-label="Listen to both versions">
            {sides.map(side => <button type="button" key={side} className="btn-primary-arch"
              onClick={() => audio.play(item, side)}>
              {audio.active === side ? 'Stop' : reviewing || audio.heard.includes(side) ? 'Replay' : 'Play'} {side}
            </button>)}
          </div>}
          <p role="status" aria-atomic="true" className="pause-status">{audio.message || (!shown ? hint : '')}</p>
          {!shown ? <>
            <div className="pause-choices" role="group" aria-label="Which reply starts later?">
              {(['A', 'B', 'same', 'unsure'] as const).map(answer =>
                <button type="button" key={answer} className="btn-secondary-arch"
                  disabled={!ready} onClick={() => choose(answer)}>{labels[answer]}</button>
              )}
            </div>
            <div className="pause-tools">
              <button type="button" className="text-tool" onClick={() => choose('read')}>Read timings</button>
              <button type="button" className="text-tool" onClick={() => choose('skip')}>Skip pair</button>
            </div>
          </> : <div className="pause-tools">
            {!finished && <button className="btn-primary-arch" type="button" onClick={() => {
              audio.reset()
              setShown(null)
            }}>Next pair</button>}
            {finished && <>
              <button type="button" className="btn-secondary-arch" onClick={restart}>Try again</button>
              <button type="button" className="text-tool" onClick={() => {
                overview.current?.focus({ preventScroll: true })
                overview.current?.scrollIntoView({ block: 'nearest' })
              }}>Review all four</button>
            </>}
            <button className="text-tool" type="button" onClick={openReport}>See the study</button>
          </div>}
        </div>
        <div className="pause-reading" data-clear="14">
          {finished && <table className="pause-summary" tabIndex={-1} ref={overview}>
            <caption>Time before your reply, in milliseconds</caption>
            <thead><tr>
              <th scope="col">Pair</th><th scope="col">A</th><th scope="col">B</th><th scope="col">You</th>
            </tr></thead>
            <tbody>{trial.reveals.map(row => <tr key={row.id}>
              <th scope="row">
                <button type="button" aria-current={item.id === row.id ? 'true' : undefined}
                  onClick={() => {
                    audio.reset()
                    if (item.id === row.id) heading.current?.focus()
                    else setShown(row)
                  }}>{languages[row.lang][0]}</button>
              </th>
              {sides.map(side => <td key={side}>{row.gaps ? row.gaps[side].beforeMs.toLocaleString('en-IN') : '–'}</td>)}
              <td>{row.choice === 'read' ? 'Read' : row.choice === 'skip' ? 'Skipped' : labels[row.choice]}</td>
            </tr>)}</tbody>
          </table>}
          <Script item={item} />
          {!finished ? <p>{item.warmup && !shown ? 'Check this warm-up right away. ' : ''}Compare all four pairs at the end. Choose Read timings to try a pair without sound.</p>
            : <div className="pause-finish">
              <h2>Try the reply yourself</h2>
              <p>Give yourself two seconds, five seconds or as long as you like.</p>
              <a href={'?scene=pocket&city=' + pocketCityForLanguage(item.lang) + '&practice=recall'}>Practise {name} in Pocket</a>
              <a href="?scene=report&amp;study=order">Hear what changes when two voices swap</a>
            </div>}
          <details>
            <summary>How the comparison works</summary>
            <p>Each take uses the same three recordings from Sarvam’s latest TTS model. Moving a stretch of digital silence changes when the reply starts. The opening and closing lines stay in place. Some pairs may be identical.</p>
            <p>Times come from the sound files, rounded to the nearest millisecond. Your choices stay on this page. There is no score.</p>
          </details>
        </div>
      </section>
    </div>
  )
}
