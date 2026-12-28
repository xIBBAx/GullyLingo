// Spell an Indian line in English letters, by rule, on the device. Sarvam's
// spelling comes first. When that one says another word, this one is used.
// The nine scripts share one layout in Unicode, so they can share one table.
const START = { hi: 0x0900, mr: 0x0900, bn: 0x0980, pa: 0x0a00, gu: 0x0a80, od: 0x0b00, ta: 0x0b80, te: 0x0c00, kn: 0x0c80, ml: 0x0d00 }
const VOWELS = { 0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'ee', 0x09: 'u', 0x0a: 'oo', 0x0b: 'ri', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au' }
const SIGNS = { 0x3e: 'aa', 0x3f: 'i', 0x40: 'ee', 0x41: 'u', 0x42: 'oo', 0x43: 'ri', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au' }
const CONSONANTS = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'ng', 0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'ny',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n', 0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'ph', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'zh',
  0x35: 'v', 0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h', 0x58: 'k', 0x59: 'kh', 0x5a: 'g', 0x5b: 'z', 0x5c: 'd', 0x5d: 'dh', 0x5e: 'f', 0x5f: 'y'
}
const DOTTED = { k: 'k', kh: 'kh', g: 'g', j: 'z', ph: 'f', d: 'd', dh: 'dh', y: 'y', s: 'sh', l: 'l' }
const CHILLU = { 0x7a: 'n', 0x7b: 'n', 0x7c: 'r', 0x7d: 'l', 0x7e: 'l', 0x7f: 'k' }
const VIRAMA = 0x4d, NUKTA = 0x3c
// These languages write a short "a" that nobody says.
const DROPS = new Set(['hi', 'mr', 'gu', 'pa', 'bn'])

/** One word as a list of sounds: { c: consonant or '', v: vowel, inherent: whether the vowel was only implied }. */
function sounds(word, lang) {
  const start = START[lang], out = []
  const letters = [...word.normalize('NFC')]
  for (let i = 0; i < letters.length; i++) {
    const at = letters[i].codePointAt(0) - start
    const next = () => (letters[i + 1]?.codePointAt(0) ?? 0) - start
    const last = out.at(-1)
    if (CONSONANTS[at] || (lang === 'od' && at === 0x71)) {
      let c = at === 0x71 ? 'w' : CONSONANTS[at], place = at
      if (next() === NUKTA) { c = lang === 'bn' && c === 'd' ? 'r' : DOTTED[c] ?? c; place = c === 'y' ? 0x5f : at; i++ }
      out.push({ c, v: lang === 'bn' ? 'o' : 'a', inherent: true, at: place })
    } else if (SIGNS[at] && last) {
      last.v = SIGNS[at]
      last.inherent = false
    } else if (at === VIRAMA && last) { last.v = ''; last.inherent = false; last.joined = true }
    else if (VOWELS[at]) out.push({ c: '', v: lang === 'bn' && at === 0x05 ? 'o' : VOWELS[at], inherent: false, at })
    else if (lang === 'ml' && CHILLU[at]) out.push({ c: CHILLU[at], v: '', inherent: false, at, end: true })
    else if (lang === 'bn' && at === 0x4e) out.push({ c: 't', v: '', inherent: false, at })
    else if (at === 0x02 || at === 0x70) out.push({ nasal: true, c: '', v: '' })
    else if (at === 0x01 && lang !== 'bn') out.push({ nasal: true, c: '', v: '' })
    else if (at === 0x71 && lang === 'pa') out.push({ double: true, c: '', v: '' })
    else if (/[a-z0-9]/i.test(letters[i])) out.push({ c: letters[i], v: '', inherent: false, plain: true })
  }
  return out
}

const LIPS = /^[pbm]/
function spellWord(word, lang) {
  const all = sounds(word, lang)
  if (!all.length) return word
  // An unspoken "a" at the end of a word, then in the middle, from the right.
  if (DROPS.has(lang)) {
    const spoken = all.filter(s => s.v)
    const last = all.at(-1)
    if (last.inherent && spoken.length > 1 && !(lang !== 'hi' && lang !== 'pa' && all.at(-2)?.v === '' && all.at(-2)?.c)) last.v = ''
    for (let i = all.length - 2; i > 0; i--) if (all[i].inherent && all[i].v && all[i - 1].v && all[i + 1].c && all[i + 1].v && !(i === 1 && !all[0].c && all[0].v === 'a')) all[i].v = ''
  }
  const text = []
  all.forEach((s, i) => {
    const before = all[i - 1], after = all[i + 1]
    if (s.nasal) return text.push(after?.c ? (LIPS.test(after.c) ? 'm' : 'n') : 'te kn ml'.includes(lang) ? 'm' : lang === 'gu' || lang === 'mr' ? '' : 'n')
    if (s.double) return text.push(after?.c?.[0] ?? '')
    let { c } = s
    if (lang === 'ta') c = tamil(s, before, after, i)
    if (lang === 'ml') c = malayalam(s, before, after)
    // Bengali and Odia say this letter as "j", except when it leans on another one.
    if ((lang === 'od' || lang === 'bn') && s.at === 0x2f && !before?.joined) c = 'j'
    if (lang === 'bn' && s.at === 0x2c && before?.joined && before.c !== 'm') c = 'w'
    // A nose sound before a "k" or a "g" is just an "n".
    if (s.at === 0x19 && !s.v && after && after.at >= 0x15 && after.at <= 0x18) c = 'n'
    let { v } = s
    // Malayalam closes a word with a short "u" that the script writes as nothing.
    if (lang === 'ml' && !v && !after && !s.end && !s.plain) v = 'u'
    // Long vowels that end a word are written short, the way people type them.
    if (!after && (c || i)) v = v === 'aa' ? 'a' : v === 'ee' ? 'i' : v
    // Two vowels in a row slide into each other.
    if (!c && before && !s.plain) {
      if (v === 'e' && /^(?:i|ee)$/.test(before.v)) { v = 'ye'; if (before.v === 'ee') text.push(text.pop().replace(/ee$/, 'i')) }
      else if (/^[ei]/.test(v) && before.v === 'e') v = 'i'
      else if (v === 'a' && before.v === 'aa') v = ''
    }
    text.push(c + v)
  })
  let spelled = text.join('').replace(/([a-z]h)\1/g, (_, x) => x[0] + x).replace(/aay$/, 'ai').replace(/aay(?=[^aeiouy])/g, 'aai').replace(/ngn+g/g, 'ng')
  if (lang === 'bn') spelled = spelled.replace(/oy(?=a)/g, 'ow')
  spelled = spelled.replace(/^m[ei]+t+aa?r/, 'meter').replace(/^rod(?=$|er|in|aj)/, 'road')
  if (lang === 'ml') spelled = spelled.replace(/nych/g, 'nch').replace(/tth/g, 'th')
  return LOANS.find(([sound, , where]) => sound.test(spelled) && (!where || where.includes(lang)))?.[1] ?? spelled
}
// A few English words everybody already knows how to spell.
const LOANS = [[/^(?:aa?t+o|oto)$/, 'auto'], [/^roddu$/, 'road'], [/^pl(?:ee|i)[szj]$/, 'please'], [/^b[ai]s$/, 'bus', 'ta te kn ml od'], [/^ph?(?:ee|u|oo)t$/, 'feet'], [/^t(?:ee|i)$/, 'tea', 'ta te kn']]

// Tamil has one letter for a hard and a soft sound. Its place decides.
function tamil({ c, at }, before, after, i) {
  const nasal = before && !before.v && ['ng', 'ny', 'n', 'm'].includes(before.c)
  const doubled = (before && !before.v && before.at === at) || (after && after.at === at)
  const between = before?.v
  if (at === 0x15) return nasal || (between && !doubled) ? 'g' : 'k'
  if (at === 0x1a) return nasal ? 'j' : doubled ? 'ch' : 's'
  if (at === 0x1f) return nasal || (between && !doubled) ? 'd' : 't'
  if (at === 0x24) return nasal || (between && !doubled) ? 'dh' : 'th'
  if (at === 0x2a) return nasal || (between && !doubled) ? 'b' : 'p'
  if (at === 0x31 && before && !before.v) return before.at === 0x31 ? 'r' : 'dr'
  if (at === 0x31 && after?.at === 0x31) return 't'
  if (at === 0x19 && after?.at === 0x15) return 'n'
  if (at === 0x1e && after?.at === 0x1a) return 'n'
  return c
}
function malayalam({ c, at }, before, after) {
  if (at === 0x31 && ((before && !before.v && before.at === 0x31) || after?.at === 0x31)) return 't'
  if (at === 0x31 && before && !before.v && (before.at === 0x28 || before.at === 0x7b)) return 't'
  if (at === 0x24) return 'th'
  if (at === 0x1f && before && (before.v || before.at === 0x23) && after?.at !== 0x1f) return 'd'
  return c
}

/** @param {string} text @param {string} lang */
export function spellOut(text, lang) {
  if (!START[lang]) return text
  // Every Indian script has its own digits, ten in a row from its own zero.
  const line = text.replace(/[^\P{Nd}0-9]/gu, digit => String((digit.codePointAt(0) - 6) % 16)).replace(/\s*[।॥|]+/g, '.').split(/(\s+)/).map(part => /\s/.test(part) ? ' ' : part.replace(/^([^\p{L}\p{M}\p{N}]*)(.*?)([^\p{L}\p{M}\p{N}]*)$/u, (_, a, word, b) => a + word.split(/([\p{P}]+)/u).map((w, i) => i % 2 ? w : w && spellWord(w, lang)).join('') + b)).join('').trim()
  return line.replace(/(^|[.?!]\s+)(\p{Ll})/gu, (_, gap, letter) => gap + letter.toUpperCase())
}
