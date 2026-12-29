import { useLayoutEffect, useRef, type MouseEventHandler, type ReactNode } from 'react'
import { Still } from '../../stage/Still'
import type { StageWorldId } from '../../types/gullylingo'

/** One stop on the walk. A device that cannot draw sees the finished drawing behind its words. */
export function Stop({ id, scene, title, word, colour, look = -1, onClick, children }: {
  id: string; scene: StageWorldId; title: string; children: ReactNode
  /** A word that stands in the street here, written by the lens. */
  word?: string
  /** How much of the street is coloured in, from 0 to 1. */
  colour?: number
  /** Which part of the finished drawing to lean towards. Only used without the lens. */
  look?: number
  /** A tap on the drawing itself. Everything it does can also be done with a button. */
  onClick?: MouseEventHandler<HTMLElement>
}) {
  const words = useRef<HTMLDivElement>(null)
  // How much taller the words are than the screen, for a stop that holds still.
  useLayoutEffect(() => {
    const body = words.current!
    const fit = () => body.style.setProperty('--over', Math.max(0, body.offsetHeight - innerHeight) + 'px')
    const grown = new ResizeObserver(fit)
    grown.observe(body)
    window.addEventListener('resize', fit)
    return () => { grown.disconnect(); window.removeEventListener('resize', fit) }
  }, [])
  return (
    <section className={'stop stop-' + id} data-stop={id} data-scene={scene} data-word={word} data-colour={colour}
      data-look={look < 0 ? undefined : look} onClick={onClick} aria-labelledby={'stop-' + id}>
      <Still scene={scene} className="stop-still" lazy />
      <div className="stop-body" ref={words}>
        {/* A short last word stays with the one before it, so it never has a line to itself. */}
        <h2 id={'stop-' + id} data-clear="14">{title.replace(/ (\S{1,5})$/, ' $1')}</h2>
        {children}
      </div>
    </section>
  )
}
