import { readLessonClip as clip } from './pocketOffline'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getPocketPack } from '../pocket-packs.js'
import { practiceExchange } from '../study-audio.js'
import { guidesFor } from '../scene-hints'
import { reviewRound } from '../listen-first.js'
import { ListeningQuestion, type Meaning } from './ListeningQuestion'
import type { HintLangCode, SceneId } from '../types/gullylingo'
import '../styles/recall.css'

type Pack = ReturnType<typeof getPocketPack>
type Speaker = 'loading' | 'prompt' | 'turn' | 'example'
type Play = 'round' | 'answer' | 'prompt'
type Attempt = { item: Pack['phrases'][number]; meaning: Meaning | null; again: boolean }
export type RecallScene = { id: SceneId; step: number; speaking: boolean }

interface Props {
  pack: Pack
  primary: boolean
  saving: boolean
  fromHint: boolean
  listenFirst: boolean
  hints: HintLangCode
  onHints: (lang: HintLangCode) => void
  onStage: (scene: RecallScene | null) => void
  onExit: () => void
}

// No microphone, recording, transcript or learner history. Progress lasts only
// until the learner leaves this city, closes the exercise or refreshes.
export function PocketRecall({ pack, primary, fromHint, saving, listenFirst, hints, onHints, onStage, onExit }: Props) {
  const [round, setRound] = useState(() => pack.phrases)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [meaning, setMeaning] = useState<Meaning | null>(null)
  const { matched, remembered, skipped, review } = reviewRound(attempts)
  const result = useRef<HTMLParagraphElement>(null)
  const [position, setPosition] = useState(0)
  const [pause, setPause] = useState(() => {
    const value = new URL(location.href).searchParams.get('gap')
    return value !== null && ['0', '350', '2000', '5000'].includes(value) ? Number(value) : 2000
  })
  const [revealed, setRevealed] = useState(false)
  const [active, setActive] = useState<Play | null>(null)
  const [speaker, setSpeaker] = useState<Speaker | null>(null)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const playbackAnchor = useRef<number | null>(null)
  const leftControls = useRef(false)
  const release = useRef<(() => void) | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)
  const Heading = primary ? 'h1' : 'h2'
  const Goal = primary ? 'h2' : 'h3'
  // Keep the same question and review order when the learner switches
  // languages, but resolve its text and audio against the current selection.
  const turn = round[position]
  const item = turn && pack.phrases.find(p => p.scene === turn.scene && p.step === turn.step)
  const lang = pack.lang === 'od' ? 'or' : pack.lang
  const checking = listenFirst && !meaning
  const explanation = item ? guidesFor(item.scene as SceneId, hints, item.step) : null
  const hintLang = hints === 'od' ? 'or' : hints
  const familiar = fromHint ? item?.hint : null
  const feedback = meaning === 'matched' ? 'That’s right.'
    : meaning === 'missed' ? 'Different meaning. Try again in review.'
      : 'Skipped. Try again in review.'

  useEffect(() => {
    if (!listenFirst && !fromHint) return
    onStage(item ? { id: item.scene as SceneId, step: item.step, speaking: listenFirst && speaker === 'prompt' } : null)
  }, [listenFirst, fromHint, item, speaker, onStage])

  useEffect(() => {
    const el = result.current
    if (!meaning || !el) return
    el.focus({ preventScroll: true })
    // A long translation can wrap below the screen at large text sizes.
    const box = el.getBoundingClientRect()
    const top = Math.max(0, document.querySelector('.mobile-header-shell')?.getBoundingClientRect().bottom ?? 0) + 10
    const overflow = box.bottom + 10 - window.innerHeight
    if (box.top < top || overflow > 0) window.scrollBy(0, Math.min(box.top - top, Math.max(0, overflow)))
  }, [meaning])

  const stop = useCallback(() => {
    release.current?.()
    setActive(null)
    setSpeaker(null)
  }, [])

  useEffect(() => {
    const hide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', stop)
      release.current?.()
    }
  }, [stop])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const el = heading.current
      if (!el) return
      el.focus({ preventScroll: true })
      const box = el.getBoundingClientRect()
      // Short screens use a non-sticky header, which may be entirely above us.
      const sticky = Math.max(0, document.querySelector('.mobile-header-shell')?.getBoundingClientRect().bottom ?? 0)
      const visible = window.innerHeight - sticky
      const height = el.closest('section')?.getBoundingClientRect().height ?? 0
      if (box.top < sticky || box.top + height + 12 > window.innerHeight) {
        const offset = Math.max(0, visible - height - 20)
        window.scrollBy(0, box.top - sticky - 10 - offset)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [position, round])

  // A translated line can be much taller than the prompt. Hold the playback
  // buttons under the same fingertip until playback finishes, even on a short
  // screen. Read the position just before each update so manual scrolling wins.
  function rememberControl() {
    const box = controls.current?.firstElementChild?.getBoundingClientRect()
    // A sliver still visible after scrolling away isn't a usable tap target.
    // Neither the answer nor the end of playback should pull the learner back.
    leftControls.current = !box || box.top < 0 || box.bottom > innerHeight + 1
    playbackAnchor.current = box && !leftControls.current ? box.top : null
  }

  useLayoutEffect(() => {
    const top = playbackAnchor.current
    playbackAnchor.current = null
    if (top === null || (!active && !error)) return
    const button = controls.current?.firstElementChild?.getBoundingClientRect()
    if (!button) return
    const y = error ? Math.min(top, innerHeight - button.height - 10) : top
    if (Math.abs(button.top - y) > .5) window.scrollBy({ top: button.top - y, behavior: 'instant' })
  }, [active, speaker, revealed, error])

  // A long reply can span several lines. Keep the assessment controls in reach
  // if the learner is still viewing this prompt, without pulling them back from elsewhere.
  useEffect(() => {
    if (!revealed || active || error || leftControls.current) return
    const frame = requestAnimationFrame(() => {
      const box = controls.current?.getBoundingClientRect()
      const question = heading.current?.getBoundingClientRect()
      if (!box || !question || question.top < 0 || question.top > innerHeight / 2) return
      const below = box.bottom + 12 - innerHeight
      if (below > 0) window.scrollBy(0, below)
    })
    return () => cancelAnimationFrame(frame)
  }, [revealed, active, error])

  const play = async (kind: Play, onHeard?: () => void) => {
    stop()
    setError('')
    if (active === kind || !item) return
    rememberControl()
    if (kind === 'round') setRevealed(false)
    const audio = player.current ??= new Audio()
    const request = new AbortController()
    const { signal } = request
    let url: string | undefined
    const fail = () => {
      if (signal.aborted) return
      rememberControl()
      stop()
      if (familiar && kind === 'round') {
        setError(`Read the ${pack.hintName} line and choose Show ${pack.langName}. Reconnect to save both voices.`)
      } else {
        setError(navigator.onLine ? 'The audio could not play. Read the prompt or try again.'
          : 'Save this city while online to hear it offline. You can still practise with text.')
      }
    }
    const timer = window.setTimeout(fail, 15000)
    release.current = () => {
      release.current = null
      window.clearTimeout(timer)
      request.abort()
      audio.onended = audio.onerror = audio.ontimeupdate = audio.onplaying = audio.onpause = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      if (url) URL.revokeObjectURL(url)
    }
    setActive(kind)
    setSpeaker('loading')
    try {
      const timed = kind === 'round' && pause > 0
      const [voice, reply] = await Promise.all([
        clip(kind === 'answer' ? item.modelClip : familiar?.clip ?? item.vendorClip, signal),
        timed ? clip(item.modelClip, signal) : null
      ])
      if (signal.aborted) return
      const exchange = reply ? practiceExchange(voice, reply, pause) : null
      url = URL.createObjectURL(new Blob([exchange?.audio ?? voice], { type: 'audio/wav' }))
      audio.src = url
      audio.onerror = fail
      // The sound is one PCM buffer. The player's time only controls the text.
      const showPart = () => {
        if (signal.aborted) return
        rememberControl()
        if (kind === 'answer' || (exchange && audio.currentTime >= exchange.replyAt)) {
          setSpeaker('example')
          setRevealed(true)
        } else setSpeaker(exchange && audio.currentTime >= exchange.questionEnd ? 'turn' : 'prompt')
      }
      audio.onplaying = () => { window.clearTimeout(timer); showPart() }
      audio.onpause = () => {
        if (!signal.aborted && audio.paused && !audio.ended && !audio.error) stop()
      }
      audio.ontimeupdate = showPart
      audio.onended = () => {
        if (signal.aborted) return
        // A crucial word can come after a pause. Only a complete listen
        // unlocks the choices. Reading and skipping remain available.
        if (kind === 'prompt') onHeard?.()
        if (timed) setRevealed(true)
        stop()
      }
      await audio.play()
    } catch { fail() }
  }

  const answer = (choice: Meaning) => {
    if (!checking) return
    stop()
    setError('')
    setMeaning(choice)
  }

  const mark = (again: boolean) => {
    if (!revealed || !item) return
    stop()
    setError('')
    setRevealed(false)
    setAttempts(current => [...current, { item, meaning, again }])
    setMeaning(null)
    setPosition(position + 1)
  }

  const restart = (next: Pack['phrases']) => {
    setAttempts([])
    setMeaning(null)
    setRound(next)
    setPosition(0)
  }

  function guidance() {
    if (speaker === 'loading') return 'Loading audio…'
    if (speaker === 'prompt') return familiar ? `Listen in ${pack.hintName}.` : 'Listen to the prompt.'
    if (speaker === 'turn') return familiar ? `Say it in ${pack.langName}.` : 'Your turn.'
    if (speaker === 'example') return familiar ? `Listen in ${pack.langName}.` : 'Listen to the reply.'
    if (revealed) return 'How did your reply compare?'
    if (!familiar) return 'Practise aloud. No mic needed.'
    return pause ? 'Try it before the example plays.' : 'Reveal the line when you’re ready.'
  }

  const message = <p className="recall-status" role="status" aria-atomic="true">{error || guidance()}</p>
  return (
    <section className="recall" data-paired={fromHint} aria-labelledby="recallHeading">
      <div className="recall-head">
        <Heading id="recallHeading" ref={heading} tabIndex={-1} className="pocket-list-title">
          {fromHint ? pack.hintName + ' to ' + pack.langName : pack.city + ' · ' + pack.langName} · {item ? (position + 1) + ' of ' + round.length : 'Round complete'}
        </Heading>
        <button type="button" onClick={onExit} className="btn-ghost-link" aria-label="Back to phrases"><span className="recall-back">Back to phrases</span><span className="recall-compact">Phrases</span></button>
      </div>
      {!item ? (
        <div className="recall-complete">
          {listenFirst && (
            <p>You matched {matched} of {round.length} meanings.{skipped ? ' Skipped ' + skipped + '.' : ''}</p>
          )}
          <p>You marked {remembered} of {round.length} replies as remembered.</p>
          {review.length > 0 && (
            <p>To revisit · {review.map(p => p.title).join(' · ')}</p>
          )}
          <div className="recall-actions">
            {review.length > 0 &&
              <button type="button" className="btn-primary-arch" onClick={() => restart(review)}>
                Review {review.length} {review.length === 1 ? 'reply' : 'replies'}
              </button>}
            <button type="button" className="btn-secondary-arch" onClick={() => restart(pack.phrases)}>Practise all six</button>
          </div>
        </div>
      ) : checking ? (
        <ListeningQuestion item={item} lang={lang} hints={hints} primary={primary} saving={saving}
          playing={active === 'prompt'} started={speaker === 'prompt'} error={error}
          play={onHeard => play('prompt', onHeard)} onHints={onHints} onAnswer={answer} />
      ) : (
        <>
          {meaning && explanation && (
            <p className="listen-result" role="status" tabIndex={-1} ref={result}>
              <strong>{feedback}</strong>
              <span lang={hintLang}>{explanation.meaning}</span>
            </p>
          )}
          <div className="recall-settings">
            <Goal className="recall-goal" lang={familiar ? hintLang : 'en'}>
              {familiar ? explanation?.goal : item.title}
            </Goal>
            <label>Time to reply
              <select className="pocket-select" value={pause} onChange={e => {
                stop()
                setPause(Number(e.target.value))
                const url = new URL(location.href)
                url.searchParams.set('gap', e.target.value)
                history.replaceState(history.state, '', url)
                setError('')
                setRevealed(false)
              }}>
                <option value="0">Until I’m ready</option>
                <option value="350">0.35 seconds</option>
                <option value="2000">2 seconds</option>
                <option value="5000">5 seconds</option>
              </select>
            </label>
          </div>
          {item.scene === 'pharmacy' && (
            <p>Practice dialogue only. Ask a pharmacist about your medicine.</p>
          )}
          <div className="recall-dialogue">
            <div className="recall-line">
              {familiar ? <>
                <strong>{pack.hintName}</strong>
                <p lang={hintLang}>{familiar.text}</p>
                <p lang={hintLang + '-Latn'}>{familiar.phonetic}</p>
              </> : <>
                <strong>{item.scene === 'chai' ? 'Tea seller' : item.scene === 'auto' ? 'Driver' : 'Pharmacist'}</strong>
                <p lang={lang}>{item.vendorLine}</p>
                <p lang={lang + '-Latn'}>{item.vendorLatin}</p>
                {!listenFirst && <p lang={hintLang}>{hints === 'en' ? item.vendorMeaning : explanation?.meaning}</p>}
              </>}
            </div>
            <div className="recall-line">
              <strong>{familiar ? pack.langName : revealed ? 'One way to reply' : 'Your reply'}</strong>
              {revealed ? <>
                <p lang={lang}>{item.sayNative}</p>
                <p lang={lang + '-Latn'}>{item.sayPhonetic}</p>
                {!familiar && <p lang={item.hint ? hintLang : 'en'}>{item.hint?.text || item.english}</p>}
              </> : familiar ? null : explanation && hints !== 'en'
                  ? <p lang={hintLang}>{explanation.goal}</p>
                  : <p>{pause === 0 ? 'Take your time. Reveal the example when you’re ready.'
                    : pause === 350 ? 'Listen to the exchange with a short pause.'
                      : 'Try to answer before the example plays.'}</p>}
              {familiar && message}
            </div>
          </div>
          {!familiar && message}
          <div className="recall-actions recall-choices" ref={controls}>
            <button type="button" className={revealed ? 'btn-secondary-arch' : 'btn-primary-arch'} onClick={() => play('round')}>
              {active === 'round' ? 'Stop audio' : familiar
                ? pause ? 'Play both' : 'Play ' + pack.hintName
                : pause ? 'Play exchange' : 'Play prompt'}
            </button>
            <button type="button" className="btn-secondary-arch" onClick={() => {
              if (revealed) void play('answer')
              else { stop(); leftControls.current = false; setError(''); setRevealed(true) }
            }}>
              {revealed ? (active === 'answer' ? 'Stop reply' : familiar ? 'Hear ' + pack.langName : 'Hear reply')
                : familiar ? 'Show ' + pack.langName : 'Show reply'}
            </button>
            {revealed && !active && <>
              <button type="button" className="btn-primary-arch" onClick={() => mark(false)}>I remembered</button>
              <button type="button" className="btn-ghost-link" onClick={() => mark(true)}>Review later</button>
            </>}
          </div>
        </>
      )}
    </section>
  )
}
