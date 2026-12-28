import { useEffect, useState, type RefObject } from 'react'

/**
 * Some stops hold still while you keep scrolling. This says how far through that
 * hold you are: 0 at the start, then 1 to `steps`, and one more when it is over.
 */
export function useHold(inside: RefObject<HTMLElement | null>, steps: number) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const body = inside.current?.closest<HTMLElement>('.stop-body')
    const stop = body?.closest<HTMLElement>('.stop')
    if (!body || !stop) return
    let frame = 0
    const read = () => {
      frame = 0
      const box = stop.getBoundingClientRect()
      const before = parseFloat(getComputedStyle(stop).paddingTop)
      const rest = parseFloat(getComputedStyle(body).top) || 0
      const hold = box.height - before - body.offsetHeight
      const at = hold > 60 && getComputedStyle(body).position === 'sticky' ? (rest - box.top - before) / hold : 0
      // The first tenth belongs to the words you arrive at.
      setStep(at < .1 ? 0 : at >= .985 ? steps + 1 : 1 + Math.min(steps - 1, Math.floor((at - .1) / .885 * steps)))
    }
    const ask = () => { frame ||= requestAnimationFrame(read) }
    ask()
    window.addEventListener('scroll', ask, { passive: true })
    window.addEventListener('resize', ask)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask) }
  }, [inside, steps])
  return step
}
