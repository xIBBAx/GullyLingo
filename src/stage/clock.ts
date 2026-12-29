/**
 * Everything that moves on the page shares this one clock and takes turns: first
 * the page is scrolled, then the walk looks where its stops are now, and only then
 * is the street drawn. So a drawing cannot fall behind the words that lie on it.
 */
const TURNS = ['scroll', 'walk', 'draw'] as const
type Turn = typeof TURNS[number]
type Go = (now: number) => void

const asked: Record<Turn, Set<Go>> = { scroll: new Set(), walk: new Set(), draw: new Set() }
let frame = 0

function run(now: number) {
  frame = 0
  for (const turn of TURNS) {
    const all = [...asked[turn]]
    asked[turn].clear()
    for (const go of all) go(now)
  }
}

/** Do this once, in its turn, before the page is next painted. Asking twice changes nothing. */
export function onFrame(turn: Turn, go: Go) {
  asked[turn].add(go)
  frame ||= requestAnimationFrame(run)
}
export function notOnFrame(turn: Turn, go: Go) { asked[turn].delete(go) }
