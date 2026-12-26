import { useCallback, useEffect, useRef, useState } from 'react'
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
  listenFirst: boolean
  hints: HintLangCode
  onHints: (lang: HintLangCode) => void
  onStage: (scene: RecallScene | null) => void
  onExit: () => void
}

async function clip(url: string, signal: AbortSignal) {
  // The installed service worker serves this exact URL from the saved city.
  const response = await fetch(url, { signal })
  if (response.status !== 200) throw Error('Missing voice')
  return response.arrayBuffer()
}

// No microphone, recording, transcript or learner history. Progress lasts only
// until the learner leaves this city, closes the exercise or refreshes.
export function PocketRecall({ pack, primary, listenFirst, hints, onHints, onStage, onExit }: Props) {
  const [round, setRound] = useState(() => pack.phrases)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [meaning, setMeaning] = useState<Meaning | null>(null)
  const { matched, remembered, skipped, review } = reviewRound(attempts)
  const result = useRef<HTMLParagraphElement>(null)
  const [position, setPosition] = useState(0)
  const [pause, setPause] = useState(2000)
  const [revealed, setRevealed] = useState(false)
  const [active, setActive] = useState<Play | null>(null)
  const [speaker, setSpeaker] = useState<Speaker | null>(null)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const release = useRef<(() => void) | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)
  const Heading = primary ? 'h1' : 'h2'
  const Goal = primary ? 'h2' : 'h3'
  const item = round[position]
  const lang = pack.lang === 'od' ? 'or' : pack.lang
  const checking = listenFirst && !meaning
  const explanation = !item || !listenFirst ? null : guidesFor(item.scene as SceneId, hints, item.step)
  const feedback = meaning === 'matched' ? 'That’s right.'
    : meaning === 'missed' ? 'Different meaning. We’ll keep this question for review.'
      : 'Skipped. We’ll keep this question for review.'

  useEffect(() => {
    if (!listenFirst) return
    onStage(item ? { id: item.scene as SceneId, step: item.step, speaking: speaker === 'prompt' } : null)
  }, [listenFirst, item, speaker, onStage])

  useEffect(() => {
    if (meaning) result.current?.focus()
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
      const sticky = document.querySelector('.mobile-header-shell')?.getBoundingClientRect().bottom ?? 0
      const visible = window.innerHeight - Math.max(0, sticky)
      const height = el.closest('section')?.getBoundingClientRect().height ?? 0
      if (box.top < sticky || box.top + height + 12 > window.innerHeight) {
        const offset = Math.max(0, visible - height - 20)
        window.scrollBy(0, box.top - sticky - 10 - offset)
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [position, round])

  // A long reply can span several lines. Keep the assessment controls in reach
  // if the learner is still viewing this prompt, without pulling them back from elsewhere.
  useEffect(() => {
    if (!revealed) return
    const frame = requestAnimationFrame(() => {
      const box = controls.current?.getBoundingClientRect()
      const question = heading.current?.getBoundingClientRect()
      if (!box || !question || question.top < 0 || question.top > innerHeight / 2) return
      const below = box.bottom + 12 - innerHeight
      if (below > 0) window.scrollBy(0, below)
    })
    return () => cancelAnimationFrame(frame)
  }, [revealed])

  const play = async (kind: Play) => {
    stop()
    setError('')
    if (active === kind || !item) return
    if (kind === 'round') setRevealed(false)
    const audio = player.current ??= new Audio()
    const request = new AbortController()
    const { signal } = request
    let url: string | undefined
    const fail = () => {
      if (signal.aborted) return
      stop()
      setError(navigator.onLine ? 'The audio could not play. Read the prompt or try again.'
        : 'Save this city while online to hear it offline. You can still practise with text.')
    }
    const timer = window.setTimeout(fail, 15000)
    release.current = () => {
      release.current = null
      window.clearTimeout(timer)
      request.abort()
      audio.onended = audio.onerror = audio.ontimeupdate = audio.onplaying = null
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
        clip(kind === 'answer' ? item.modelClip : item.vendorClip, signal),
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
        if (kind === 'answer' || (exchange && audio.currentTime >= exchange.replyAt)) {
          setSpeaker('example')
          setRevealed(true)
        } else setSpeaker(exchange && audio.currentTime >= exchange.questionEnd ? 'turn' : 'prompt')
      }
      audio.onplaying = () => { window.clearTimeout(timer); showPart() }
      audio.ontimeupdate = showPart
      audio.onended = () => {
        if (signal.aborted) return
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

  const cue = speaker === 'loading' ? 'Loading audio…'
    : speaker === 'prompt' ? 'Listen to the prompt.'
      : speaker === 'turn' ? 'Your turn.'
        : speaker === 'example' ? 'Listen to the reply.'
          : revealed ? 'How did your reply compare?'
            : 'Practise aloud. No mic needed.'

  return (
    <section className="recall" aria-labelledby="recallHeading">
      <div className="recall-head">
        <Heading id="recallHeading" ref={heading} tabIndex={-1} className="pocket-list-title">
          {pack.city} · {pack.langName} · {item ? (position + 1) + ' of ' + round.length : 'Round complete'}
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
        <ListeningQuestion item={item} lang={lang} hints={hints} primary={primary}
          playing={active === 'prompt'} started={speaker === 'prompt'} error={error}
          play={() => play('prompt')} onHints={onHints} onAnswer={answer} />
      ) : (
        <>
          {meaning && explanation && (
            <p className="listen-result" role="status" tabIndex={-1} ref={result}>
              <strong>{feedback}</strong>
              <span lang={hints === 'od' ? 'or' : hints}>{explanation.meaning}</span>
            </p>
          )}
          <div className="recall-settings">
            <Goal className="recall-goal">{item.title}</Goal>
            <label>Time to reply
              <select className="pocket-select" value={pause} onChange={e => {
                stop()
                setPause(Number(e.target.value))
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
              <strong>{item.scene === 'chai' ? 'Tea seller' : item.scene === 'auto' ? 'Driver' : 'Pharmacist'}</strong>
              <p lang={lang}>{item.vendorLine}</p>
              <p lang={lang + '-Latn'}>{item.vendorLatin}</p>
              {!explanation && <p lang="en">{item.vendorMeaning}</p>}
            </div>
            <div className="recall-line">
              <strong>{revealed ? 'One way to reply' : 'Your reply'}</strong>
              {revealed ? <>
                <p lang={lang}>{item.sayNative}</p>
                <p lang={lang + '-Latn'}>{item.sayPhonetic}</p>
                <p>{item.english}</p>
              </> : explanation && hints !== 'en'
                ? <p lang={hints === 'od' ? 'or' : hints}>{explanation.goal}</p>
                : <p>{pause === 0 ? 'Take your time. Reveal the example when you’re ready.'
                : pause === 350 ? 'Listen to the exchange with a short pause.'
                  : 'Try to answer before the example plays.'}</p>}
            </div>
          </div>
          <p className="recall-status" role="status" aria-atomic="true">{error || cue}</p>
          <div className="recall-actions recall-choices" ref={controls}>
            <button type="button" className={revealed ? 'btn-secondary-arch' : 'btn-primary-arch'} onClick={() => play('round')}>
              {active === 'round' ? 'Stop audio' : pause ? 'Play exchange' : 'Play prompt'}
            </button>
            <button type="button" className="btn-secondary-arch" onClick={() => {
              if (revealed) void play('answer')
              else { stop(); setError(''); setRevealed(true) }
            }}>
              {revealed ? (active === 'answer' ? 'Stop reply' : 'Hear reply') : 'Show reply'}
            </button>
            {revealed && <>
              <button type="button" className="btn-primary-arch" onClick={() => mark(false)}>I remembered</button>
              <button type="button" className="btn-ghost-link" onClick={() => mark(true)}>Review later</button>
            </>}
          </div>
        </>
      )}
    </section>
  )
}
