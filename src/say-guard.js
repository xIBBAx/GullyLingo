// A spelling is only shown if it says the word it came from. Machine spelling
// sometimes swaps in another language's word: Odia "lagai" once came back as
// "lagaakar". A learner cannot see that, so this compares the bones of both.
const BLOCKS = [0x0900, 0x0980, 0x0a00, 0x0a80, 0x0b00, 0x0b80, 0x0c00, 0x0c80, 0x0d00]
// Consonants by their place in every Indic block. Voicing and breath are left
// out on purpose, because scripts such as Tamil do not write them.
const BONES = {
  0x15: 'k', 0x16: 'k', 0x17: 'k', 0x18: 'k', 0x19: 'n', 0x1a: 's', 0x1b: 's', 0x1c: 's', 0x1d: 's', 0x1e: 'n',
  0x1f: 't', 0x20: 't', 0x21: 't', 0x22: 't', 0x23: 'n', 0x24: 't', 0x25: 't', 0x26: 't', 0x27: 't', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'p', 0x2c: 'p', 0x2d: 'p', 0x2e: 'n', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 's',
  0x35: 'p', 0x36: 's', 0x37: 's', 0x38: 's', 0x39: 'h', 0x02: 'n', 0x01: 'n', 0x70: 'n',
  0x58: 'k', 0x59: 'k', 0x5a: 'k', 0x5b: 's', 0x5c: 'r', 0x5d: 'r', 0x5e: 'p', 0x5f: 'y'
}
const LETTERS = [[/ng/g, 'nk'], [/x/g, 'ks'], [/n|m/g, 'n'], [/s|j|z|c(?=[eiy])/g, 's'], [/k|q|g|c/g, 'k'], [/t|d/g, 't'], [/p|b|f|v|w/g, 'p'], [/r/g, 'r'], [/l/g, 'l'], [/y/g, 'y'], [/h/g, 'h']]

// Malayalam has six letters of its own for a consonant that ends a word.
const ENDINGS = { 0x7a: 'n', 0x7b: 'n', 0x7c: 'r', 0x7d: 'l', 0x7e: 'l', 0x7f: 'k' }
const NASAL = new Set([0x01, 0x02])

function nativeBones(word, nasals = true, flap = 'r') {
  if (/[a-z]/i.test(word)) return word.split(/(?<=[a-z])(?![a-z])|(?<![a-z])(?=[a-z])/i).map(part => /[a-z]/i.test(part) ? romanBones(part) : nativeBones(part, nasals, flap)).join('')
  // Two rolled letters side by side are said as a "t", with an "r" in Tamil.
  const text = [...word.normalize('NFC').replace(/ற்ற/g, 'ட்ர').replace(/റ്റ/g, 'ട').replace(/ങ്ങ/g, 'ങ്ക').replace(/(?:ൻ്|ന്\u200d?|ൻ)റ/g, 'ന്ട')]
  let bones = ''
  text.forEach((letter, i) => {
    const code = letter.codePointAt(0)
    const block = BLOCKS.find(start => code >= start && code < start + 0x80)
    if (block === undefined) return
    const at = code - block
    if (NASAL.has(at) && !nasals) return
    // A dot below turns these two into a flap, and "ph" into "f".
    const dotted = text[i + 1] && text[i + 1].codePointAt(0) - block === 0x3c
    // Bengali and Odia say this one as "j" unless it leans on another letter.
    const leans = text[i - 1] && text[i - 1].codePointAt(0) - block === 0x4d
    if ((block === 0x0980 || block === 0x0b00) && at === 0x2f && !dotted && !leans) { bones += 's'; return }
    if (block === 0x0b00 && at === 0x71) { bones += 'p'; return }
    bones += (dotted && (at === 0x21 || at === 0x22)) || at === 0x5c || at === 0x5d ? flap : (block === 0x0d00 && ENDINGS[at]) || BONES[at] || ''
  })
  return bones
}

function romanBones(word, glide = false) {
  let left = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  // Two letters that write one sound. Breath after a consonant belongs to it.
  // "aw" may be one vowel, as in "kawn", or two sounds, as in "dawa".
  left = left.replace(/tion/g, 'sn').replace(glide ? /w$/g : /w$|(?<=[ao])w(?=[ad])/g, '').replace(/c+h+|zh/g, 's').replace(/ck/g, 'k').replace(/(?<=[kgjtdpbs])h/g, '')
  for (const [from, to] of LETTERS) left = left.replace(from, to.toUpperCase())
  return left.replace(/[^A-Z]/g, '').toLowerCase()
}
const tidy = bones => bones.replace(/(.)\1+/g, '$1').replace(/[hy]/g, '')

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}
const words = text => text.split(/[\s,.?!।॥;:"“”'’()\-‑–]+/u).filter(Boolean)

// One slip is forgiven in a long word, but never an extra sound. An extra sound
// is how a different word gives itself away.
const near = (x, y) => distance(x, y) <= (x.length > 3 && y.length <= x.length ? 1 : 0)

/** True if a Latin spelling keeps the sounds of the native sentence, word by word. */
export function keepsSounds(native, roman) {
  const a = words(native), b = words(roman)
  if (!a.length || !b.length) return false
  if (a.length === b.length) return a.every((word, i) => {
    // A nasal vowel may be written with an "n" or without, and a flap as "r" or "d".
    return [false, true].some(glide => { const y = tidy(romanBones(b[i], glide)); return [true, false].some(nasals => ['r', 't'].some(flap => near(tidy(nativeBones(word, nasals, flap)), y))) })
  })
  // The words were divided differently. Compare the whole line instead.
  const x = tidy(a.map(word => nativeBones(word)).join('')), y = tidy(b.map(romanBones).join(''))
  return distance(x, y) <= Math.max(1, Math.round(Math.max(x.length, y.length) * .08))
}

const letters = text => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '')
/** How much of one sentence is in another, from 0 to 1, letter by letter. */
export function sameWords(wanted, heard) {
  const a = letters(wanted), b = letters(heard)
  return a && b ? 1 - distance(a, b) / Math.max(a.length, b.length) : 0
}
