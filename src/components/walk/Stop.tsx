import type { ReactNode } from 'react'
import { posterSet } from '../../media/posters.js'
import type { StageWorldId } from '../../types/gullylingo'

/** One stop on the walk. Without the lens it stands in front of its own still picture. */
export function Stop({ id, scene, dark, shade = 0, title, wide: whole = false, sheet = false, children }: {
  id: string; scene: StageWorldId; dark: number; title: string; children: ReactNode
  /** How much of the foot of the street is in shade, for words that lie on it. */
  shade?: number
  /** Use the whole painting even on a phone, because the lens will travel across it. */
  wide?: boolean
  /** This stop is a sheet of paper lying on the street. */
  sheet?: boolean
}) {
  const wide = posterSet(scene, 'desktop')
  const phone = posterSet(scene, 'mobile')
  return (
    <section className={'stop stop-' + id} data-stop={id} data-scene={scene} data-dark={dark} data-shade={shade} data-form={whole ? 'desktop' : undefined} aria-labelledby={'stop-' + id}>
      <picture className="stop-still" aria-hidden="true">
        {!whole && <source media="(max-width: 820px)" srcSet={phone.srcSet} sizes={phone.sizes} type="image/avif" />}
        <source srcSet={wide.srcSet} sizes={wide.sizes} type="image/avif" />
        <img src={`./scenes/${scene}/poster-desktop.jpg`} alt="" loading="lazy" decoding="async" />
      </picture>
      <div className="stop-body" data-sheet={sheet ? '' : undefined}>
        <h2 id={'stop-' + id}>{title}</h2>
        {children}
      </div>
    </section>
  )
}
