import { whenLens } from './lens-door.js'
import { LENS_SCENES } from './lens-scenes.js'
import type { Lens } from './lens'
import type { SceneId } from '../types/gullylingo'

let lens: Lens | null = null
whenLens((found: Lens) => { lens = found })

/** Where to put a slip of paper so that whoever asked can take it. */
function hand(scene: SceneId) {
  const [x, y] = LENS_SCENES[scene][innerWidth <= 820 ? 'mobile' : 'desktop'].face
  const spot = lens?.spot([x - .02, Math.min(.92, y + .24)])
  if (spot) return spot
  const stage = document.querySelector('.cinema-stage')?.getBoundingClientRect()
  return stage && [stage.left + stage.width * .68, stage.top + stage.height * .55]
}

/**
 * The learner's words leave the sheet and go to the person who asked. If they
 * were not understood, they come back.
 */
export function handOver(scene: SceneId, words: string, lang: string, taken: boolean, start?: Element | null, above = Infinity) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const from = start ?? document.querySelector('#input, .dialogue-col.is-selected .col-phrase')
  const to = hand(scene)
  if (!from || !to) return
  // On a phone the paper covers his hand. Then he takes the slip above it.
  to[1] = Math.min(to[1], above)
  const begin = from.getBoundingClientRect()
  const slip = document.createElement('p')
  slip.className = 'handed'
  slip.lang = lang
  slip.ariaHidden = 'true'
  slip.textContent = words
  document.body.append(slip)
  const { offsetWidth: w, offsetHeight: h } = slip
  const x = Math.min(begin.left + w / 2, innerWidth - w / 2), y = begin.top + begin.height / 2
  // How much of the way they go before they are his.
  const at = (way: number, scale: number) => `translate3d(${x + (to[0] - x) * way - w / 2}px, ${y + (to[1] - y) * way - h / 2}px, 0) scale(${scale})`
  const journey = taken
    ? slip.animate([{ transform: at(0, 1), opacity: 1 }, { opacity: 1, offset: .4 }, { transform: at(.62, .8), opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.4, 0, .3, 1)', fill: 'both' })
    : slip.animate([{ transform: at(0, 1), opacity: 1 }, { transform: at(.12, 1), offset: .45 }, { transform: at(0, 1), opacity: 1, offset: .85 }, { transform: at(0, 1), opacity: 0 }], { duration: 760, easing: 'ease-in-out', fill: 'both' })
  void journey.finished.catch(() => {}).then(() => slip.remove())
}
