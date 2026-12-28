import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Choose } from '../Choose'
import { Stop } from './Stop'
import { readLessonClip } from '../pocketOffline'
import { useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { POCKET_CITIES, getPocketPack, pocketCityForLanguage } from '../../pocket-packs.js'
import type { LangCode } from '../../types/gullylingo'

/**
 * Before the train: six lines that work with no signal. Tap a line to hear it,
 * and the ticket is punched there. The hole is real. You can see the platform.
 */
export function Station({ lang, watch, onPocket }: { lang: LangCode; watch: StopWatch; onPocket: (city: string) => void }) {
  const [city, setCity] = useState(() => pocketCityForLanguage(lang) ?? 'mumbai')
  const [punched, setPunched] = useState<readonly number[]>([])
  const [spots, setSpots] = useState<readonly number[]>([])
  const lines = useRef<HTMLOListElement>(null)
  const audio = useStudyPlayback<string>(watch, 'This recording is unavailable. Reconnect and try again.')
  const pack = getPocketPack(city)

  // A hole goes through the paper beside its own line, wherever that line falls.
  useLayoutEffect(() => {
    const list = lines.current
    if (!list) return
    const measure = () => setSpots([...list.children].map(line => (line as HTMLElement).offsetTop + (line as HTMLElement).offsetHeight / 2))
    const watcher = new ResizeObserver(measure)
    watcher.observe(list)
    return () => watcher.disconnect()
  }, [city])

  function hear(i: number) {
    setPunched(old => old.includes(i) ? old : [...old, i])
    void audio.play(city + i, 'the line', async signal => ({ bytes: await readLessonClip(pack.phrases[i].modelClip, signal) }))
  }
  const holes = Object.fromEntries(punched.map(i => ['--hole-' + i, spots[i] + 'px']))

  return (
    <Stop id="station" scene="pocket" sheet title="Take six lines on the train">
      <span className="ticket-paper" aria-hidden="true" style={holes as CSSProperties}><span /></span>
      <p className="ticket-city">Next stop <Choose label="City" quiet value={city} onChange={next => { audio.stop(); setPunched([]); setCity(next) }}
        options={POCKET_CITIES.map(({ id, city: text }) => ({ value: id, text }))} /></p>
      <ol className="ticket-lines" ref={lines}>
        {pack.phrases.map((item, i) => (
          <li key={city + i} data-said={audio.active === city + i || undefined}>
            <button type="button" onClick={() => hear(i)}>
              <span lang={(pack.lang === 'od' ? 'or' : pack.lang) + '-Latn'}>{item.sayPhonetic}</span> <span>{item.english}</span>
            </button>
            {punched.includes(i) && <i className="chad" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <div className="stop-actions">
        <button type="button" className="btn-primary-arch" onClick={() => onPocket(city)}>Keep them offline</button>
        <p>They play with no signal, on the platform or in a tunnel.</p>
      </div>
      <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
    </Stop>
  )
}
