import type { ReactNode } from 'react'
import { Stop } from './Stop'
import { thanks } from '../../street-words.js'
import type { LangCode } from '../../types/gullylingo'

export type Door = 'say' | 'mohan' | 'coach' | 'transcripts' | 'scanner' | 'dubbing' | 'errands' | 'report'
type Credit = readonly [role: string, name: string, door?: Door, what?: string]

// Every Sarvam product, credited for the part it plays, and a way to try it.
const SARVAM: readonly Credit[] = [
  ['Every voice', 'Text to Speech', 'say', 'Make it speak'],
  ['The first ear', 'Saaras', 'transcripts', 'Read what it heard'],
  ['The second ear', 'Dictate', 'transcripts', 'Compare the two'],
  ['The interpreter', 'Translate', 'say', 'Ask it for a line'],
  ['The coach', 'Sarvam 105B', 'coach', 'Reply to Mohan'],
  ['The judge of tone', 'Prism', 'coach', 'Test your manners'],
  ['The menu reader', 'Document AI', 'scanner', 'Show it a menu'],
  ['Mohan, rehearsing', 'Voice Agents', 'mohan', 'Check his bill'],
  ['The Tamil dub', 'Content Studio', 'dubbing', 'Hear both versions'],
  ['The errand runner', 'Cowork', 'errands', 'Rehearse an errand'],
  ['The sense of meaning', 'Token Factory', 'say', 'Say a line yourself']
]
const PEOPLE: readonly Credit[] = [
  ['Pouring the tea', 'Mohan'], ['Watching the meter', 'Ravi'], ['Behind the counter', 'Meera'],
  ['Paintings', 'made with Flow, Kling and ChatGPT'], ['Lettering', 'Anek, by Ek Type in Mumbai']
]

export function Credits({ onDoor }: { onDoor: (door: Door) => void }) {
  return (
    <Stop id="credits" scene="pocket" title="Made with eleven Sarvam products" colour={1}>
      <dl className="credit-roll" data-clear="22">
        {SARVAM.map(([role, name, door, what]) => (
          <div key={name}>
            <dt>{role}</dt>
            <dd><button type="button" onClick={() => onDoor(door!)}>{name}<span>{what}</span></button></dd>
          </div>
        ))}
        {PEOPLE.map(([role, name]) => <div key={role}><dt>{role}</dt><dd>{name}</dd></div>)}
        <div className="credit-author"><dt>Written, designed and built by</dt><dd><a href="https://ibrahimsultan.com/" target="_blank" rel="noopener">Ibrahim Sultan</a></dd></div>
      </dl>
    </Stop>
  )
}

/**
 * Back at the first stall. It is the same street as on the first page, and now it
 * has all its colours.
 */
export function Thanks({ lang, learnt, onTop, links }: { lang: LangCode; learnt: number; onTop: () => void; links: ReactNode }) {
  return (
    <Stop id="thanks" scene="chai" title="One more tea?" word={thanks[lang]} colour={1}>
      <p className="thanks-word tea-sign" lang={lang === 'od' ? 'or' : lang}>{thanks[lang]}</p>
      <div className="thanks" data-clear="16">
        <p>Three places in ten languages make thirty streets. {learnt === 0 ? 'Every line you say colours one in.' : learnt === 1 ? 'You have coloured in one.' : `You have coloured in ${learnt}.`}</p>
        <div className="stop-actions">
          <button type="button" className="btn-primary-arch" onClick={onTop}>Back to Mohan</button>
          {links}
        </div>
      </div>
    </Stop>
  )
}
