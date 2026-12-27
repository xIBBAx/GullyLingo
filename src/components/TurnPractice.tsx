import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from '../stage/CinematicStage'
import { fareLines } from '../fare-round.js'
import { getLesson } from '../lesson.js'
import { languages } from '../languages.js'
import { getPocketPack, pocketCityForLanguage } from '../pocket-packs.js'
import { compareTurns, heardFullTurn, listeningTurn, markTurn, renderTurn, turnSeconds } from '../turn-audio.js'
import { timerOutcomes, cutoffCeiling } from '../turn-cutoff.js'
import pairs from '../turn-cutoff.json'
import { readLessonClip } from './pocketOffline'
import { useStudyPlayback, type StopWatch } from './useStudyPlayback'
import { revealDetails } from './revealDetails'
import { SpeakerIcon } from './SpeakerIcon'
import { TurnRecording } from './TurnRecording'
import { FareOffers } from './FareOffers'
import { FareDeal } from './FareDeal'
import type { HintLangCode, LangCode } from '../types/gullylingo'
import '../styles/turn.css'

interface Props {
  lang: LangCode
  hints: HintLangCode
  watch: StopWatch
}

type Track = 'request' | 'mark' | 'chosen' | 'other' | 'comparison'
type Position = ReturnType<typeof markTurn>
type Choice = Position | 'pause' | 'after'
type View = 'listen' | 'read' | 'review'
const tag = (lang: string) => lang === 'od' ? 'or' : lang
const pairsList = Object.values(pairs)
const limit = cutoffCeiling(pairsList).maxSeparated
const timingChoices = [100, 180, 250, 300, 350, 500]
const guidance = {
  listen: 'Tap to listen. Tap again when you’d reply, then hear it back.',
  playing: 'Ravi is speaking. Tap when you’d reply.',
  marked: 'Turn marked. Listen for the rest of Ravi’s line.',
  waiting: 'Ravi has finished. Try a short pause before your reply.'
}

function TimerComparison() {
  const [delay, setDelay] = useState(350)
  const counts = timerOutcomes(pairsList, delay)
  return (
    <details className="repair-details turn-timer" onToggle={revealDetails}>
      <summary>Can a timer find your turn?</summary>
      <p>Try a silence timer on {pairsList.length} Pocket exchanges. This separate test leaves your replay unchanged.</p>
      <label>Wait for
        <select value={delay} onChange={e => setDelay(Number(e.target.value))}>
          {timingChoices.map(ms => <option key={ms} value={ms}>{ms} ms</option>)}
        </select>
      </label>
      <dl aria-live="polite" aria-atomic="true">
        <div><dt>Starts inside the first line</dt><dd>{counts.early}</dd></div>
        <div><dt>Starts between speakers</dt><dd>{counts.atTurn}</dd></div>
        <div><dt>Finds neither pause</dt><dd>{counts.neither}</dd></div>
      </dl>
      <p>Try 180 ms. It finds the turn without interrupting in {limit} of {pairsList.length} pairs. No fixed duration does better here.</p>
      <p>We left 350 ms between measured voices. Faint sound fills part of that gap. This timer counts only samples that are exactly zero.</p>
      <p>Inside a line we count pauses with at least 0.2 seconds of measured sound on each side. These results describe the recordings.</p>
      <a className="text-tool" href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/TURN_CUTOFF.md" target="_blank" rel="noreferrer">See how we counted</a>
    </details>
  )
}

function feedback(choice: Choice) {
  if (choice === 'pause') return ['The price comes later.', 'An answer in the pause can cover the price. Listen for what you miss.']
  if (choice === 'after') return ['You waited for the fare.', 'Hear the reply with a short pause after the price.']
  if (choice.phase === 'edge') return ['Right at the end.', 'Your tap fell within a fraction of a second of Ravi’s last sound.']
  const time = (Math.abs(choice.offsetMs) / 1000).toFixed(1) + ' s'
  if (choice.phase === 'after') return ['You waited for the fare.', 'You marked your turn about ' + time + ' after Ravi finished.']
  return [
    choice.phase === 'opening' ? 'The price was still to come.' : 'Ravi was still speaking.',
    'You marked your turn about ' + time + ' before the end of his line.'
  ]
}

export function TurnPractice(props: Props) {
  const check = typeof location !== 'undefined' && new URLSearchParams(location.search).get('check')
  if (check === 'deal') return <FareDeal {...props} />
  return check === 'offers' ? <FareOffers {...props} /> : <TimingPractice {...props} />
}

function TimingPractice({ lang, hints, watch }: Props) {
  const lines = useMemo(() => fareLines(lang), [lang])
  const known = hints !== 'en' && hints !== lang
  const familiar = useMemo(() => known ? fareLines(hints) : null, [hints, known])
  const opening = getLesson(lang, 'auto')[0]
  const [view, setView] = useState<View>('listen')
  const [choice, setChoice] = useState<Choice>('pause')
  const [playing, setPlaying] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [marked, setMarked] = useState(false)
  const [voice, setVoice] = useState<'example' | 'checking' | 'missing' | 'personal'>('example')
  const personal = voice === 'personal'
  const canRecord = typeof OfflineAudioContext !== 'undefined' && typeof MediaRecorder !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia
  const voiceButton = useRef<HTMLButtonElement>(null)
  const [voicing, setVoicing] = useState(false)
  const [second, setSecond] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const work = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const replayButton = useRef<HTMLButtonElement>(null)
  const comparisonStop = useRef<HTMLButtonElement>(null)
  const restoreReplayFocus = useRef(false)
  const error = useRef<HTMLParagraphElement>(null)
  const previous = useRef<View>(view)
  const timing = useRef<ReturnType<typeof listeningTurn>['timing'] | null>(null)
  const tapped = useRef<Position | null>(null)
  const clips = useRef(new Map<string, ArrayBuffer>())
  const audio = useStudyPlayback<Track>(watch, 'The recording is unavailable. Read the lines or try again when connected.')
  const marking = audio.active === 'mark'
  const comparing = audio.active === 'comparison'
  const review = view === 'review'
  const native = tag(lang)
  const otherTag = known ? tag(hints) : 'en'
  const city = getPocketPack(pocketCityForLanguage(lang)).city
  const [title, detail] = feedback(choice)
  const early = choice === 'pause' || (typeof choice !== 'string' && (choice.phase === 'opening' || choice.phase === 'price'))
  const point = typeof choice === 'string' ? choice : choice.frame
  const alternate = early ? 'after' : 'pause'
  const header = review
    ? { roman: lines.full.roman, text: lines.full.text, hint: familiar?.full.text ?? 'Traffic is heavy. Pay ₹20 extra on the meter.' }
    : { roman: opening.phonetic, text: opening.model, hint: known ? getLesson(hints, 'auto')[0].model : 'Please go by the meter.' }

  async function read(path: string, signal: AbortSignal) {
    const saved = clips.current.get(path)
    if (saved) return saved
    const bytes = await readLessonClip(path, signal)
    if (!signal.aborted) clips.current.set(path, bytes)
    return bytes
  }

  function move(next: View, selection?: Choice) {
    audio.stop()
    setVoice('example')
    setWaiting(false)
    setMarked(false)
    tapped.current = null
    timing.current = null
    if (selection !== undefined) setChoice(selection)
    setView(next)
  }

  // A written answer can reach review offline without ever playing Ravi.
  // Verify the driver before offering a microphone the learner cannot use.
  useLayoutEffect(() => {
    if (voice !== 'checking') return
    const request = new AbortController()
    const cancel = () => {
      request.abort()
      setVoice('example')
    }
    const hide = () => { if (document.hidden) cancel() }
    document.addEventListener('visibilitychange', hide)
    const detach = watch(cancel)
    const timer = window.setTimeout(() => {
      request.abort()
      setVoice('missing')
    }, 10000)
    void readLessonClip(lines.driver, request.signal).then(bytes => {
      if (request.signal.aborted) return
      clips.current.set(lines.driver, bytes)
      setVoice('personal')
    }).catch(() => {
      if (!request.signal.aborted) setVoice('missing')
    })
    return () => {
      request.abort()
      window.clearTimeout(timer)
      detach()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [voice, lines.driver, watch])

  useLayoutEffect(() => {
    if (previous.current === view) {
      // On short phones the first action row can start just below the fold.
      // Wait for the tab's scroll reset. Never move past the opening artwork.
      const frame = requestAnimationFrame(() => {
        if (scrollY > 0 || innerHeight > 660 || innerWidth > 820) return
        const box = work.current?.getBoundingClientRect()
        const title = heading.current?.getBoundingClientRect()
        const nav = document.querySelector('.mobile-nav-strip')?.getBoundingClientRect()
        if (!box || !title || !nav?.height || box.bottom <= innerHeight) return
        const by = Math.max(box.bottom + 4 - innerHeight, nav.top)
        if (by <= nav.bottom && title.top > by) window.scrollBy({ top: by, behavior: 'instant' })
      })
      return () => cancelAnimationFrame(frame)
    }
    previous.current = view
    const title = heading.current
    if (!title) return
    title.focus({ preventScroll: true })
    title.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    // Keep the result and the controls together on short screens. If the
    // translation or enlarged type needs more room, keep the heading visible.
    const targets = view === 'review'
      ? [work.current?.querySelector<HTMLElement>(':scope > .order-actions'), voiceButton.current, replayButton.current?.parentElement]
      : [work.current]
    const top = title.getBoundingClientRect().top
    const target = targets.find(el => el && el.getBoundingClientRect().bottom - top <= innerHeight - 16)
    target?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [view])

  useLayoutEffect(() => {
    if (!comparing && restoreReplayFocus.current) {
      restoreReplayFocus.current = false
      replayButton.current?.focus({ preventScroll: true })
    }
    if (audio.failed || voice === 'missing') error.current?.scrollIntoView({ block: 'nearest' })
    if (marking) button.current?.scrollIntoView({ block: 'nearest' })
  }, [audio.failed, marking, comparing, voice])

  function voiceClock(cutoff: number) {
    let last: boolean | undefined
    return (seconds: number) => {
      const next = seconds < cutoff
      if (last !== next) setVoicing(next)
      last = next
    }
  }

  function begin() {
    setWaiting(false)
    setMarked(false)
    setPlaying(false)
    tapped.current = null
    void audio.play('mark', 'Ravi’s line', async signal => {
      const driver = await read(lines.driver, signal)
      const { bytes, timing: bounds } = listeningTurn(driver, lang)
      if (!signal.aborted) timing.current = bounds
      const end = turnSeconds(bounds.end)
      const update = voiceClock(end)
      let started = false
      return {
        bytes,
        onTime: seconds => {
          if (!started) {
            setPlaying(true)
            started = true
          }
          update(seconds)
          // Whatever the learner marks, let the whole fare play once.
          if (tapped.current && heardFullTurn(bounds, seconds)) move('review', tapped.current)
        },
        onStop: () => {
          setPlaying(false)
          setMarked(false)
          setVoicing(false)
          tapped.current = null
        },
        onEnd: () => {
          if (tapped.current) move('review', tapped.current)
          else setWaiting(true)
        }
      }
    })
  }

  function mark() {
    if (waiting) return move('review', 'after')
    if (!marking) return begin()
    if (!playing) return
    const seconds = audio.position()
    if (seconds === null || !timing.current || tapped.current) return
    const chosen = markTurn(timing.current, Math.min(seconds, turnSeconds(timing.current.length)))
    if (heardFullTurn(timing.current, seconds)) return move('review', chosen)
    tapped.current = chosen
    setMarked(true)
  }

  function listenToLine() {
    if (audio.active) return audio.stop()
    setVoice('example')
    const path = review ? lines.driver : './voices/auto-' + lang + '-0-model-clear.wav'
    void audio.play('request', review ? 'Ravi’s line' : 'your opening line', async signal => ({
      bytes: await read(path, signal)
    }))
  }

  function replay(track: 'chosen' | 'other', position: number | 'pause' | 'after', recording?: ArrayBuffer) {
    if (!recording) setVoice('example')
    void audio.play(track, 'both voices', async signal => {
      const [driver, reply] = await Promise.all([read(lines.driver, signal), recording ?? read(lines.learner, signal)])
      signal.throwIfAborted()
      const mix = renderTurn(driver, reply, lang, position)
      return {
        bytes: mix.bytes, onTime: voiceClock(turnSeconds(mix.questionEnd)),
        onStop: () => {
          if (recording) new Uint8Array(mix.bytes).fill(0)
          setVoicing(false)
        }
      }
    })
  }

  function compare() {
    move('review', 'pause')
    setSecond(false)
    void audio.play('comparison', 'the two timings', async signal => {
      const [driver, reply] = await Promise.all([read(lines.driver, signal), read(lines.learner, signal)])
      const mix = compareTurns(driver, reply, lang)
      let previous = -1
      return {
        bytes: mix.bytes,
        onTime: seconds => {
          const phase = seconds < mix.firstEnd ? 0 : seconds < mix.next ? 1 : seconds < mix.secondEnd ? 2 : 3
          if (phase === previous) return
          previous = phase
          setVoicing(phase === 0 || phase === 2)
          setSecond(phase >= 2)
        },
        onStop: () => {
          restoreReplayFocus.current = comparisonStop.current === document.activeElement
          setVoicing(false)
        }
      }
    })
  }

  const reading = view === 'read'
  const inTurn = marking || waiting
  const action = marked ? 'Turn marked' : waiting ? 'Use a short pause' : playing ? 'Answer now' : marking ? 'Opening audio…' : 'Listen to Ravi'
  const primaryReplay = point === 'pause' ? 'Play in the pause' : point === 'after' ? 'Play after the fare' : 'Play my timing'
  const otherReplay = early ? 'Play after the fare' : 'Play in the pause'
  function replayButtons(recording?: ArrayBuffer) {
    return <div className="order-choices">
      <button ref={replayButton} type="button" aria-pressed={audio.active === 'chosen'} className="btn-secondary-arch"
        onClick={() => replay('chosen', point, recording)}>{audio.active === 'chosen' ? 'Stop playback' : primaryReplay}</button>
      <button type="button" aria-pressed={audio.active === 'other'} className="btn-secondary-arch"
        onClick={() => replay('other', alternate, recording)}>{audio.active === 'other' ? 'Stop playback' : otherReplay}</button>
    </div>
  }
  const explaining = waiting ? guidance.waiting : marked ? guidance.marked : playing ? guidance.playing : guidance.listen

  function writtenLine(part: 'opening' | 'clause') {
    const first = part === 'opening'
    return (
      <div className="turn-line">
        <p lang={native + '-Latn'}>{lines[part].roman}</p>
        <p lang={native}>{lines[part].text}</p>
        <p lang={otherTag}>{familiar?.[part].text ?? (first ? 'Traffic is heavy.' : 'Pay ₹20 extra on the meter.')}</p>
        <button type="button" className="order-text-button" onClick={() => move('review', first ? 'pause' : 'after')}>
          {first ? 'Answer in this pause' : 'Answer after this line'}
        </button>
      </div>
    )
  }

  return (
    <section className="street-round" id="turnPractice" aria-labelledby="turnTitle" data-view={view}>
      <CinematicStage sceneId="auto" stageVariant="lab" step={1}
        showSubtitle={false} isPlayingAudio={Boolean(audio.active)}
        animState={voicing || (audio.active === 'request' && review) ? 'speaking' : 'idle'}
        headerOverlay={
          <div className="order-caption">
            <button type="button" aria-label={audio.active ? 'Stop audio' : review ? 'Hear Ravi’s full line' : 'Hear your opening line'}
              disabled={personal && !audio.active}
              onClick={listenToLine}><SpeakerIcon playing={Boolean(audio.active)} /></button>
            <div>
              <p lang={native + '-Latn'}>{header.roman}</p>
              <p lang={native}>{header.text}</p>
              <p><strong>{review ? 'Ravi' : 'Your request'}</strong> <span lang={otherTag}>{header.hint}</span></p>
            </div>
          </div>
        } />
      <div className="order-sheet">
        <div className="order-brief">
          <p className="order-source">{languages[lang][0]} · {city}</p>
          <h1 id="turnTitle" tabIndex={-1} ref={heading}>{review ? title : 'When would you reply?'}</h1>
          {review ? <p>{detail} Ravi asks for <strong>₹20 extra</strong>.</p>
            : reading ? <p>Ravi pauses between these two lines. Choose where you’d start speaking.</p>
              : <div className="turn-prompt">
                {Object.values(guidance).map(text => <p key={text} aria-hidden="true">{text}</p>)}
                <p aria-live="polite">{explaining}</p>
              </div>}
        </div>
        <div className="order-work" ref={work}>
          {review ? <>
            <div className="fare-reply">
              <h2>Try this reply</h2>
              <p lang={native + '-Latn'}>{lines.reply.roman}</p>
              <p lang={native}>{lines.reply.text}</p>
              <p lang={otherTag}>{familiar?.reply.text ?? 'I’ll pay just the meter fare, or I’ll find another auto.'}</p>
            </div>
            {comparing ? <div className="turn-comparison">
              <p role="status">{second ? '2 of 2 · After the fare' : '1 of 2 · In the pause'}</p>
              <button ref={comparisonStop} type="button" className="btn-primary-arch" onClick={audio.stop}>Stop comparison</button>
            </div> : personal ? <TurnRecording stop={audio.stop} watch={watch} onExit={() => {
              audio.stop()
              setVoice('example')
              requestAnimationFrame(() => voiceButton.current?.focus())
            }}>{replayButtons}</TurnRecording> : replayButtons()}
            <div className="order-actions">
              {canRecord && !personal && !comparing && <button ref={voiceButton} type="button" className="order-text-button"
                onClick={() => {
                  audio.stop()
                  setVoice(voice === 'checking' ? 'example' : clips.current.has(lines.driver) ? 'personal' : 'checking')
                }}>{voice === 'checking' ? 'Cancel audio check' : 'Use my voice'}</button>}
              <button type="button" className="order-text-button" onClick={() => move('listen')}>Try again</button>
              <a className="text-tool" href={'./?scene=fare&speak=' + lang + '&hints=' + hints}>Practise the fare</a>
            </div>
          </> : reading ? <>
            {writtenLine('opening')}
            {writtenLine('clause')}
            <button type="button" className="order-text-button" onClick={() => move('listen')}>Back to listening</button>
          </> : <>
            <button ref={button} type="button" className="btn-primary-arch turn-mark"
              aria-disabled={marked || (marking && !playing)} onClick={mark}>{action}</button>
            <div className="order-actions">
              {inTurn ? <button type="button" className="order-text-button" onClick={() => move('listen')}>
                {waiting ? 'Start again' : 'Stop listening'}
              </button> : <button type="button" className="order-text-button" onClick={compare}>Hear both timings</button>}
              <button type="button" className="order-text-button" onClick={() => move('read')}>Read instead</button>
            </div>
          </>}
          {voice === 'missing' ? <p ref={error} role="alert">Ravi’s audio is unavailable. Reconnect and try again, or save the {city} pack for offline practice.</p>
            : voice === 'checking' ? <p role="status">Checking Ravi’s audio…</p>
            : audio.failed ? <p ref={error} role="alert">{audio.message}</p>
            : !comparing && <span className="visually-hidden" role="status">{audio.message}</span>}
        </div>
        {review && <div className="order-more">
          <p>Ravi pauses for <strong>{lines.pauseMs} ms</strong> after “{lines.opening.roman.slice(0, -1)}”. The price comes next.</p>
          <div className="order-actions">
            <a className="text-tool" href={'./?scene=turn&check=offers&speak=' + lang + '&hints=' + hints}>Compare two fares</a>
            {lang === 'mr' && <a className="text-tool" href="./watch/turn/">Watch the two replies in 29 seconds</a>}
          </div>
          <TimerComparison />
        </div>}
      </div>
    </section>
  )
}
