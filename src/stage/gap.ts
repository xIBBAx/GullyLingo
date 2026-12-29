import { formNow, frameFor, frameInGap, isWide } from './frames.js'
import type { Frame } from './lens'
import type { Form } from './films'
import type { StageWorldId } from '../types/gullylingo'

/** Where the paper begins. A phone's header scrolls away with the page, and a larger screen keeps its own. */
function underHeader(start: number) {
  const phone = document.querySelector<HTMLElement>('.mobile-header-shell')?.offsetHeight ?? 0
  if (phone) return start + scrollY < phone + 4 ? phone : 6
  return document.querySelector<HTMLElement>('.desktop-header-wrap')?.offsetHeight ?? 0
}

/** The largest piece of blank paper above, between or under some words, in pixels from `start`. */
function freePaper(words: Iterable<HTMLElement>, start: number, high: number): [number, number] {
  let from = underHeader(start), best: [number, number] = [from, from]
  const keep = (to: number) => { if (to - from > best[1] - best[0]) best = [from, to] }
  const letters = document.createRange()
  for (const item of words) {
    if (item.closest('header, [data-over]')) continue
    const box = item.getBoundingClientRect(), top = box.top - start
    if (!box.height || top > high) continue
    keep(top - 14)
    // The letters of a large title reach further down than its box.
    letters.selectNodeContents(item)
    from = Math.max(from, box.bottom - start + 10, item.matches('h1, h2') ? letters.getBoundingClientRect().bottom - start + 14 : 0)
  }
  keep(high - 24)
  return best
}

/**
 * On a wide page every drawing has its place. A word that stands in it has the
 * room between what is written above it and what is written below. If the title
 * pushes it down, it stands a little lower.
 */
function between(frame: Frame, words: Iterable<HTMLElement>, start: number): Frame {
  if (!frame.word) return frame
  const [left, foot, across, tall] = frame.word, middle = foot - tall / 2
  let top = foot - tall, floor = 1
  const lines = document.createRange()
  for (const item of words) {
    // A title of two lines leaves half its box empty, so ask how far its letters go.
    lines.selectNodeContents(item)
    const box = (item.matches('h1, h2') ? lines : item).getBoundingClientRect()
    // Words that only touch the side of its room are beside it.
    const shared = Math.min(box.right / innerWidth, left + across) - Math.max(box.left / innerWidth, left)
    if (!box.height || shared < across * .2 || item.closest('header, [data-over]')) continue
    const begin = (box.top - start) / innerHeight, end = (box.bottom - start) / innerHeight
    if (begin + end < 2 * middle) top = Math.max(top, end + 30 / innerHeight)
    else floor = Math.min(floor, begin - 24 / innerHeight)
  }
  const low = Math.min(floor, foot + (top - foot + tall) * .6)
  return { ...frame, word: [left, low, across, Math.max(tall * .4, low - top)] }
}

/** How a painting lies on the page, given the words that are there. `start` is where the page begins. */
export function frameAmong(stop: string, scene: StageWorldId, words: Iterable<HTMLElement>, start: number): { form: Form; frame: Frame } {
  const form = formNow() as Form
  if (isWide()) return { form, frame: between(frameFor(stop as 'lab'), words, start) }
  const page = { width: innerWidth, height: innerHeight }
  return { form, frame: frameInGap(stop, scene, page, freePaper(words, start, page.height)) }
}
