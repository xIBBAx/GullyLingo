import { useEffect, useRef, useState } from 'react'
import { Choose, languageOptions } from '../Choose'
import { Hear, Spoken } from '../Hear'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { readRecording, useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { whenLens } from '../../stage/lens-door.js'
import sight from '../../sight-lines.json'
import type { Lens } from '../../stage/lens'
import type { LangCode } from '../../types/gullylingo'

// Where each sentence is looking: the man and his kettle, the signboard, the road.
const PLACES = [[.655, .46, .26], [.885, .165, .15], [.165, .55, .03]]
const tag = (lang: string) => lang === 'od' ? 'or' : lang

/**
 * We showed Document AI the painting of Mohan's stall and kept what it wrote.
 * As each sentence is read, the lens looks at the thing it is about.
 */
export function Sight({ lang, watch, onScan }: { lang: LangCode; watch: StopWatch; onScan: () => void }) {
  const [to, setTo] = useState(lang)
  const [at, setAt] = useState(-1)
  const [seen, setSeen] = useState(false)
  const lens = useRef<Lens | null>(null)
  const next = useRef(0)
  const audio = useStudyPlayback<string>(watch, 'This recording is unavailable. Reconnect and try again.')
  const lines = sight.languages[to] as [string, string, number][]
  const looking = at >= 0

  useEffect(() => whenLens((found: Lens) => { lens.current = found }), [])
  useEffect(() => { setTo(lang) }, [lang])
  useEffect(() => { lens.current?.gaze(looking ? PLACES[at] : null) }, [looking, at])
  useEffect(() => () => { clearTimeout(next.current); lens.current?.gaze(null) }, [])

  function rest() { clearTimeout(next.current); audio.stop(); setAt(-1) }
  function look(i: number, language = to) {
    clearTimeout(next.current)
    setAt(i)
    void audio.play(language + i, 'what it saw', async signal => ({
      bytes: await readRecording(`./practice/sight-${language}-${i}.wav`, signal),
      onEnd() {
        // Let the eye rest before moving on.
        next.current = window.setTimeout(() => { if (i < 2) look(i + 1, language); else { setSeen(true); setAt(-1) } }, i < 2 ? 420 : 1100)
      }
    }))
  }
  // Walking away, or any other voice, ends the look.
  useEffect(() => { if (audio.failed) setAt(-1) }, [audio.failed])
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!looking || !body.current) return
    const away = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) rest() })
    away.observe(body.current)
    return () => away.disconnect()
  }, [looking])

  return (
    <Stop id="sight" scene="chai" dark={.3} shade={1} wide title="What does Sarvam see?">
      <div className="sight" ref={body} data-looking={looking || undefined}>
        <Steady as="div" show={looking ? at + 1 : 0} of={[
          <p key="ask" className="sight-line">{seen ? 'It wrote all of that by itself, from one look at a painting.' : 'Document AI reads bills and menus. We showed it this painting instead.'}</p>,
          ...lines.map(([words, english, ms], i) => (
            <div key={i}>
              <p className="sight-line" lang={tag(to)}><Spoken key={String(i === at)} on={i === at && audio.active !== null} ms={ms}>{words}</Spoken></p>
              <p>{english}</p>
            </div>
          ))
        ]} />
        <div className="stop-actions">
          <button type="button" className="btn-on-street" onClick={() => looking ? rest() : look(0)}>
            <Hear on={looking} play={seen ? 'Look again' : 'Ask it to look'} />
          </button>
          <Choose label="in" value={to} options={languageOptions} onChange={value => { rest(); setTo(value as LangCode); look(0, value as LangCode) }} />
          <button type="button" className="word-on-street" onClick={() => { rest(); onScan() }}>Show it your own menu</button>
        </div>
        <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
      </div>
    </Stop>
  )
}
