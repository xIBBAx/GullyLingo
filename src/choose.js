// The keyboard side of our own dropdown, kept apart from the page so it can be
// tested. It follows the select-only combobox pattern from the ARIA guide.
const PAGE = 5

/** Where a movement key leads, or null if the key does not move. */
export function stepOption(key, from, count) {
  const last = count - 1
  const to = { ArrowDown: from + 1, ArrowUp: from - 1, PageDown: from + PAGE, PageUp: from - PAGE, Home: 0, End: last }[key]
  return to === undefined ? null : Math.max(0, Math.min(last, to))
}

const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()

/**
 * The option that matches what has been typed. One letter pressed again and
 * again walks through everything that starts with it. Names match in the
 * reader's alphabet or in the script they are written in.
 */
export function typedOption(options, typed, from) {
  const text = plain(typed)
  if (!text) return null
  const same = [...text].every(letter => letter === [...text][0])
  const query = same ? [...text][0] : text
  // A longer word may still match where we are. A single letter moves on.
  const start = same ? from + 1 : from
  for (let i = 0; i < options.length; i++) {
    const at = (start + i) % options.length
    const { text: name, note, noteLang } = options[at]
    if (plain(name).startsWith(query) || (noteLang && plain(note).startsWith(query))) return at
  }
  return null
}

/**
 * Where the list goes. The chosen line sits exactly over the word that was
 * tapped, so nothing jumps away from the finger or the eye. Near an edge the
 * list slides just far enough to stay on the screen.
 */
export function placeList({ word, row, list, screen, gutter, margin = 8 }) {
  const height = Math.min(list.height, screen.height - 2 * margin)
  const wanted = word.top + word.height / 2 - (row.top + row.height / 2)
  const lowest = screen.height - margin - height
  const top = Math.max(margin, Math.min(wanted, lowest))
  const left = Math.max(margin, Math.min(word.left - gutter, screen.width - margin - list.width))
  // A long list scrolls instead, to keep the chosen line under the pointer.
  const scroll = Math.max(0, Math.min(list.height - height, top - wanted))
  // The part of the list already covering the word. It unrolls from here.
  const from = Math.max(0, Math.min(height - row.height, row.top - scroll))
  return { top, left, height, scroll, from, to: Math.max(0, height - from - row.height) }
}
