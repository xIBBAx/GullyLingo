// Every street starts as a drawing. A line that is understood colours in a third
// of it, and the colour stays on this device. Three places in ten languages make
// thirty streets.
const KEY = 'gullylingo-colours'
export const LINES = 3

export function readColours() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return Object.fromEntries(Object.entries(saved).filter(([street, lines]) => /^[a-z]{2}-(chai|auto|pharmacy)$/.test(street) && [1, 2, 3].includes(lines)))
  } catch { return {} }
}

/** Colour never goes away again, so the higher number wins. */
export function addColour(colours, street, lines) {
  if (lines <= (colours[street] ?? 0)) return colours
  const next = { ...colours, [street]: Math.min(LINES, lines) }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* It still lasts for this visit. */ }
  return next
}

export const finishedStreets = colours => Object.values(colours).filter(lines => lines === LINES).length
