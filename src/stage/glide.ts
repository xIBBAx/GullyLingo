/**
 * Every planned walk down the page goes through here, so there is one way of
 * moving. Until the slow scroll has arrived, and for anyone who asked for less
 * motion, the browser does it by itself.
 */
type Walk = (to: number, seconds: number) => void
let walk: Walk | null = null
export function openGlide(next: Walk) {
  walk = next
  return () => { if (walk === next) walk = null }
}

/** Go to a place on the page. Without `seconds` the page is there at once. */
export function glideTo(to: number, seconds = 0) {
  const still = !seconds || matchMedia('(prefers-reduced-motion: reduce)').matches
  if (walk) walk(to, still ? 0 : seconds)
  else scrollTo({ top: to, behavior: still ? 'instant' : 'smooth' })
}

/** Go to where a stop's words are in full view. A long way is not walked, because nobody wants to run past everything. */
export function glideToStop(stop: HTMLElement | null | undefined, walking = true) {
  const words = stop?.querySelector<HTMLElement>('.stop-body')
  if (!stop || !words) return
  const top = stop.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(stop).paddingTop)
  // A stop that does not hold still would otherwise start under the phone's navigation.
  const place = top - (getComputedStyle(words).position === 'sticky' ? 0 : 98), screens = Math.abs(place - scrollY) / innerHeight
  glideTo(place, walking && screens < 4 ? 1.1 + screens * .5 : 0)
}
