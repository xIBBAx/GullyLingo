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
 * The learner's words leave the sheet on a slip of paper and go to the person
 * who asked. If they were not understood, the slip comes back.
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
  const at = (x: number, y: number, scale: number, turn: number) => `translate3d(${x - w / 2}px, ${y - h / 2}px, 0) rotate(${turn}deg) scale(${scale})`
  const x = Math.min(begin.left + w / 2, innerWidth - w / 2), y = begin.top + begin.height / 2
  const lift = Math.min(y, to[1]) - innerHeight * .07
  const away = [
    { transform: at(x, y, 1, 0), easing: 'cubic-bezier(.3, 0, .5, 1)' },
    { transform: at(x + (to[0] - x) * .45, lift, .92, -5), easing: 'cubic-bezier(.45, 0, .3, 1)' },
    { transform: at(to[0], to[1], .5, 4) }
  ]
  const journey = taken
    ? slip.animate([...away.map(step => ({ ...step, opacity: 1 })), { transform: at(to[0], to[1] + 10, .44, 7), opacity: 0 }].map((step, i) => ({ ...step, offset: [0, .42, .86, 1][i] })), { duration: 1050, fill: 'both' })
    : slip.animate([...away, away[1], { ...away[0], opacity: 0 }], { duration: 1500, fill: 'both' })
  if (taken) window.setTimeout(() => lens?.touchAt(to[0], to[1]), 880)
  void journey.finished.catch(() => {}).then(() => slip.remove())
}
