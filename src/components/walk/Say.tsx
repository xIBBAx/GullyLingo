import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Choose, languageOptions } from '../Choose'
import { Hear } from '../Hear'
import { LiveVoice } from '../LiveVoice'
import { Pen } from '../Pen'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { useTake } from './useTake'
import { readRecording, useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { keepsSounds, sameWords } from '../../say-guard.js'
import { languages } from '../../languages.js'
import saved from '../../say-lines.json'
import type { LangCode } from '../../types/gullylingo'

interface Api {
  postJson: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number }>
  postBlob: (route: string, blob: Blob, query?: string, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number }>
  fetchWav: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ blob: Blob; latencyMs: number }>
}
interface Line { native: string; roman: string | null; lang: LangCode; clip: number | null }
/** What was asked of Sarvam and how long it took. Shown to anyone who wants to look. */
interface Step { product: string; did: string; ms: number }
type Work = '' | 'writing' | 'hearing' | 'checking'

const tag = (lang: string) => lang === 'od' ? 'or' : lang
const plain = (text: string) => text.trim().toLowerCase().replace(/[.?!]+$/, '')
const savedLine = (clip: number, lang: LangCode): Line => {
  const [native, roman] = saved.languages[lang][clip] as [string, string, number]
  return { native, roman, lang, clip }
}
const tired = (error: unknown) => (error as { status?: number }).status === 429
  ? 'Too many people are talking right now. The four lines below always work.'
  : 'Sarvam did not answer. The four lines below always work.'

/** Say what you need in your own words. Hear it, then say it to Meera. */
export function Say({ api, isLive, lang, watch }: { api: Api; isLive: boolean; lang: LangCode; watch: StopWatch }) {
  const [text, setText] = useState(saved.english[0])
  const [to, setTo] = useState<LangCode>(lang)
  // The page opens with an answer already on it.
  const [line, setLine] = useState<Line | null>(() => savedLine(0, lang))
  const [work, setWork] = useState<Work>('')
  const [note, setNote] = useState('')
  const [verdict, setVerdict] = useState<{ level: 0 | 1 | 2; heard: string } | null>(null)
  const [steps, setSteps] = useState<Step[]>([])
  const ticket = useRef(0)
  const clips = useRef(new Map<string, ArrayBuffer>())
  const audio = useStudyPlayback<'say' | 'slow'>(watch, 'The voice is unavailable. Read the line aloud instead.')
  const log = (product: string, did: string, ms: number) => setSteps(old => [...old, { product, did, ms: Math.round(ms) }])

  useEffect(() => { setTo(lang); setLine(savedLine(0, lang)); setText(saved.english[0]); setVerdict(null); setSteps([]) }, [lang])
  useEffect(() => () => { ticket.current++ }, [])

  function speak(next: Line, slow = false) {
    void audio.play(slow ? 'slow' : 'say', 'the line', async signal => {
      const key = next.lang + next.native
      let bytes = clips.current.get(key)
      if (!bytes) {
        if (next.clip !== null) bytes = await readRecording(`./practice/say-${next.lang}-${next.clip}.wav`, signal)
        else {
          const { blob, latencyMs } = await api.fetchWav('say-custom', { text: next.native.slice(0, 120), lang: next.lang, mode: 'street' })
          bytes = await blob.arrayBuffer()
          log('Text to speech', 'said it', latencyMs)
        }
        clips.current.set(key, bytes)
      }
      return { bytes: bytes.slice(0), rate: slow ? .74 : 1 }
    })
  }

  async function write(words: string, target: LangCode) {
    const mine = ++ticket.current
    audio.stop()
    setVerdict(null); setNote(''); setSteps([])
    const known = saved.english.findIndex(english => plain(english) === plain(words))
    if (known >= 0) {
      const next = savedLine(known, target)
      setLine(next); setWork('')
      return speak(next)
    }
    if (!isLive) return setNote('The live service is resting. The four lines below are saved and always work.')
    setWork('writing')
    try {
      const translated = await api.postJson('translate', { text: words.trim().slice(0, 200), target, source: 'auto' })
      if (mine !== ticket.current) return
      const native = String(translated.data.translated || '').trim()
      if (!native) throw Error('Empty translation')
      log('Translate', 'wrote it in ' + languages[target][0], translated.latencyMs)
      let roman: string | null = null
      try {
        const spelled = await api.postJson('transliterate', { text: native, source: target, target: 'en' })
        if (mine !== ticket.current) return
        const spelling = String(spelled.data.romanized || '').trim()
        const sound = keepsSounds(native, spelling)
        log('Transliterate', sound ? 'spelled it for you' : 'spelled another word, so we left it out', spelled.latencyMs)
        if (sound) roman = spelling
      } catch { /* The voice still teaches the line. */ }
      if (mine !== ticket.current) return
      const next = { native, roman, lang: target, clip: null }
      setLine(next); setWork('')
      speak(next)
    } catch (error) { if (mine === ticket.current) { setWork(''); setNote(tired(error)) } }
  }

  // Your own words, in whichever of the ten languages you speak.
  const need = useTake(async take => {
    const mine = ++ticket.current
    setWork('hearing'); setNote(''); setSteps([])
    try {
      const { data, latencyMs } = await api.postBlob('listen', take)
      if (mine !== ticket.current) return
      const words = String(data.text || '').trim()
      if (!words) throw Error('Nothing heard')
      setText(words)
      await write(words, to)
      const code = String(data.languageCode || '').slice(0, 2)
      setSteps(old => [{ product: 'Saaras', did: 'heard ' + ((languages as Record<string, string[]>)[code === 'or' ? 'od' : code]?.[0] ?? 'you'), ms: Math.round(latencyMs) }, ...old])
    } catch (error) { if (mine === ticket.current) { setWork(''); setNote((error as { status?: number }).status === 422 ? 'We could not hear any words. Try again, a little closer.' : tired(error)) } }
  }, setNote)

  // Your turn to say the line.
  const turn = useTake(async take => {
    if (!line) return
    const mine = ++ticket.current
    setWork('checking'); setNote(''); setVerdict(null)
    try {
      const { data, latencyMs } = await api.postBlob('listen', take)
      if (mine !== ticket.current) return
      const heard = String(data.text || '').trim()
      log('Saaras', 'listened to you', latencyMs)
      let close = sameWords(line.native, heard)
      if (close < .86 && close > .3) {
        try {
          const same = await api.postJson('similarity', { utterance: heard, expected: line.native })
          log('Token Factory', 'compared the meaning', same.latencyMs)
          if (Number(same.data.score) > .86) close = Math.max(close, .7)
        } catch { /* The letters alone can still decide. */ }
      }
      if (mine !== ticket.current) return
      setVerdict({ level: close >= .86 ? 2 : close >= .62 ? 1 : 0, heard })
    } catch (error) { if (mine === ticket.current) setNote((error as { status?: number }).status === 422 ? 'We could not hear any words. Try again, a little closer.' : tired(error)) }
    if (mine === ticket.current) setWork('')
  }, setNote)

  const submit = (event: FormEvent) => { event.preventDefault(); if (text.trim()) void write(text, to) }
  const recording = (take: typeof need) => take.state !== 'idle'
  const verdicts = ['Sarvam heard something else. Listen once more.', 'Close enough to be understood.', 'Sarvam heard exactly that.']

  return (
    <Stop id="say" scene="pharmacy" dark={.12} sheet title="Say anything">
      <form className="say-ask" onSubmit={submit}>
        <label htmlFor="sayInput">What do you need to say?</label>
        <textarea id="sayInput" rows={2} maxLength={120} value={text} placeholder="Type it, or say it in your own language"
          onChange={event => setText(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (text.trim()) void write(text, to) } }} />
        <div className="say-row">
          <Choose id="sayLanguage" label="to someone who speaks" value={to} options={languageOptions}
            onChange={next => { setTo(next as LangCode); if (line) void write(text, next as LangCode) }} />
          <button type="button" className="say-mic" aria-pressed={recording(need)} disabled={!isLive || recording(turn)}
            onClick={() => recording(need) ? need.stop() : void need.start()}>
            <LiveVoice on={need.state === 'recording'} />
            <Steady show={need.state === 'recording' ? 1 : 0} of={['Say it in your language', 'Done']} />
          </button>
        </div>
        <button type="submit" className="btn-primary-arch" disabled={!text.trim() || work === 'writing'}>
          <Steady show={work === 'writing' ? 1 : work === 'hearing' ? 2 : 0} of={['How do I say it?', 'Asking Sarvam…', 'Listening…']} />
        </button>
      </form>

      <div className="say-answer" data-ready={line !== null || undefined}>
        {line ? <>
          {line.roman ? <p className="spoken-line" lang={tag(line.lang) + '-Latn'}>{line.roman}</p>
            : <p className="spoken-line is-native" lang={tag(line.lang)}>{line.native}</p>}
          {line.roman ? <p lang={tag(line.lang)}>{line.native}</p>
            : <p>The spelling we got back did not match the sound. Learn this one by ear.</p>}
          <div className="stop-actions">
            <button type="button" onClick={() => speak(line)}><Hear on={audio.active === 'say'} play="Hear it" /></button>
            <button type="button" onClick={() => speak(line, true)}><Hear on={audio.active === 'slow'} play="Hear it slowly" /></button>
            <button type="button" className="say-turn" aria-pressed={recording(turn)} disabled={!isLive || recording(need) || work === 'checking'}
              onClick={() => { audio.stop(); if (recording(turn)) turn.stop(); else void turn.start() }}>
              <LiveVoice on={turn.state === 'recording'} />
              <Steady show={turn.state === 'recording' ? 1 : work === 'checking' ? 2 : 0} of={['Now you say it', 'Done', 'Checking…']} />
            </button>
          </div>
          {verdict && (
            <p className="say-verdict" role="status">
              {verdict.level > 0 && <Pen mark="tick" draw />}<strong>{verdicts[verdict.level]}</strong> <span lang={tag(line.lang)}>{verdict.heard}</span>
            </p>
          )}
        </> : null}
        {note && <p role="status" className="say-note">{note}</p>}
        {audio.failed && <p role="status" className="say-note">{audio.message}</p>}
        {steps.length > 0 && (
          <details className="say-steps">
            <summary>What Sarvam just did</summary>
            <ol>{steps.map((step, i) => <li key={i}><strong>{step.product}</strong> {step.did} <span>{(step.ms / 1000).toFixed(2)} s</span></li>)}</ol>
          </details>
        )}
      </div>

      <ul className="say-saved" aria-label="Saved lines">
        {saved.english.map(english => (
          <li key={english}><button type="button" aria-pressed={plain(english) === plain(text)} onClick={() => { setText(english); void write(english, to) }}>{english}</button></li>
        ))}
      </ul>
    </Stop>
  )
}
