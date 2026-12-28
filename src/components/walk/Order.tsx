import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Choose, languageOptions } from '../Choose'
import { Hear, Spoken } from '../Hear'
import { LiveVoice } from '../LiveVoice'
import { Pen } from '../Pen'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { useTake } from './useTake'
import { readRecording, useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { handOver } from '../../stage/hand-over'
import { MAX_CUPS, MAX_TURNS, MENU, addUp, asOnTheBoard, askedFor, sumInWords } from '../../stall-order.js'
import { spellOut } from '../../spell-out.js'
import { languages } from '../../languages.js'
import saved from '../../stall-lines.json'
import study from '../../order-study.json'
import glass from '../../media/chai-glass-248.webp'
import cube from '../../media/sugar.webp'
import type { Api, Step } from './Say'
import type { LangCode } from '../../types/gullylingo'

type Key = keyof typeof saved.english
interface Cup { size: string; sugar: string }
interface Turn { you: string; cups: Cup[]; bill: number | null; say: string; english: string }
interface Line { native: string; roman: string; english: string }
type Track = 'you' | 'mohan'

const tag = (lang: string) => lang === 'od' ? 'or' : lang
const CUBES: Record<string, number> = { usual: 2, less: 1, none: 0 }
const NOTE: Record<string, string> = { usual: '', less: ', less sugar', none: ', no sugar' }
const path = saved.path as Key[]
const lineOf = (lang: LangCode, key: Key): Line => {
  const [native, roman] = (saved.lines as unknown as Record<string, Record<Key, [string, string]>>)[lang][key]
  return { native, roman, english: saved.english[key] }
}

/** What people usually want to say next. The words are ours, so they cost nothing and always work. */
function nextLines(cups: Cup[], asked: number | null): Key[] {
  if (asked !== null) return ['again']
  if (!cups.length) return ['two', 'full']
  return [...(cups.some(cup => cup.sugar !== 'none') && cups.length > 1 ? ['dry'] as const : []), cups.length > 1 ? 'one' : 'full', 'bill']
}

/**
 * Order from Mohan in your own words. Sarvam 105B plays him, keeps the order and
 * adds it up in its head, sometimes wrongly. The glasses are his order. The page
 * says nothing about his sum until you have decided whether to pay it.
 */
export function Order({ api, isLive, lang, watch }: { api: Api; isLive: boolean; lang: LangCode; watch: StopWatch }) {
  const [to, setTo] = useState<LangCode>(lang)
  const [text, setText] = useState('')
  const [you, setYou] = useState<Line | null>(null)
  const [mohan, setMohan] = useState<Line | null>(null)
  const [cups, setCups] = useState<Cup[]>([])
  const [asked, setAsked] = useState<number | null>(null)
  const [paid, setPaid] = useState<number | null>(null)
  const [busy, setBusy] = useState<'' | 'hearing' | 'waiting'>('')
  const [note, setNote] = useState('')
  const [steps, setSteps] = useState<Step[]>([])
  const [ms, setMs] = useState(0)
  const turns = useRef<Turn[]>([])
  // Saved answers follow one path. The live Mohan can go anywhere.
  const [at, setAt] = useState(0)
  const [resting, setResting] = useState(false)
  const ticket = useRef(0)
  const box = useRef<HTMLDivElement>(null)
  const clips = useRef(new Map<string, ArrayBuffer>())
  const audio = useStudyPlayback<Track>(watch, 'The voice is unavailable. The words are on the paper.')
  const live = isLive && !resting
  const log = (product: string, did: string, ms: number) => setSteps(old => [...old, { product, did, ms: Math.round(ms) }])

  function clear() {
    ticket.current++
    audio.stop()
    turns.current = []
    setYou(null); setMohan(null); setCups([]); setAsked(null); setPaid(null); setBusy(''); setNote(''); setSteps([]); setAt(0); setText('')
  }
  useEffect(() => { setTo(lang); clear() }, [lang])
  useEffect(() => () => { ticket.current++ }, [])

  function speak(track: Track, native: string, clip: string | null, after?: () => void) {
    const mine = ticket.current
    void audio.play(track, track === 'mohan' ? 'Mohan' : 'your line', async signal => {
      let bytes = clips.current.get(to + native)
      if (!bytes) {
        if (clip) bytes = await readRecording(`./practice/stall-${clip}.wav`, signal)
        else {
          const { blob, latencyMs } = await api.fetchWav('say-custom', { text: native.slice(0, 120), lang: to, mode: track === 'mohan' ? 'street' : 'clear' })
          bytes = await blob.arrayBuffer()
          if (mine === ticket.current) log('Text to Speech', track === 'mohan' ? 'gave Mohan his voice' : 'said your line', latencyMs)
        }
        clips.current.set(to + native, bytes)
      }
      // Plain mono recordings, 22,050 samples a second, two bytes each.
      if (track === 'mohan') setMs((bytes.byteLength - 44) / 44.1)
      return { bytes: bytes.slice(0), onEnd: after }
    })
  }

  function answer(turn: Turn, clip: string | null) {
    turns.current = [...turns.current, turn].slice(-MAX_TURNS)
    setMohan({ native: turn.say, roman: asOnTheBoard(spellOut(turn.say, to)), english: turn.english })
    setCups(turn.cups)
    setAsked(askedFor(turn, to))
    setBusy('')
    speak('mohan', turn.say, clip)
  }

  const over = () => (box.current?.getBoundingClientRect().top ?? Infinity) - 26
  async function say(line: Line | null, words: string, key: Key | null, from: Element | null = document.querySelector('#orderInput')) {
    const mine = ++ticket.current
    audio.stop()
    setNote(''); setSteps([]); setPaid(null); setText('')
    if (line) { setYou(line); handOver('chai', line.roman, tag(to) + '-Latn', true, from, over()) }
    // While our own line is heard, Mohan is already thinking.
    const heard = line && key ? new Promise<void>(done => { speak('you', line.native, `${to}-${key}`, done); window.setTimeout(done, 3200) }) : Promise.resolve()
    setBusy('waiting')
    if (!live) {
      await heard
      if (mine !== ticket.current) return
      const { asked: _, roman: __, ...turn } = (saved.mohan as unknown as Record<string, (Turn & { asked: number | null; roman: string })[]>)[to][at]
      setAt(at + 1)
      return answer({ ...turn, you: line!.native }, `${to}-mohan-${at}`)
    }
    try {
      const { data } = await api.postJson('order', { lang: to, text: line ? line.native : words, ready: line !== null, turns: turns.current })
      if (mine !== ticket.current) return
      const turn = data as unknown as Turn & { translator: string; translateMs: number; replyMs: number }
      if (!line) {
        const next = { native: turn.you, roman: asOnTheBoard(spellOut(turn.you, to)), english: words }
        setYou(next)
        handOver('chai', next.roman, tag(to) + '-Latn', true, from, over())
        if (turn.translator !== 'none') log(turn.translator === 'Sarvam Translate' ? 'Translate' : turn.translator, 'put your line into ' + languages[to][0], turn.translateMs)
      }
      log('Sarvam 105B', 'wrote down ' + (turn.cups.length === 1 ? 'one cup' : turn.cups.length + ' cups') + ' and answered', turn.replyMs)
      await heard
      if (mine === ticket.current) answer({ you: turn.you, cups: turn.cups, bill: turn.bill, say: turn.say, english: turn.english }, null)
    } catch (error) {
      if (mine !== ticket.current) return
      setBusy('')
      if (turns.current.length) return setNote((error as { status?: number }).status === 429 ? 'Mohan has a queue. Try again in a few minutes.' : 'Mohan did not hear that. Say it once more.')
      setResting(true); setAt(0); setYou(null)
      setNote('The live Mohan is resting. This one gives the answers he gave in our test.')
    }
  }

  const take = useTake(async blob => {
    const mine = ++ticket.current
    audio.stop(); setBusy('hearing'); setNote('')
    try {
      const { data, latencyMs } = await api.postBlob('listen', blob)
      if (mine !== ticket.current) return
      const words = String(data.text || '').trim()
      if (!words) throw Object.assign(Error('Nothing heard'), { status: 422 })
      await say(null, words, null)
      setSteps(old => [{ product: 'Saaras', did: 'heard you', ms: Math.round(latencyMs) }, ...old])
    } catch (error) {
      if (mine === ticket.current) { setBusy(''); setNote((error as { status?: number }).status === 422 ? 'We could not hear any words. Try again, a little closer.' : 'Sarvam did not answer. Pick a line or type one.') }
    }
  }, setNote)

  const submit = (event: FormEvent) => { event.preventDefault(); if (text.trim() && live && !busy) void say(null, text.trim(), null) }
  const recording = take.state !== 'idle'
  const right = addUp(cups)
  const offers = paid !== null ? [] : live ? nextLines(cups, asked) : path.slice(at, at + 1)
  const finished = !live && at >= path.length
  const count = cups.length === 0 ? 'Nothing on the counter yet' : `On the counter: ${cups.map(cup => (cup.size === 'full' ? 'full chai' : 'cutting chai') + NOTE[cup.sugar]).join('; ')}`

  return (
    <Stop id="order" scene="chai" title="Now you order">
      <div className="order-talk" data-paid={paid === null ? undefined : paid === right ? 'right' : 'wrong'}>
        <div className="slip order-mohan" ref={box}>
          <p className="order-who">{mohan ? <>{you && <span lang={tag(to) + '-Latn'}>{you.roman}</span>}</> : live ? 'Say it in any language. Mohan answers in the one you choose.' : 'These are the answers Mohan gave when we tested him.'}</p>
          <div aria-live="polite">
            {mohan ? <>
              <p className="spoken-line" lang={tag(to) + '-Latn'}><Spoken key={mohan.native} on={audio.active === 'mohan'} ms={ms}>{mohan.roman}</Spoken></p>
              <p lang={tag(to)}>{mohan.native}</p>
              <p><strong>Mohan</strong> {mohan.english}</p>
            </> : <p className="order-start">What would you like?</p>}
          </div>
          {asked !== null && paid === null && (
            <div className="stop-actions order-pay">
              <button type="button" className="btn-primary-arch" onClick={() => { audio.stop(); setPaid(asked) }}>Pay ₹{asked}</button>
              <p>He says ₹{asked}. A cutting is ₹{MENU.cutting}, a full one ₹{MENU.full}.</p>
            </div>
          )}
          {paid !== null && (
            <div className="order-verdict" role="status">
              <p><strong>{paid === right ? 'That was right.' : `That was ₹${Math.abs(paid - right)} too ${paid > right ? 'much' : 'little'}.`}</strong> {sumInWords(cups)}</p>
              {paid !== right && <p>Sarvam 105B did that sum in its head. In our test {study.wrong} of the {study.totals} sums it named were wrong, {study.mixedWrong} of them when the cups had different sugar.</p>}
              <div className="stop-actions">
                <button type="button" className="btn-primary-arch" onClick={clear}>Order again</button>
                <a className="plain-word" href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/ORDER_STUDY.md" target="_blank" rel="noopener">How we tested him</a>
              </div>
            </div>
          )}
          {paid === null && !finished && (live ? (
            <form className="order-say" onSubmit={submit}>
              <label className="visually-hidden" htmlFor="orderInput">Your order, in any language</label>
              <input id="orderInput" value={text} maxLength={160} autoComplete="off" enterKeyHint="send" placeholder="Two teas, no sugar" onChange={event => setText(event.target.value)} />
              {/* One button, for whichever of the two you are doing. */}
              {text.trim() ? <button type="submit" className="btn-primary-arch" disabled={busy !== ''}>Say it</button> : (
                <button type="button" className="say-mic" aria-pressed={recording} disabled={busy !== '' && !recording} onClick={() => recording ? take.stop() : void take.start()}>
                  <LiveVoice on={take.state === 'recording'} />
                  <Steady show={take.state === 'recording' ? 1 : busy === 'hearing' ? 2 : busy === 'waiting' ? 3 : 0} of={['Speak', 'Done', 'Listening', 'Mohan…']} />
                </button>
              )}
            </form>
          ) : null)}
          <div className="stop-actions order-foot">
            <Choose id="orderLanguage" label="Mohan speaks" value={to} options={languageOptions} onChange={next => { setTo(next as LangCode); clear() }} />
            {mohan && <button type="button" className="plain-word" onClick={() => speak('mohan', mohan.native, null)}><Hear on={audio.active === 'mohan'} play="Hear Mohan" /></button>}
            {finished && paid === null && asked === null && <button type="button" className="plain-word" onClick={clear}>Start again</button>}
          </div>
          {note && <p role="status" className="say-note">{note}</p>}
          {audio.failed && <p role="status" className="say-note">{audio.message}</p>}
          {steps.length > 0 && (
            <details className="say-steps">
              <summary>What Sarvam just did</summary>
              <ol>{steps.map((step, i) => <li key={i}><strong>{step.product}</strong> {step.did} <span>{step.ms > 20 ? (step.ms / 1000).toFixed(2) + ' s' : 'remembered'}</span></li>)}</ol>
            </details>
          )}
        </div>
        <div className="order-lines" role="group" aria-label="Lines you can say">
          {offers.map(key => {
            const line = lineOf(to, key)
            return (
              <button key={to + key} type="button" className="slip" data-hang disabled={busy !== '' || recording} onClick={event => void say(line, '', key, event.currentTarget)}>
                <span lang={tag(to) + '-Latn'}>{line.roman}</span><span>{line.english}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="slip tab stall-tab" data-hang>
        <p>Cutting ₹{MENU.cutting}, full ₹{MENU.full}</p>
        {cups.length > 0 && <ol aria-hidden="true">{cups.map((cup, i) => <li key={i} data-here style={{ '--i': i } as CSSProperties}><span>{cup.size === 'full' ? 'Full' : 'Cutting'}{NOTE[cup.sugar]}</span>{paid !== null && <span>₹{MENU[cup.size as keyof typeof MENU]}</span>}</li>)}</ol>}
        {asked !== null && <p className="counter-bill" data-wrong={(paid !== null && paid !== right) || undefined}>₹{asked}{paid !== null && <Pen key={String(paid === right)} mark={paid === right ? 'tick' : 'strike'} draw stretch={paid !== right} />}</p>}
        {paid !== null && paid !== right && <p className="counter-bill stall-sum">₹{right}</p>}
      </div>
      <div className="stall-counter" role="img" aria-label={count}>
        {Array.from({ length: MAX_CUPS }, (_, i) => {
          const cup = cups[i]
          return (
            <span key={i} className="stall-cup" data-here={cup ? '' : undefined} data-size={cup?.size} style={{ '--i': i } as CSSProperties}>
              <img src={glass} alt="" width="248" height="360" loading="lazy" draggable={false} />
              {[0, 1].map(n => <img key={n} className="stall-cube" src={cube} alt="" width="160" height="160" loading="lazy" draggable={false} data-gone={!cup || n >= CUBES[cup.sugar] || undefined} />)}
            </span>
          )
        })}
      </div>
    </Stop>
  )
}
