import { useEffect, type RefObject } from 'react'

interface Paper { box: HTMLElement; angle: number; speed: number; loose: number; way: number; pushes: { at: number; by: number }[] }

/**
 * Paper that hangs from a pin swings when the street moves past it, when a hand
 * brushes it, and when somebody taps nearby. One loop moves every [data-hang] on
 * the walk and stops as soon as they all hang still.
 */
export function useSway(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const walk = root.current
    if (!walk || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const papers: Paper[] = [...walk.querySelectorAll<HTMLElement>('[data-hang]')]
      .map((box, i) => ({ box, angle: 0, speed: 0, loose: .75 + i * 5 % 7 * .08, way: i % 2 ? 1 : -1, pushes: [] }))
    const near = new Set<Paper>()
    let frame = 0, last = 0, top = scrollY

    function move(now: number) {
      const dt = Math.min(.03, Math.max(.001, (now - last) / 1000))
      last = now
      let swinging = false
      for (const paper of near) {
        paper.pushes = paper.pushes.filter(push => push.at > now || (paper.speed += push.by, false))
        paper.speed += (-58 / paper.loose * paper.angle - 2.4 * paper.speed) * dt
        paper.angle = Math.max(-12, Math.min(12, paper.angle + paper.speed * dt))
        if (Math.abs(paper.angle) < .04 && Math.abs(paper.speed) < .5 && !paper.pushes.length) paper.angle = paper.speed = 0
        else swinging = true
        paper.box.style.rotate = paper.angle ? paper.angle.toFixed(2) + 'deg' : ''
      }
      frame = swinging ? requestAnimationFrame(move) : 0
    }
    const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(move) } }
    const watcher = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        const paper = papers.find(({ box }) => box === target)!
        if (isIntersecting) near.add(paper)
        else near.delete(paper)
      }
    }, { rootMargin: '10% 0px' })
    for (const { box } of papers) watcher.observe(box)

    const passing = () => {
      const by = Math.max(-70, Math.min(70, scrollY - top))
      top = scrollY
      if (!near.size || !by) return
      for (const paper of near) paper.speed += by * .42 * paper.loose * paper.way
      wake()
    }
    // A tap sends the same wave through the paper that the lens sends through the street.
    const tap = (event: MouseEvent) => {
      if (!event.detail || !near.size) return
      const now = performance.now()
      for (const paper of near) {
        const box = paper.box.getBoundingClientRect()
        const across = box.left + box.width / 2 - event.clientX
        const far = Math.hypot(across, box.top + box.height / 2 - event.clientY)
        paper.pushes.push({ at: now + far / (innerHeight * .95) * 1000, by: (across < 0 ? -1 : 1) * 85 / (1 + far / 420) })
      }
      wake()
    }
    const brush = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !(event.target instanceof Element)) return
      const box = event.target.closest('[data-hang]')
      const paper = box && papers.find(other => other.box === box)
      if (!paper) return
      paper.speed += Math.max(-26, Math.min(26, event.movementX)) * .7
      wake()
    }
    window.addEventListener('scroll', passing, { passive: true })
    window.addEventListener('click', tap, { passive: true })
    walk.addEventListener('pointermove', brush, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
      window.removeEventListener('scroll', passing)
      window.removeEventListener('click', tap)
      walk.removeEventListener('pointermove', brush)
    }
  }, [root])
}
