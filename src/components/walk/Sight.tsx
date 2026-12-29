import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Choose, languageOptions } from '../Choose'
import { Hear, Spoken } from '../Hear'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { useHold } from './useHold'
import { readRecording, useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { whenLens } from '../../stage/lens-door.js'
import { coverWindow, onPhone, readPosition } from '../../stage/lens-scenes.js'
import { formNow } from '../../stage/frames.js'
import sight from '../../sight-lines.json'
import type { Lens } from '../../stage/lens'
import type { LangCode } from '../../types/gullylingo'

// Where each sentence is looking: the man and his kettle, the signboard, the road.
const PLACES = [[.655, .46, .26], [.885, .165, .15], [.165, .55, .03]] as const
const places = () => formNow() === 'mobile' ? PLACES.map(place => onPhone('chai', place)) : PLACES
const tag = (lang: string) => lang === 'od' ? 'or' : lang

/** Where a tap lands in the still painting, for a device without the lens. */
function onStill(stop: Element, x: number, y: number) {
  const img = stop.querySelector<HTMLImageElement>('.stop-still img')
  if (!img?.naturalWidth) return null
  const box = img.getBoundingClientRect()
  const [left, top, w, h] = coverWindow(box, { width: img.naturalWidth, height: img.naturalHeight }, readPosition(getComputedStyle(img).objectPosition))
  return [left + (x - box.left) / box.width * w, top + (y - box.top) / box.height * h]
}

/**
 * We showed Document AI the painting of Mohan's stall and kept what it wrote.
 * Scrolling walks the lens from one sentence to the next. Tapping the painting
 * asks about the thing you tapped.
 */
export function Sight({ lang, watch, onScan }: { lang: LangCode; watch: StopWatch; onScan: () => void }) {
  const [to, setTo] = useState(lang)
  const [at, setAt] = useState(-1)
  const [seen, setSeen] = useState(false)
  const lens = useRef<Lens | null>(null)
  const next = useRef(0)
  const slip = useRef<HTMLDivElement>(null)
  const step = useHold(slip, PLACES.length)
  const audio = useStudyPlayback<string>(watch, 'This recording is unavailable. Reconnect and try again.')
  const lines = sight.languages[to] as [string, string, number][]
  const looking = at >= 0
  const place = looking ? at : step >= 1 && step <= PLACES.length ? step - 1 : -1
  const show = looking ? at + 1 : step === 0 ? (seen ? 4 : 0) : step

  useEffect(() => whenLens((found: Lens) => { lens.current = found }), [])
  useEffect(() => { setTo(lang) }, [lang])
  useEffect(() => { lens.current?.gaze(place < 0 ? null : places()[place]) }, [place])
  useEffect(() => () => { clearTimeout(next.current); lens.current?.gaze(null) }, [])

  function rest() { clearTimeout(next.current); audio.stop(); setAt(-1) }
  function look(i: number, language = to, on = true) {
    clearTimeout(next.current)
    setAt(i)
    void audio.play(language + i, 'what it saw', async signal => ({
      bytes: await readRecording(`./practice/sight-${language}-${i}.wav`, signal),
      onEnd() {
        // Let the eye rest before moving on.
        next.current = window.setTimeout(() => { if (on && i < 2) look(i + 1, language); else { if (on) setSeen(true); setAt(-1) } }, on && i < 2 ? 420 : 1100)
      }
    }))
  }
  // Tap the painting and hear what was written about that part of it.
  function ask(event: MouseEvent<HTMLElement>) {
    if (!event.detail || !(event.target instanceof Element) || event.target.closest('.slip, h2, button, a')) return
    // On the way here there is only street, and nothing to read about it yet.
    if (!slip.current || slip.current.getBoundingClientRect().top > innerHeight) return
    const spot = lens.current?.showing ? lens.current.under(event.clientX, event.clientY) : onStill(event.currentTarget, event.clientX, event.clientY)
    if (!spot) return
    const far = places().map(([x, y]) => Math.hypot(x - spot[0], (y - spot[1]) * .6))
    const i = far.indexOf(Math.min(...far))
    if (i !== at) { audio.stop(); look(i, to, false) }
  }
  // Walking away, or any other voice, ends the look.
  useEffect(() => { if (audio.failed) setAt(-1) }, [audio.failed])
  useEffect(() => {
    if (!looking || !slip.current) return
    const away = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) rest() })
    away.observe(slip.current)
    return () => away.disconnect()
  }, [looking])

  return (
    <Stop id="sight" scene="chai" title="What does Sarvam see?" onClick={ask} look={place}>
      <div data-clear="18" className="slip sight" ref={slip} data-looking={looking || undefined}>
        <Steady as="div" show={show} of={[
          <div key="ask">
            <p className="sight-line">Document AI reads bills and menus. We showed it this painting instead.</p>
            <p>Tap the painting, or keep scrolling.</p>
          </div>,
          ...lines.map(([words, english, ms], i) => (
            <div key={i}>
              <p className="sight-line" lang={tag(to)}><Spoken key={String(i === at)} on={i === at && audio.active !== null} ms={ms}>{words}</Spoken></p>
              <p>{english}</p>
            </div>
          )),
          <p key="done" className="sight-line">It wrote all of that by itself, from one look at a painting.</p>
        ]} />
        <div className="stop-actions">
          <button type="button" className="btn-primary-arch" onClick={() => looking ? rest() : look(0)}>
            <Hear on={looking} play={seen ? 'Look again' : 'Ask it to look'} />
          </button>
          <Choose label="in" value={to} options={languageOptions} onChange={value => { rest(); setTo(value as LangCode); look(0, value as LangCode) }} />
          <button type="button" className="plain-word" onClick={() => { rest(); onScan() }}>Show it your own menu</button>
        </div>
        <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
      </div>
    </Stop>
  )
}
