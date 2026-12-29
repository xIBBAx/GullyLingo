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
import { COMPLAINTS, speakerFor, whatChanged } from '../../careful-words.js'
import { spellOut } from '../../spell-out.js'
import { languages } from '../../languages.js'
import saved from '../../say-lines.json'
import ours from '../../chemist-lines.json'
import type { LangCode } from '../../types/gullylingo'

export interface Api {
  postJson: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number }>
  postBlob: (route: string, blob: Blob, query?: string, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number }>
  fetchWav: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ blob: Blob; latencyMs: number }>
}
interface Line { native: string; roman: string; lang: LangCode; clip: number | null; words?: string; guessed?: 'son' | 'daughter' }
type Speaker = 'someone' | 'woman' | 'man'
/** What was asked of Sarvam and how long it took. Shown to anyone who wants to look. */
export interface Step { product: string; did: string; ms: number }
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

const KEY = 'gullylingo-speaker'
const remembered = (): Speaker => { try { const was = localStorage.getItem(KEY); return was === 'woman' || was === 'man' ? was : 'someone' } catch { return 'someone' } }
const SPEAKERS = [{ value: 'someone', text: 'anyone' }, { value: 'woman', text: 'a woman' }, { value: 'man', text: 'a man' }] as const
const VOICE = { someone: undefined, woman: 'Female', man: 'Male' } as const
// Only a sentence about yourself changes with the person who says it. If it is
// about a relative, the relative decides.
const aboutMe = (words: string) => /\b(?:i|i['’]?(?:m|ve|ll|d)|we)\b/i.test(words) && speakerFor(words, 'en') === undefined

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
  const [me, setMe] = useState<Speaker>(() => remembered())
  const log = (product: string, did: string, ms: number) => setSteps(old => [...old, { product, did, ms: Math.round(ms) }])

  useEffect(() => { setTo(lang); setLine(savedLine(0, lang)); setText(saved.english[0]); setVerdict(null); setSteps([]) }, [lang])
  useEffect(() => () => { ticket.current++ }, [])

  function speak(next: Line, slow = false) {
    const mine = ticket.current
    void audio.play(slow ? 'slow' : 'say', 'the line', async signal => {
      const key = next.lang + next.native
      let bytes = clips.current.get(key)
      if (!bytes) {
        if (next.clip !== null) bytes = await readRecording(`./practice/say-${next.lang}-${next.clip}.wav`, signal)
        else {
          const { blob, latencyMs } = await api.fetchWav('say-custom', { text: next.native.slice(0, 120), lang: next.lang, mode: 'street' })
          bytes = await blob.arrayBuffer()
          if (mine === ticket.current) log('Text to speech', 'said it', latencyMs)
        }
        clips.current.set(key, bytes)
      }
      return { bytes: bytes.slice(0), rate: slow ? .74 : 1 }
    })
  }

  /**
   * Ask for the line and make sure it still names the same illness and the same
   * person. If it does not, ask once more in the way our test says works.
   */
  async function translate(words: string, target: LangCode, speaker: 'Male' | 'Female' | undefined) {
    const text = words.trim().slice(0, 200)
    const ask = async (extra: object) => {
      const { data, latencyMs } = await api.postJson('translate', { text, target, source: 'auto', ...extra })
      const native = String(data.translated || '').trim()
      if (!native) throw Error('Empty translation')
      const product = data.model === 'Mayura' || !('sentence' in extra) ? 'Mayura' : 'Translate'
      const from = String(data.source || 'en').slice(0, 2).replace('or', 'od')
      return { native, latencyMs, product, changed: whatChanged(text, from, native, target) }
    }
    const as = speakerFor(text, 'en', speaker)
    let answer = await ask({ sentence: true, speaker: as })
    log(answer.product, 'wrote it in ' + languages[target][0], answer.latencyMs)
    const first = answer.changed
    if (first && first.kind !== 'child') {
      const name = first.got ? `wrote ${first.got} instead of ${first.asked}` : `left out the ${first.asked}`
      log('Our check', `saw that it ${name}, so we asked again`, 0)
      answer = first.kind === 'person' ? await ask({ sentence: true, speaker: as === 'Male' ? 'Female' : 'Male' }) : await ask({})
      log(answer.product, answer.changed ? 'changed it again' : 'wrote it correctly', answer.latencyMs)
    }
    return answer
  }

  async function write(words: string, target: LangCode, speaker = VOICE[me] as 'Male' | 'Female' | undefined) {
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
      const { native, changed } = await translate(words, target, speaker)
      if (mine !== ticket.current) return
      if (changed && changed.kind !== 'child') {
        // Two wrong answers. Say so, and give a line of our own if we have one.
        const own = changed.kind === 'illness' ? ours[target][COMPLAINTS.indexOf(changed.asked)] : ''
        setWork('')
        setNote(`Sarvam wrote ${changed.got || 'something else'} instead of ${changed.asked}, twice. ` + (own ? 'This is a simple line of our own.' : 'Try saying it another way.'))
        if (own) { const next = { native: own, roman: spellOut(own, target), lang: target, clip: null }; setLine(next); speak(next) }
        return
      }
      // If Sarvam's spelling says another word, spell it by our own rules.
      let roman = spellOut(native, target)
      try {
        const spelled = await api.postJson('transliterate', { text: native, source: target, target: 'en' })
        if (mine !== ticket.current) return
        const spelling = String(spelled.data.romanized || '').trim()
        const sound = keepsSounds(native, spelling)
        log('Transliterate', sound ? 'spelled it for you' : 'spelled another word, so we spelled it by rule', spelled.latencyMs)
        if (sound) roman = spelling
      } catch { /* The voice still teaches the line. */ }
      if (mine !== ticket.current) return
      const next = { native, roman, lang: target, clip: null, words, guessed: changed?.kind === 'child' ? changed.got as 'son' | 'daughter' : undefined }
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
    <Stop id="say" scene="pharmacy" title="Say anything">
      <div className="say" data-clear="20">
      <form className="say-ask" onSubmit={submit}>
        <label htmlFor="sayInput">What do you need to say?</label>
        <textarea id="sayInput" className="wash" rows={2} maxLength={120} value={text} placeholder="Type it, or say it in your own language"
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
          <p className="spoken-line" lang={tag(line.lang) + '-Latn'}>{line.roman}</p>
          <p lang={tag(line.lang)}>{line.native}</p>
          <div className="stop-actions">
            <button type="button" onClick={() => speak(line)}><Hear on={audio.active === 'say'} play="Hear it" /></button>
            <button type="button" onClick={() => speak(line, true)}><Hear on={audio.active === 'slow'} play="Hear it slowly" /></button>
            <button type="button" className="say-turn" aria-pressed={recording(turn)} disabled={!isLive || recording(need) || work === 'checking'}
              onClick={() => { audio.stop(); if (recording(turn)) turn.stop(); else void turn.start() }}>
              <LiveVoice on={turn.state === 'recording'} />
              <Steady show={turn.state === 'recording' ? 1 : work === 'checking' ? 2 : 0} of={['Now you say it', 'Done', 'Checking…']} />
            </button>
          </div>
          {line.guessed && (
            <p>You said child. Sarvam wrote {line.guessed}. <button type="button" className="say-fix"
              onClick={() => void write(line.words!, line.lang, line.guessed === 'son' ? 'Female' : 'Male')}>Say {line.guessed === 'son' ? 'daughter' : 'son'}</button></p>
          )}
          {line.words && !line.guessed && aboutMe(line.words) && (
            <Choose label="Spoken by" value={me} options={SPEAKERS} onChange={next => {
              setMe(next as Speaker)
              try { localStorage.setItem(KEY, next) } catch { /* It still works for this visit. */ }
              void write(line.words!, line.lang, VOICE[next as Speaker])
            }} />
          )}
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
            <ol>{steps.map((step, i) => <li key={i}><strong>{step.product}</strong> {step.did}{step.ms > 0 && <> <span>{step.ms > 20 ? (step.ms / 1000).toFixed(2) + ' s' : 'remembered'}</span></>}</li>)}</ol>
          </details>
        )}
      </div>

      <ul className="say-saved" aria-label="Saved lines">
        {saved.english.map(english => (
          <li key={english}><button type="button" aria-pressed={plain(english) === plain(text)} onClick={() => { setText(english); void write(english, to) }}>{english}</button></li>
        ))}
      </ul>
      </div>
    </Stop>
  )
}
