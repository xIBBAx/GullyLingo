import type { MouseEventHandler, ReactNode } from 'react'
import { posterSet } from '../../media/posters.js'
import type { StageWorldId } from '../../types/gullylingo'

/** One stop on the walk. Without the lens it stands in front of its own still picture. */
export function Stop({ id, scene, title, wide: whole = false, sheet = false, look = -1, onClick, children }: {
  id: string; scene: StageWorldId; title: string; children: ReactNode
  /** Use the whole painting even on a phone, because the lens will travel across it. */
  wide?: boolean
  /** This stop is one sheet of paper. The others are slips lying on the street. */
  sheet?: boolean
  /** Which part of the still painting to lean towards. Only used without the lens. */
  look?: number
  /** A tap on the painting itself. Everything it does can also be done with a button. */
  onClick?: MouseEventHandler<HTMLElement>
}) {
  const wide = posterSet(scene, 'desktop')
  const phone = posterSet(scene, 'mobile')
  return (
    <section className={'stop stop-' + id} data-stop={id} data-scene={scene} data-form={whole ? 'desktop' : undefined}
      data-look={look < 0 ? undefined : look} onClick={onClick} aria-labelledby={'stop-' + id}>
      <picture className="stop-still" aria-hidden="true">
        {!whole && <source media="(max-width: 820px)" srcSet={phone.srcSet} sizes={phone.sizes} type="image/avif" />}
        <source srcSet={wide.srcSet} sizes={wide.sizes} type="image/avif" />
        <img src={`./scenes/${scene}/poster-desktop.jpg`} alt="" loading="lazy" decoding="async" />
      </picture>
      <div className="stop-body" data-sheet={sheet ? '' : undefined}>
        {/* The last two words stay together, so no line is one short word. */}
        <h2 id={'stop-' + id}><span>{title.replace(/ (\S+)$/, '\u00a0$1')}</span></h2>
        {children}
      </div>
    </section>
  )
}
