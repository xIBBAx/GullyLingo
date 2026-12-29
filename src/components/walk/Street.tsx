import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Lens, Stand } from '../../stage/lens'
import { whenLens } from '../../stage/lens-door.js'
import { frameAmong } from '../../stage/gap'
import { notOnFrame, onFrame } from '../../stage/clock'
import type { StageWorldId } from '../../types/gullylingo'

const share = (n: number) => Math.max(0, Math.min(1, n))

/**
 * The page you scroll through. Every section marked [data-stop] says which
 * painting it stands in, and scrolling carries the lens from one to the next.
 * While a drawing changes there is nothing else on the page. The words come when
 * it is finished.
 */
export function Street({ header, children }: { header: ReactNode; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const street = root.current!
    let lens: Lens | null = null, route = '', lettering = document.fonts.status
    const lain = new Map<string, { page: string; how: ReturnType<typeof frameAmong> }>()
    /** How the drawing lies at a stop. Words that grow while you look at them never push it around. */
    function lies(stop: HTMLElement, box: DOMRect) {
      // Every lesson stands in its own street.
      const { stop: name, scene } = stop.dataset, id = name === 'lesson' ? scene! : name!
      const page = [innerWidth, innerHeight, lettering].join(), old = lain.get(id)
      if (old?.page === page && box.bottom > 0 && box.top < innerHeight) return old.how
      const body = stop.querySelector<HTMLElement>('.stop-body, .opening-words, .cinema-stage') ?? stop
      const how = frameAmong(id, scene as StageWorldId, stop.querySelectorAll<HTMLElement>('[data-clear], #start'), body.getBoundingClientRect().top)
      lain.set(id, { page, how })
      if (name === 'silence') stop.style.setProperty('--mouth', ((how.frame.at[1] + (.268 - how.frame.point[1]) * how.frame.size) * 100).toFixed(2) + 'svh')
      return how
    }
    function update() {
      if (!lens) return
      const high = innerHeight
      const stops = [...street.querySelectorAll<HTMLElement>('[data-stop]')]
      const boxes = stops.map(stop => stop.getBoundingClientRect())
      const stands = stops.map((stop, i): Stand => ({
        scene: stop.dataset.scene as StageWorldId, ...lies(stop, boxes[i]), word: stop.dataset.word, colour: Number(stop.dataset.colour) || 0
      }))
      const now = JSON.stringify(stands)
      if (now !== route) { route = now; lens.route(stands) }
      lens.go(
        boxes.reduce((at, { top }, i) => i ? at + share((high * .95 - top) / (high * .8)) : 0, 0),
        boxes.map(({ top, bottom }, i) => share(((i ? high * .15 : 0) - top) / Math.max(1, bottom - top - high * (i ? .8 : .95))))
      )
    }
    const ask = () => onFrame('walk', update)
    // The rest of the street arrives later, and a stop can change its word.
    const grown = new MutationObserver(ask)
    grown.observe(street, { childList: true, subtree: true, attributeFilter: ['data-word', 'data-scene', 'data-colour'] })
    const cancel = whenLens((next: Lens) => { lens = next; ask() })
    void document.fonts.ready.then(() => { lettering = 'loaded'; ask() })
    window.addEventListener('scroll', ask, { passive: true })
    window.addEventListener('resize', ask)
    return () => {
      cancel(); grown.disconnect(); notOnFrame('walk', update)
      window.removeEventListener('scroll', ask)
      window.removeEventListener('resize', ask)
      lens?.route(null)
    }
  }, [])
  return <div className="street" ref={root}>{header}{children}</div>
}
