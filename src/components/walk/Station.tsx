import { useState } from 'react'
import { Choose } from '../Choose'
import { Stop } from './Stop'
import { POCKET_CITIES, getPocketPack, pocketCityForLanguage } from '../../pocket-packs.js'
import type { LangCode } from '../../types/gullylingo'

/** Before the train: six lines that work with no signal. */
export function Station({ lang, onPocket }: { lang: LangCode; onPocket: (city: string) => void }) {
  const [city, setCity] = useState(() => pocketCityForLanguage(lang) ?? 'mumbai')
  const pack = getPocketPack(city)
  return (
    <Stop id="station" scene="pocket" dark={0} sheet title="Take six lines on the train">
      <p className="ticket-city">Next stop <Choose label="City" quiet value={city} onChange={setCity}
        options={POCKET_CITIES.map(({ id, city: text }) => ({ value: id, text }))} /></p>
      <ol className="ticket-lines">
        {pack.phrases.map((item, i) => (
          <li key={i}><span lang={(pack.lang === 'od' ? 'or' : pack.lang) + '-Latn'}>{item.sayPhonetic}</span> <span>{item.english}</span></li>
        ))}
      </ol>
      <div className="stop-actions">
        <button type="button" className="btn-primary-arch" onClick={() => onPocket(city)}>Keep them offline</button>
        <p>They play with no signal, on the platform or in a tunnel.</p>
      </div>
    </Stop>
  )
}
