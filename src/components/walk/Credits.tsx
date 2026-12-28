import { Mark } from '../Mark'
import { Stop } from './Stop'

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

export function Credits({ onDoor, onTop, links }: { onDoor: (door: Door) => void; onTop: () => void; links: React.ReactNode }) {
  return (
    <Stop id="credits" scene="pocket" sheet title="Made with eleven Sarvam products">
      <dl className="credit-roll">
        {SARVAM.map(([role, name, door, what]) => (
          <div key={name}>
            <dt>{role}</dt>
            <dd><button type="button" onClick={() => onDoor(door!)}>{name}<span>{what}</span></button></dd>
          </div>
        ))}
        {PEOPLE.map(([role, name]) => <div key={role}><dt>{role}</dt><dd>{name}</dd></div>)}
        <div className="credit-author"><dt>Written, designed and built by</dt><dd><a href="https://ibrahimsultan.com/" target="_blank" rel="noopener">Ibrahim Sultan</a></dd></div>
      </dl>
      <div className="credit-end">
        <span className="credit-mark"><Mark kind="word" /></span>
        <button type="button" className="btn-primary-arch" onClick={onTop}>One more tea</button>
        {links}
      </div>
    </Stop>
  )
}
