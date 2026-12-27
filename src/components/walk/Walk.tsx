import { useRef, type ReactNode } from 'react'
import { useWalk } from './useWalk'
import { Signs } from './Signs'
import { Sight } from './Sight'
import { Silence } from './Silence'
import { Say } from './Say'
import { Heard } from './Heard'
import { Station } from './Station'
import { Credits, type Door } from './Credits'
import type { StopWatch } from '../useStudyPlayback'
import type { LangCode } from '../../types/gullylingo'
import '../../styles/walk.css'

interface Props {
  api: Parameters<typeof Say>[0]['api']
  isLive: boolean
  lang: LangCode
  watch: StopWatch
  onOrder: (lang: LangCode) => void
  onPocket: (city: string) => void
  onDoor: (door: Door) => void
  links: ReactNode
}

/** The rest of the street, from Mohan's stall to the station. Scroll to walk. */
export function Walk({ api, isLive, lang, watch, onOrder, onPocket, onDoor, links }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const mood = useWalk(root)
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const door = (to: Door) => {
    if (to === 'say') document.getElementById('stop-say')?.scrollIntoView({ block: 'center', behavior: calm() ? 'instant' : 'smooth' })
    else onDoor(to)
  }
  return (
    <div className="walk" ref={root}>
      <Signs lang={lang} watch={watch} onOrder={onOrder} />
      <Sight lang={lang} watch={watch} onScan={() => onDoor('scanner')} />
      <Silence lang={lang} watch={watch} mood={mood} />
      <Say api={api} isLive={isLive} lang={lang} watch={watch} />
      <Heard watch={watch} />
      <Station lang={lang} onPocket={onPocket} />
      <Credits onDoor={door} onTop={() => window.scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' })} links={links} />
    </div>
  )
}
