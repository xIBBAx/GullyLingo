import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { notOnFrame, onFrame } from './clock'
import { openGlide } from './glide'

// A turn of the wheel goes a little less far than usual, and the page comes to
// rest by itself. However hard the wheel is spun, the page never runs further
// ahead of the eye than this many screens, so nobody misses a street.
const SPEED = .8, FOLLOW = .075, AHEAD = .9

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const walking = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2

/** A slow, even walk down the page. Lenis does the walking, on the page's one clock. */
export function slowScroll() {
  const lenis: Lenis = new Lenis({
    lerp: FOLLOW,
    wheelMultiplier: SPEED,
    smoothKeyboard: true,
    // A list that scrolls by itself keeps the wheel, and so does everything in a dialog.
    allowNestedScroll: true,
    prevent: node => node instanceof HTMLDialogElement,
    // The page grows while it is read. Never stop at where it used to end.
    naiveDimensions: true,
    virtualScroll(turn) {
      const { event } = turn
      // Home, End and anyone who asked for less motion get exactly what their browser does.
      if (calm.matches || event instanceof KeyboardEvent && ['Home', 'End'].includes(event.key)) return false
      if (event.type.startsWith('touch') || !turn.deltaY) return true
      const ahead = lenis.targetScroll - lenis.animatedScroll, way = Math.sign(turn.deltaY)
      // Turning round takes effect at once.
      if (ahead * way < 0) turn.deltaY -= ahead
      else turn.deltaY = way * Math.max(.01, Math.min(Math.abs(turn.deltaY), innerHeight * AHEAD - Math.abs(ahead)))
      return true
    }
  })
  const moving = () => lenis.isScrolling === 'smooth'

  function step(now: number) {
    // Something else moved the page: a key, a link, a found word, the scroll bar. Go on from there.
    if (moving() && Math.abs(lenis.actualScroll - lenis.animatedScroll) > 2) lenis.reset()
    // After a long frame the page carries on. It does not jump to catch up.
    lenis.time = Math.max(lenis.time, now - 50)
    lenis.raf(now)
    if (moving()) onFrame('scroll', step)
  }
  function start() {
    if (!moving()) lenis.time = performance.now() - 1000 / 60
    onFrame('scroll', step)
  }
  lenis.on('virtual-scroll', start)
  const close = openGlide((to, seconds) => {
    lenis.reset()
    start()
    lenis.scrollTo(to, seconds ? { force: true, duration: seconds, easing: walking } : { force: true, immediate: true })
  })
  return () => { close(); notOnFrame('scroll', step); lenis.destroy() }
}
