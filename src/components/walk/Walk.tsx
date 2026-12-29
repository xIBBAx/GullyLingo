import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Signs } from './Signs'
import { Order } from './Order'
import { Sight } from './Sight'
import { Silence } from './Silence'
import { Meera } from './Meera'
import { Say } from './Say'
import { Heard } from './Heard'
import { Station } from './Station'
import { Credits, Thanks, type Door } from './Credits'
import { glideTo, glideToStop } from '../../stage/glide'
import type { StopWatch } from '../useStudyPlayback'
import type { LangCode } from '../../types/gullylingo'
import '../../styles/walk.css'

interface Props {
  api: Parameters<typeof Say>[0]['api']
  isLive: boolean
  lang: LangCode
  /** How much of Mohan's street this learner has coloured in, and how many streets are finished. */
  colour: number
  learnt: number
  watch: StopWatch
  onOrder: (lang: LangCode) => void
  onPocket: (city: string) => void
  onDoor: (door: Door) => void
  links: ReactNode
}

/** The rest of the street, from Mohan's stall to the station. Scroll to walk. */
export function Walk({ api, isLive, lang, colour, learnt, watch, onOrder, onPocket, onDoor, links }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const stand = (id: string, walking: boolean) => glideToStop(root.current?.querySelector<HTMLElement>(`[data-stop="${id}"]`), walking)
  // A link such as ?at=say starts at that stop.
  useLayoutEffect(() => {
    const at = new URLSearchParams(location.search).get('at')
    if (!at || !/^[a-z]+$/.test(at)) return
    stand(at, false)
    // The page above can still grow while its lettering loads. Stay at the stop
    // until it is finished or the visitor moves.
    const stay = new ResizeObserver(() => stand(at, false))
    stay.observe(document.body)
    const leave = () => stay.disconnect()
    const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    for (const move of moves) window.addEventListener(move, leave, { once: true, passive: true })
    const timer = window.setTimeout(leave, 4000)
    return () => { leave(); clearTimeout(timer); for (const move of moves) window.removeEventListener(move, leave) }
  }, [])
  const door = (to: Door) => {
    if (to === 'say') stand('say', true)
    else onDoor(to)
  }
  return (
    <div className="walk" ref={root}>
      <Signs lang={lang} watch={watch} onOrder={onOrder} colour={colour} />
      <Order api={api} isLive={isLive} lang={lang} watch={watch} colour={colour} />
      <Sight lang={lang} watch={watch} onScan={() => onDoor('scanner')} />
      <Silence lang={lang} watch={watch} />
      <Meera key={lang} lang={lang} watch={watch} onSay={() => door('say')} />
      <Say api={api} isLive={isLive} lang={lang} watch={watch} />
      <Heard watch={watch} />
      <Station lang={lang} watch={watch} onPocket={onPocket} />
      <Credits onDoor={door} />
      <Thanks lang={lang} learnt={learnt} onTop={() => glideTo(0)} links={links} />
    </div>
  )
}
