import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useSway } from './useSway'
import { useWalk } from './useWalk'
import { Signs } from './Signs'
import { Sight } from './Sight'
import { Silence } from './Silence'
import { Meera } from './Meera'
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

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Go and stand at a stop, where its words are clear of the navigation. */
function stand(walk: HTMLElement | null, id: string, behavior: ScrollBehavior = 'instant') {
  const stop = walk?.querySelector<HTMLElement>(`[data-stop="${id}"]`)
  const body = stop?.querySelector<HTMLElement>('.stop-body')
  if (!stop || !body) return
  const place = stop.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(stop).paddingTop)
  const above = body.matches('[data-sheet]') ? Math.max(104, (innerHeight - body.offsetHeight) / 2) : 0
  scrollTo({ top: place - above, behavior })
}

/** The rest of the street, from Mohan's stall to the station. Scroll to walk. */
export function Walk({ api, isLive, lang, watch, onOrder, onPocket, onDoor, links }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const fade = useWalk(root)
  useSway(root)
  // A link such as ?at=say starts at that stop.
  useLayoutEffect(() => {
    const at = new URLSearchParams(location.search).get('at')
    if (at && /^[a-z]+$/.test(at)) stand(root.current, at)
  }, [])
  const door = (to: Door) => {
    if (to === 'say') stand(root.current, 'say', calm() ? 'instant' : 'smooth')
    else onDoor(to)
  }
  return (
    <div className="walk" ref={root}>
      <Signs lang={lang} watch={watch} onOrder={onOrder} />
      <Sight lang={lang} watch={watch} onScan={() => onDoor('scanner')} />
      <Silence lang={lang} watch={watch} fade={fade} />
      <Meera key={lang} lang={lang} watch={watch} onSay={() => door('say')} />
      <Say api={api} isLive={isLive} lang={lang} watch={watch} />
      <Heard watch={watch} />
      <Station lang={lang} watch={watch} onPocket={onPocket} />
      <Credits onDoor={door} onTop={() => window.scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' })} links={links} />
    </div>
  )
}
