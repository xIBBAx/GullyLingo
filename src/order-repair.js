// The two details in Mohan's saved exercises. This checks short written replies,
// not pronunciation or open conversation. Never send a learner's text away.
import { completeTea } from './tea-phrases.js'
/** @typedef {{ cups: number, lessSugar: boolean }} Order */
/** @type {Readonly<Order>} */
export const INITIAL_ORDER = Object.freeze({ cups: 2, lessSugar: false })

// Map individual words only. Unrecognised words stay in the sentence and
// prevent a match, including negations, extra items and units like "spoon".
const variants = {
  one: 'एक १ 1 ek',
  two: '२ 2',
  three: 'तीन ३ teen 3',
  do: 'दो',
  both: 'दोनों दोनो dono donon',
  just: 'सिर्फ सिर्फ़ बस sirf bas only',
  hi: 'ही hee',
  cup: 'कप cups',
  cutting: 'कटिंग kating',
  tea: 'चाय chai chaay teas',
  sugar: 'चीनी शक्कर chini cheeni shakkar sakkar',
  less: 'कम kam kum low',
  thoda: 'थोड़ी थोडी थोड़ा थोडा ज़रा जरा thodi thora thori zara',
  kar: 'कर kr',
  karna: 'करना करो karo',
  dena: 'देना',
  de: 'दे',
  dijiye: 'दीजिए दीजिये दीजिएगा दीजियेगा दें deejiye dijie deejiyega dijiyega dein',
  chahiye: 'चाहिए चाहिये chahie',
  dal: 'डाल daal',
  dalna: 'डालना daalna',
  daaliye: 'डालिए डालिये डालें daliye',
  rakhiye: 'रखिए रखिये रखना रखें rakhna',
  wali: 'वाली waali',
  ke: 'के',
  saath: 'साथ sath',
  mein: 'में मे me',
  and: 'और aur',
  nahi: 'नहीं नही nahin',
  ki: 'की',
  jagah: 'जगह',
  bhaiya: 'भैया bhaiyya bhai',
  arey: 'अरे arre',
  haan: 'हाँ हां han ha',
  rukiye: 'रुकिए रुकिये',
  please: 'कृपया pls plz',
  ji: 'जी'
}
/** @type {Map<string, string>} */
const words = new Map()
for (const [word, forms] of Object.entries(variants)) {
  for (const form of forms.split(' ')) words.set(form.normalize('NFC'), word)
}

/**
 * @param {string} text
 * @param {boolean} [allowPair] The two-serving grammar separately verifies both sides.
 */
function normalise(text, allowPair = false) {
  const parts = text.normalize('NFC').toLowerCase()
    .replace(/[,।॥.!，…]+/gu, ' , ')
    .trim().split(/\s+/u).map(part => words.get(part) ?? part)
  while ([',', 'bhaiya', 'arey', 'haan', 'rukiye', 'actually', 'please', 'ji'].includes(parts[0])) parts.shift()
  while ([',', 'bhaiya', 'please', 'ji'].includes(parts[parts.length - 1])) parts.pop()
  const line = parts.join(' ')
  // "One less sugar" might count sugar, not cups. "One, less sugar" separates them.
  if (!allowPair && /^(?:just )?(?:one|two|three|do) (?:less|sugar) /.test(line)) return ''
  return line.replace(/(?: ,)+ /g, ' ').replace(/\bcup of tea\b/g, 'cup tea')
}

/**
 * Only the open menu offers a third cup. The saved two-to-one exercise has
 * recorded responses for its original two quantities.
 * @param {string} phrase
 * @param {boolean} openMenu
 */
function cupsIn(phrase, openMenu) {
  // "do" at the beginning means two. In "ek hi kar do" it is a verb.
  const count = phrase.replace(/ please$/, '')
    .replace(/ (?:kar (?:dijiye|dena|do)|kardo|karna|de (?:do|dijiye)|dena|dijiye|chahiye)$/, '')
  const match = /^(?:make (?:it|that) )?(?:just )?(one|two|three|both|do)(?: hi)?(?: cup)?(?: cutting)?(?: tea)?(?: hi| just)?$/.exec(count)
  if (!match) return null
  if (match[1] === 'three') return openMenu ? 3 : null
  return match[1] === 'one' ? 1 : 2
}

/** @param {string} phrase */
function lowSugar(phrase) {
  const preference = phrase.replace(/^tea mein /, '')
    .replace(/ (?:do|de do|dalna|dal (?:dijiye|do|dena)|daaliye|rakhiye|kar (?:dijiye|do|dena)|karna|chahiye|ke saath)$/, '')
  return /^(?:(?:thoda |a little )?less sugar|sugar (?:thoda )?less)$/.test(preference)
}

/** @param {string} text */
export function readOrderChange(text, openMenu = false) {
  const phrase = normalise(text)
    .replace(/^(?:(?:do|two) (?:nahi|ki jagah)|not two) (?=(?:just )?one(?: |$))/, '')
    .replace(/^((?:just )?one(?: cup)?(?: tea)?) instead of two(?= |$)/, '$1')
  // A serving modifier cannot establish a count. The guided comparison
  // handles it separately and the open menu keeps the previous quantity.
  if (/^(?:just )?one(?: hi)?(?: cup)? mein(?: |$)/.test(phrase)) return null
  const cups = cupsIn(phrase, openMenu)
  if (cups) return { cups }
  if (lowSugar(phrase)) return { lessSugar: true }

  // Accept a count and sweetness in either order, but require the entire reply
  // to match. A lone "one" buried inside a longer request proves nothing.
  const parts = phrase.split(' ')
  for (let i = 1; i < parts.length; i++) {
    const left = parts.slice(0, i).join(' ')
    const right = parts.slice(i).join(' ')
    const quantity = cupsIn(left, openMenu)
    if (quantity && lowSugar(right.replace(/^(?:with|mein|and) /, ''))) {
      return { cups: quantity, lessSugar: true }
    }
    if (lowSugar(left)) {
      const amount = cupsIn(right.replace(/^(?:and|wali) /, ''), openMenu)
      if (amount) return { cups: amount, lessSugar: true }
    }
  }
  return null
}

/**
 * Apply one turn without mutating the previous order. A partial answer can
 * complete either detail first. An unsupported turn never advances the scene.
 * @param {string} text
 * @param {Readonly<Order>} [previous]
 * @returns {{ order: Order, ready: boolean, feedback: string }}
 */
export function checkOrderReply(text, previous = INITIAL_ORDER) {
  const change = typeof text === 'string' && text.length <= 200 && readOrderChange(text)
  if (!change) return {
    order: previous,
    ready: false,
    feedback: 'I couldn’t check that reply. Try one detail at a time, like “ek hi” for just one.'
  }
  const order = { ...previous, ...change }
  const ready = order.cups === 1 && order.lessSugar
  const feedback = ready ? 'One chai with less sugar. Listen for both details in Mohan’s reply.'
    : order.cups === 1 ? 'One cup. How much sugar? Try “cheeni kam” for less sugar.'
    : order.lessSugar ? 'Less sugar, still two cups. Try “ek hi” for just one.'
    : 'Two cups. Change the count with “ek hi”, then ask for less sugar.'
  return { order, ready, feedback }
}

// "Ek hi" changes the order to a single tea. "Ek mein" indicates which
// of the two teas gets less sugar. Preserve the distinction across replies.
// Never infer the intended phrase from the task the learner was given.
/** @typedef {'one' | 'split' | 'both'} TeaChoice */
/** @typedef {{ cups: number, lessSugar: boolean, choice: TeaChoice | null }} TeaTurn */
/** @type {Readonly<TeaTurn>} */
export const START_TEA = Object.freeze({ ...INITIAL_ORDER, choice: null })

/**
 * @param {string} text
 * @param {Readonly<TeaTurn>} [previous]
 * @returns {{ order: Readonly<TeaTurn>, result: TeaChoice | null }}
 */
export function applyTeaReply(text, previous = START_TEA) {
  const short = applyShortReply(text, previous)
  if (short.order !== previous || typeof text !== 'string' || text.length > 200) return short
  const phrase = normalise(text)
  const choice = completeTea(phrase || normalise(text, true), !phrase)
  if (!choice) return short
  return { order: { cups: choice === 'one' ? 1 : 2, lessSugar: true, choice }, result: choice }
}

/**
 * @param {string} text
 * @param {Readonly<TeaTurn>} previous
 * @returns {{ order: Readonly<TeaTurn>, result: TeaChoice | null }}
 */
function applyShortReply(text, previous) {
  const unchanged = { order: previous, result: null }
  if (typeof text !== 'string' || text.length > 200) return unchanged
  const phrase = normalise(text)
    .replace(/^((?:less sugar|sugar (?:thoda )?less)) ((?:one|both)(?: cup)? mein)$/, '$2 $1')
    .replace(/^less sugar (in (?:one|both)(?: cup)?)$/, '$1 less sugar')
  if (!phrase) return unchanged
  // A final clause may explicitly leave the second cup at regular sweetness.
  const scope = /^(?:(?:just )?one(?: hi)?(?: cup)?(?: cutting)?(?: tea)? mein|in (?:just )?one(?: cup)?|both(?: cup| tea)?(?: mein)?|in both(?: cup| tea)?)(?: (.*))?$/u.exec(phrase)
  let choice = previous.choice
  let lessSugar = previous.lessSugar
  let cups = previous.cups
  if (scope) {
    const both = /^(?:in )?both\b/.test(phrase)
    const clause = (scope[1] || '').replace(/^with (?=less sugar$)/, '')
    const sweet = both ? clause : clause.replace(/ (?:and )?(?:दूसरी|दूसरे|doosri|dusri|doosre|dusre) mein (?:normal|नॉर्मल|नार्मल)(?: dal dena| rakhiye)?$/u, '')
    if (sweet && !lowSugar(sweet) && sweet !== 'less') return unchanged
    if (clause && !sweet) return unchanged
    lessSugar ||= Boolean(sweet)
    choice = both ? 'both' : 'split'
    cups = 2
  } else {
    const change = readOrderChange(text)
    if (!change) return unchanged
    if (change.cups) {
      cups = change.cups
      choice = cups === 1 ? 'one' : change.lessSugar ? 'both' : null
    }
    lessSugar ||= Boolean(change.lessSugar)
  }
  return { order: { cups, lessSugar, choice }, result: lessSugar ? choice : null }
}
