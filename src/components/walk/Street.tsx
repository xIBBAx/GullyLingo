import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { whenLens } from '../../stage/lens-door.js'

/**
 * The street behind the page. The lesson lies on it and scrolls away, the
 * street stays. Until the lens is up, the lesson shows its own picture.
 */
export function Street({ header, children }: { header: ReactNode; children: ReactNode }) {
  const view = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const street = view.current
    let offered: { offer: (street: HTMLElement | null) => void } | null = null
    const cancel = whenLens((lens: NonNullable<typeof offered>) => { offered = lens; lens.offer(street) })
    return () => { cancel(); offered?.offer(null) }
  }, [])
  return <div className="street"><div className="street-view" ref={view} aria-hidden="true" />{header}{children}</div>
}
