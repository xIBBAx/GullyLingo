import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Lens } from './lens'

// The motion preference follows the visitor between scenes in this tab.
const PauseContext = createContext<[boolean, (paused: boolean) => void]>([false, () => {}])
export function SceneMotion({ children }: { children: ReactNode }) {
  return <PauseContext.Provider value={useState(false)}>{children}</PauseContext.Provider>
}
const quiet = typeof window === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')
const watchQuiet = (tell: () => void) => { quiet?.addEventListener('change', tell); return () => quiet?.removeEventListener('change', tell) }
/** Whether the visitor's device asks for less motion. */
export const useCalm = () => useSyncExternalStore(watchQuiet, () => quiet!.matches, () => false)

/** Anyone can stop the street, on any page. */
export function StillToggle({ className }: { className?: string }) {
  const [paused, setPaused] = useContext(PauseContext)
  const calm = useCalm(), stills = useStills()
  if (calm || stills) return null
  return <button type="button" className={className} onClick={() => setPaused(!paused)}>{paused ? 'Let it move' : 'Hold still'}</button>
}

// A device that could not keep up does not have to find out again after a reload.
const HEAVY = 'gullylingo-lens-heavy'
const wasHeavy = () => { try { return sessionStorage.getItem(HEAVY) === '1' } catch { return false } }
const rememberHeavy = () => { try { sessionStorage.setItem(HEAVY, '1') } catch { /* Private mode. It will find out again. */ } }

let lost = typeof window !== 'undefined' && wasHeavy()
const listeners = new Set<() => void>()
const lose = () => { lost = true; for (const tell of listeners) tell() }
const watchLost = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell) } }
/** True once it is certain that nothing will be drawn. Then the finished pictures are used. */
export const useStills = () => useSyncExternalStore(watchLost, () => lost, () => false)

/** The one sheet of paper behind every page. The lens draws on it. */
export function Paper() {
  const sheet = useRef<HTMLDivElement>(null)
  const [paused] = useContext(PauseContext)
  const calm = useCalm(), stills = useStills()
  const [lens, setLens] = useState<Lens | null>(null)
  useEffect(() => {
    if (stills) return
    let live = true
    // A slow connection should not look at an empty page. The pictures step in,
    // and the lens takes over from them without drawing the street again.
    const late = window.setTimeout(() => { if (live) lose() }, 6000)
    void import('./lens').then(({ getLens }) => {
      clearTimeout(late)
      const found = getLens()
      if (!found) return lose()
      if (live) setLens(found)
    }, lose)
    return () => { live = false; clearTimeout(late) }
  }, [stills])
  useLayoutEffect(() => {
    const host = sheet.current
    if (!lens || !host || stills) return
    lens.onTooHeavy = () => { rememberHeavy(); lose() }
    lens.attach(host)
    return () => lens.release(host)
  }, [lens, stills])
  useEffect(() => { lens?.hold(paused || calm) }, [lens, paused, calm])
  return <div className="paper" ref={sheet} aria-hidden="true" />
}
