import { useEffect, useRef, useState } from 'react'
import '../styles/study.css'
import { pocketCityForLanguage } from '../pocket-packs.js'
import study from '../field-study.json'
import index from '../study-index.json'
import { getSceneRows } from '../scenes.js'
import { measureStudyClip, questionId, studyPath, withReply } from '../study-audio.js'

export interface PlaybackProps {
  isPlaying: boolean
  play: (url: string) => void
  stop: () => void
}

type Family = 'all' | 'timing' | 'codemix' | 'transcription' | 'translation'
type Option = { code: string; id: string; label: string }
type Take = 'original' | 'shorter'
type Signature = { sha256: string; leadingMs: number; trailingMs: number; skippedMs: number }

const signatures: Record<string, Signature> = index
const questions = study.prosodySweep.flatMap(group => group.runs.map(run => ({
  ...run, code: group.code, prompt: group.prompt, id: questionId(group.code, run),
  label: 'Question · ' + run.pace + '× · pitch ' + (run.pitch ? '+' : '') + run.pitch
})))
const sentences = study.pairs.flatMap(pair => [
  { code: pair.code, id: pair.code + '-native', label: 'Native script' },
  { code: pair.code, id: pair.code + '-codemix', label: 'Mixed · ' + pair.codemixLabel }
])
const allOptions: Option[] = [...questions, ...sentences]
const bestQuestion = (code: string) => questions.filter(q => q.code === code)
  .sort((a, b) => b.paddingPct - a.paddingPct)[0]?.id
const defaultTake = (filter: Family, code: string) =>
  ((filter === 'all' || filter === 'timing') && bestQuestion(code)) ||
  code + (filter === 'translation' ? '-native' : '-codemix')
const ms = (value: number) => value.toLocaleString('en-IN') + ' ms'
const languageTag = (code: string) => code === 'od' ? 'or' : code

async function recording(id: string, path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal })
  if (!response.ok) throw Error('Recording unavailable')
  const buffer = await response.arrayBuffer()
  const info = signatures[id]
  const measured = measureStudyClip(buffer)
  if (measured.leadingMs !== info.leadingMs || measured.trailingMs !== info.trailingMs ||
      measured.skippedMs !== info.skippedMs) throw Error('Unexpected recording')
  if (globalThis.crypto?.subtle) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
    if (hex !== info.sha256) throw Error('Recording changed')
  }
  return buffer
}

export function StudyListening({ filter, pairCode, onSelect, isPlaying, play, stop }: PlaybackProps & {
  filter: Family
  pairCode?: string
  onSelect: (take: string) => void
}) {
  // Mayura was tested only on the ten original native-script inputs.
  const options = filter === 'timing' ? questions : filter === 'all' ? allOptions
    : filter === 'translation' ? sentences.filter(o => o.id.endsWith('-native')) : sentences
  const [initial] = useState(() => new URL(location.href).searchParams.get('listen'))
  const [id, setId] = useState(() => options.find(o => o.id === initial)?.id ||
    (pairCode && pairCode + '-codemix') || defaultTake(filter, filter === 'translation' ? 'mr' :
      filter === 'transcription' || filter === 'codemix' ? 'bn' : 'hi'))
  const { code } = options.find(o => o.id === id)!
  const group = study.pairs.find(p => p.code === code)!
  const question = questions.find(q => q.id === id)
  const reply = question ? getSceneRows('chai', code)[1] : null
  const mixed = id.endsWith('-codemix')
  const sample = mixed ? group.codemix : group.native
  const version = signatures[id]
  const tag = languageTag(code)
  const [busy, setBusy] = useState<Take | null>(null)
  const [take, setTake] = useState<Take | null>(null)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const source = useRef<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const clear = () => {
    request.current?.abort()
    request.current = null
    stop()
    if (source.current) URL.revokeObjectURL(source.current)
    source.current = null
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (initial && options.some(o => o.id === initial)) {
        heading.current?.focus({ preventScroll: true })
        heading.current?.scrollIntoView({ block: 'start' })
      }
    })
    return () => { cancelAnimationFrame(frame); clear() }
  }, [])

  const select = (next: string) => {
    clear()
    setTake(null)
    setBusy(null)
    setError('')
    setId(next)
    onSelect(next)
  }

  const listen = async (mode: Take) => {
    clear()
    setError('')
    if (busy === mode || (take === mode && isPlaying)) {
      setTake(null)
      setBusy(null)
      return
    }
    const current = new AbortController()
    request.current = current
    setTake(null)
    setBusy(mode)
    const limit = window.setTimeout(() => current.abort(), 12000)
    try {
      const [voice, answer] = await Promise.all([
        recording(id, studyPath(id), current.signal),
        question ? recording(code + '-reply', './voices/' + code + '-1-model-clear.wav', current.signal) : null
      ])
      if (current !== request.current || current.signal.aborted || document.hidden || document.querySelector('dialog[open]')) return
      const bytes = answer ? withReply(voice, answer, mode === 'shorter') : voice
      source.current = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
      setTake(mode)
      play(source.current)
    } catch {
      if (current === request.current) setError('The recording could not be verified. Check your connection and try again.')
    } finally {
      window.clearTimeout(limit)
      if (request.current === current) {
        if (current.signal.aborted) setError('The recording took too long. Try again when connected.')
        request.current = null
        setBusy(null)
      }
    }
  }

  const control = (mode: Take, label: string) => {
    const active = take === mode && isPlaying
    return (
      <button type="button" className={mode === 'original' ? 'study-play' : 'study-play study-alt'}
        onClick={() => listen(mode)}>
        {busy === mode ? 'Cancel loading' : active ? 'Stop audio' : label}
      </button>
    )
  }

  return (
    <section className="study-listening" aria-labelledby="studyListenTitle">
      <div className="study-intro">
        <h2 id="studyListenTitle" ref={heading} tabIndex={-1} className="chart-heading">
          <em>{question ? 'Hear the pause' : filter === 'translation' ? 'How did the meaning change?' : 'What did the recognisers hear?'}</em>
        </h2>
        <div className="study-choice">
          <label>Language
            <select value={code} onChange={e => {
              const next = e.target.value
              select(question ? defaultTake(filter, next) : next + (mixed ? '-codemix' : '-native'))
            }}>
              {study.pairs.filter(p => options.some(o => o.code === p.code)).map(p =>
                <option key={p.code} value={p.code}>{p.language}</option>)}
            </select>
          </label>
          {filter !== 'translation' && (
            <label>Recording
              <select value={id} onChange={e => select(e.target.value)}>
                {options.filter(o => o.code === code).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </label>
          )}
        </div>
        {question && reply ? (
          <div className="study-lines">
            <p lang={tag}>{question.prompt}</p>
            <p lang={tag}>{reply.model}</p>
            <p>“How much sugar?” “A little less, please.”</p>
          </div>
        ) : (
          <div className="study-lines">
            <p lang={mixed ? tag + '-Latn' : tag}>{sample.input}</p>
            <p>{mixed ? 'Mixed-language prompt' : 'Native-script prompt'} · {ms(sample.clipMs)}</p>
          </div>
        )}
      </div>
      <div className="study-results">
        {question ? <>
          <p><strong>{ms(question.clipMs)} question</strong> · {ms(question.spanMs)} active span</p>
          <p>Quiet time · {ms(version.leadingMs)} before speech and {ms(version.trailingMs)} after.</p>
          <p>{version.skippedMs
            ? (version.leadingMs > version.trailingMs ? 'The question starts ' : 'The same reply starts ') +
              ms(version.skippedMs) + ' sooner in the shorter replay. The words and pauses inside the question stay intact.'
            : 'Neither edge needs shortening. Listen to the original question and reply.'}</p>
        </> : <>
          {code === 'od' && <p>In this study, speech synthesis used <strong>od-IN</strong>. Dictate required <strong>or-IN</strong> for the same language.</p>}
          <p><strong>Saaras</strong> <span lang={sample.saaras.script === 'Latn' ? 'en' : tag}>{sample.saaras.transcript}</span></p>
          <p><strong>Dictate</strong> <span lang={tag}>{sample.dictate.transcript}</span></p>
          {!mixed && <p><strong>Mayura translation of the original text</strong> {group.mayuraBackTranslation}</p>}
          {mixed && !sample.saaras.scriptMatch &&
            <p>The first transcript used a different or unidentified script. Compare it with the second before correcting the learner.</p>}
        </>}
        <div className="study-controls">
          {control('original', question ? 'Play original' : 'Play recording')}
          {question && version.skippedMs > 0 && control('shorter', 'Shorter pause')}
        </div>
        {question && <p className="study-next">
          <a href={'?scene=pocket&practice=recall&city=' +
            (pocketCityForLanguage(code) ?? 'mumbai')}>
            Choose your own pause in Pocket
          </a>
        </p>}
        <p role="status" className="study-status">{error || (busy ? 'Loading the selected audio…' :
          isPlaying && take ? (take === 'shorter' ? 'Playing the shorter pause.' : 'Playing the original recording.') : '')}</p>
      </div>
      <details className="study-method">
        <summary>How to check this result</summary>
        <p>These synthetic clips come from the original 44-recording study. {question
          ? 'A separate reply from the chai scene follows the question in both versions.'
          : 'Saaras and Dictate heard the same clip. Mayura translated only the native-script prompt.'}</p>
        <p>We measure the first and last 10 ms windows at or above −40 dBFS RMS. The preview keeps 120 ms next to the voice. Only edges of at least 250 ms qualify, and any peak above −48 dBFS in the proposed cut cancels it. Network time is excluded.</p>
        <p><a href={studyPath(id)} download>Download original WAV</a> · <a href="https://github.com/xIBBAx/GullyLingo/blob/main/src/study-index.json" target="_blank" rel="noopener noreferrer">Check file hashes</a></p>
      </details>
    </section>
  )
}
