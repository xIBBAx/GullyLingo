import { useState } from 'react'
import { Choose } from '../Choose'
import { Pen } from '../Pen'
import { Stop } from './Stop'
import { readLessonClip } from '../pocketOffline'
import { useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { cityNames } from '../../street-words.js'
import { POCKET_CITIES, getPocketPack, pocketCityForLanguage } from '../../pocket-packs.js'
import type { LangCode } from '../../types/gullylingo'

/**
 * Before the train: six lines that work with no signal. The city's own name for
 * itself stands over the platform. Tap a line to hear it, and it gets a tick.
 */
export function Station({ lang, watch, onPocket }: { lang: LangCode; watch: StopWatch; onPocket: (city: string) => void }) {
  const [city, setCity] = useState(() => pocketCityForLanguage(lang) ?? 'mumbai')
  const [heard, setHeard] = useState<readonly number[]>([])
  const audio = useStudyPlayback<string>(watch, 'This recording is unavailable. Reconnect and try again.')
  const pack = getPocketPack(city)

  function hear(i: number) {
    setHeard(old => old.includes(i) ? old : [...old, i])
    void audio.play(city + i, 'the line', async signal => ({ bytes: await readLessonClip(pack.phrases[i].modelClip, signal) }))
  }

  return (
    <Stop id="station" scene="pocket" title="Take six lines on the train" word={cityNames[city as keyof typeof cityNames]}>
      <div className="station" data-clear="18">
        <p className="station-city">Next stop <Choose label="City" quiet value={city} onChange={next => { audio.stop(); setHeard([]); setCity(next) }}
          options={POCKET_CITIES.map(({ id, city: text }) => ({ value: id, text }))} /></p>
        <ol className="station-lines">
          {pack.phrases.map((item, i) => (
            <li key={city + i} data-said={audio.active === city + i || undefined}>
              <button type="button" onClick={() => hear(i)}>
                <span lang={(pack.lang === 'od' ? 'or' : pack.lang) + '-Latn'}>{item.sayPhonetic}{heard.includes(i) && <Pen mark="tick" draw />}</span> <span>{item.english}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="stop-actions">
          <button type="button" className="btn-primary-arch" onClick={() => onPocket(city)}>Keep them offline</button>
          <p>They play with no signal, on the platform or in a tunnel.</p>
        </div>
        <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
      </div>
    </Stop>
  )
}
