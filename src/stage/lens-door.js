// A small door in front of the lens. Pages can wait for it here without pulling
// its code into the first download.
let lens = null
const waiting = new Set()

export function openDoor(next) {
  lens = next
  for (const tell of waiting) tell(lens)
  waiting.clear()
}

/** Run once the lens is up, or never on a device without one. */
export function whenLens(tell) {
  if (lens) tell(lens)
  else waiting.add(tell)
  return () => { waiting.delete(tell) }
}
