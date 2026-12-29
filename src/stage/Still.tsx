import { posterSet } from '../media/posters.js'
import type { StageWorldId } from '../types/gullylingo'
import { useStills } from './Paper'

/** The finished drawing of a street. Only a device that cannot draw one downloads it. */
export function Still({ scene, className, lazy = false }: { scene: StageWorldId; className: string; lazy?: boolean }) {
  if (!useStills()) return null
  const wide = posterSet(scene, 'desktop'), phone = posterSet(scene, 'mobile')
  return (
    <picture className={className} data-painting={scene} aria-hidden="true">
      <source media="(max-width: 820px)" type="image/avif" srcSet={phone.srcSet} sizes={phone.sizes} />
      <source media="(max-width: 820px)" type="image/webp" srcSet={`./scenes/${scene}/poster-mobile.webp`} />
      <source type="image/avif" srcSet={wide.srcSet} sizes={wide.sizes} />
      <source type="image/webp" srcSet={`./scenes/${scene}/poster-desktop.webp`} />
      <img src={`./scenes/${scene}/poster-desktop.jpg`} alt="" loading={lazy ? 'lazy' : undefined} decoding="async" />
    </picture>
  )
}
