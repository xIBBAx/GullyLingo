// Mohan's stall, for anyone who wants to order in their own words. Shared by the
// page, the Worker and the local server. Sarvam 105B plays Mohan. It writes down
// every cup on its own, because in our test "two of them without sugar" went
// wrong more often when it only kept a quantity.

export const MENU = { cutting: 10, full: 20 }
export const SUGARS = ['usual', 'less', 'none']
export const MAX_CUPS = 12
export const MAX_TURNS = 4

/** What the cups cost. The page adds this up itself and never asks a model to. */
export const addUp = cups => cups.reduce((sum, cup) => sum + MENU[cup.size], 0)

export function stallPrompt(language) {
  return `You are Mohan. You run a small tea stall in Mumbai. A customer is talking to you in ${language}.

You sell only two things:
- cutting chai, a small glass, ${MENU.cutting} rupees
- full chai, a big glass, ${MENU.full} rupees
"Chai" or "tea" with no size means cutting chai. Sugar is "usual" unless they say otherwise. If they ask for anything else, say you only sell chai. You never sell more than ${MAX_CUPS} cups to one person.

Write down every cup on the counter, one entry for each cup, after what the customer just said.
- "Two teas" is two entries.
- "Two more" adds entries. "Cancel one" removes one. "Just one" or "make it one" leaves only one entry.
- "Make it a full one" changes the size of a cup that is already there.
- "Without sugar in one of them" changes one entry and keeps the others.
- Asking what something costs, or for something you do not sell, changes nothing.
- Never add a cup they did not ask for.

Reply as people really talk at a stall: one short friendly sentence in everyday ${language}, in ${language} script. Speak only about tea. If they ask how much it all comes to, add it up and tell them.

Answer with one JSON object and nothing else:
{"cups":[{"size":"cutting" or "full","sugar":"usual" or "less" or "none"}],"bill":the rupees you tell them for the whole order, or null if they did not ask,"say":"your sentence in ${language}","english":"what it means"}`
}

const isText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max

function readCups(value) {
  if (!Array.isArray(value) || value.length > 40) return null
  const cups = value.map(cup => ({ size: cup?.size, sugar: cup?.sugar ?? 'usual' }))
  return cups.every(cup => Object.hasOwn(MENU, cup.size) && SUGARS.includes(cup.sugar)) ? cups.slice(0, MAX_CUPS) : null
}

/**
 * Read what the model wrote. Anything that is not a counter, a sentence and its
 * meaning counts as no answer. The amount is kept exactly as he said it, wrong
 * or not. Checking it is the exercise.
 * @returns {{ cups: { size: string, sugar: string }[], bill: number | null, say: string, english: string } | null}
 */
export function readStall(raw) {
  let value = raw
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')) } catch { return null }
  }
  const cups = readCups(value?.cups)
  if (!cups || !isText(value.say, 160) || !isText(value.english, 240)) return null
  const bill = Number(value.bill)
  return { cups, bill: Number.isInteger(bill) && bill > 0 && bill <= 1000 ? bill : null, say: value.say.trim(), english: value.english.trim() }
}

/** The conversation so far, in the words the model itself would have used. */
export function stallMessages(language, turns, said) {
  if (!isText(said, 200)) throw new RangeError('Nothing was said')
  if (!Array.isArray(turns) || turns.length > MAX_TURNS) throw new RangeError('Too many turns')
  const past = turns.flatMap(turn => {
    const answer = readStall(turn)
    if (!answer || !isText(turn.you, 200)) throw new RangeError('Not a turn at this stall')
    return [{ role: 'user', content: turn.you.trim() }, { role: 'assistant', content: JSON.stringify(answer) }]
  })
  return [{ role: 'system', content: stallPrompt(language) }, ...past, { role: 'user', content: said.trim() }]
}

// Amounts as people say them. He mixes words and digits, sometimes in one sentence.
const WORDS = {
  hi: { 5: 'पाँच पांच', 10: 'दस', 15: 'पंद्रह पन्द्रह', 20: 'बीस', 25: 'पच्चीस', 30: 'तीस', 35: 'पैंतीस', 40: 'चालीस', 45: 'पैंतालीस', 50: 'पचास', 60: 'साठ', 70: 'सत्तर', 80: 'अस्सी', 90: 'नब्बे', 100: 'सौ' },
  mr: { 5: 'पाच', 10: 'दहा', 15: 'पंधरा', 20: 'वीस', 25: 'पंचवीस', 30: 'तीस', 35: 'पस्तीस', 40: 'चाळीस', 45: 'पंचेचाळीस', 50: 'पन्नास', 60: 'साठ', 70: 'सत्तर', 80: 'ऐंशी', 90: 'नव्वद', 100: 'शंभर' },
  ta: { 5: 'ஐந்து அஞ்சு', 10: 'பத்து', 15: 'பதினைந்து பதினஞ்சு', 20: 'இருபது இருவது', 30: 'முப்பது', 40: 'நாற்பது நாப்பது', 50: 'ஐம்பது அம்பது', 60: 'அறுபது அறுவது', 70: 'எழுபது எழுவது', 80: 'எண்பது எம்பது', 90: 'தொண்ணூறு', 100: 'நூறு நூற்றி' },
  kn: { 5: 'ಐದು', 10: 'ಹತ್ತು', 15: 'ಹದಿನೈದು', 20: 'ಇಪ್ಪತ್ತು', 30: 'ಮೂವತ್ತು', 40: 'ನಲವತ್ತು ನಲ್ವತ್ತು', 50: 'ಐವತ್ತು', 60: 'ಅರವತ್ತು', 70: 'ಎಪ್ಪತ್ತು', 80: 'ಎಂಬತ್ತು', 90: 'ತೊಂಬತ್ತು', 100: 'ನೂರು ನೂರ' },
  te: { 5: 'ఐదు', 10: 'పది', 15: 'పదిహేను', 20: 'ఇరవై', 30: 'ముప్పై', 40: 'నలభై', 50: 'యాభై', 60: 'అరవై', 70: 'డెబ్బై', 80: 'ఎనభై', 90: 'తొంభై', 100: 'వంద నూట' },
  ml: { 5: 'അഞ്ച്', 10: 'പത്ത്', 15: 'പതിനഞ്ച്', 20: 'ഇരുപത്', 30: 'മുപ്പത്', 40: 'നാല്പത് നാൽപത് നാൽപ്പത്', 50: 'അമ്പത് അൻപത്', 60: 'അറുപത്', 70: 'എഴുപത്', 80: 'എൺപത്', 90: 'തൊണ്ണൂറ്', 100: 'നൂറ് നൂറ്റി' },
  bn: { 5: 'পাঁচ', 10: 'দশ', 15: 'পনেরো পনের', 20: 'বিশ কুড়ি', 30: 'ত্রিশ তিরিশ', 40: 'চল্লিশ', 50: 'পঞ্চাশ', 60: 'ষাট', 70: 'সত্তর', 80: 'আশি', 90: 'নব্বই', 100: 'একশো একশ' },
  gu: { 5: 'પાંચ', 10: 'દસ', 15: 'પંદર', 20: 'વીસ', 30: 'ત્રીસ', 40: 'ચાલીસ', 50: 'પચાસ', 60: 'સાઠ સાઈઠ', 70: 'સિત્તેર', 80: 'એંસી', 90: 'નેવું', 100: 'સો' },
  pa: { 5: 'ਪੰਜ', 10: 'ਦਸ', 15: 'ਪੰਦਰਾਂ', 20: 'ਵੀਹ', 30: 'ਤੀਹ', 40: 'ਚਾਲੀ', 50: 'ਪੰਜਾਹ', 60: 'ਸੱਠ', 70: 'ਸੱਤਰ', 80: 'ਅੱਸੀ', 90: 'ਨੱਬੇ', 100: 'ਸੌ' },
  od: { 5: 'ପାଞ୍ଚ', 10: 'ଦଶ', 15: 'ପନ୍ଦର', 20: 'କୋଡ଼ିଏ', 30: 'ତିରିଶ', 40: 'ଚାଳିଶ', 50: 'ପଚାଶ', 60: 'ଷାଠିଏ', 70: 'ସତୁରି', 80: 'ଅଶୀ', 90: 'ନବେ', 100: 'ଶହେ' },
  en: { 5: 'five', 10: 'ten', 15: 'fifteen', 20: 'twenty', 25: 'twenty-five', 30: 'thirty', 35: 'thirty-five', 40: 'forty', 45: 'forty-five', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety', 100: 'hundred' }
}
const lookup = Object.fromEntries(Object.entries(WORDS).map(([lang, amounts]) =>
  [lang, Object.fromEntries(Object.entries(amounts).flatMap(([n, words]) => words.normalize('NFC').split(' ').map(word => [word, Number(n)])))]))

// "Five cups" is not an amount. "Five rupees" is.
const RUPEE = /^\s*(?:रुप|रूप|ரூ|ರೂ|రూ|രൂ|টাক|રૂ|રુ|ਰੁ|ਰੂ|ଟଙ୍କ|rupee)/

function amounts(sentence, lang) {
  const known = lookup[lang] ?? {}, text = String(sentence).normalize('NFC').toLowerCase(), found = []
  let hundred = false
  for (const match of text.matchAll(/\p{Nd}+|[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)?/gu)) {
    const [token] = match
    // Every Indian script keeps its digits in one run, starting from its own zero.
    const amount = /^\p{Nd}+$/u.test(token) ? Number([...token].map(d => { const at = d.codePointAt(0); return at < 128 ? d : (at - 6) % 16 }).join('')) : known[token]
    if (amount === undefined) { if (!/^(?:and|और|आणि|எ)$/.test(token)) hundred = false; continue }
    if (amount < 10 && !RUPEE.test(text.slice(match.index + token.length))) continue
    if (hundred && amount < 100) found.push(found.pop() + amount)
    else found.push(amount)
    hundred = amount === 100
  }
  return found
}

/** The last amount in a sentence, whether he said it in digits or in words. */
export const amountIn = (sentence, lang) => amounts(sentence, lang).at(-1) ?? null

const SEVERAL = /\b(?:both|all|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:[2-9]|1[0-2])(?!\d|\s*rupee))\b|\bone\b.*\bone\b/i
/**
 * The sum he asks for, exactly as the learner hears it, or null. His sentence
 * decides. In Telugu he once said fifteen and glossed it as twenty.
 */
export function askedFor(answer, lang) {
  if (!answer.cups.length) return null
  // "Ten rupees each" is a price. "Ten rupees each, that's twenty" is a sum.
  if (/\b(?:each|apiece|per (?:cup|glass|tea))\b/i.test(answer.english) && amounts(answer.say, lang).length < 2) return null
  const amount = amountIn(answer.say, lang) ?? amountIn(answer.english, 'en')
  if (answer.bill !== null || /\b(?:total|in all|altogether|(?:comes?|came|makes?) to|(?:it|that)(?:'s| is| will be)) ?/i.test(answer.english)) return amount
  // "Both teas cost twenty rupees" is a sum too, though nobody said total.
  return SEVERAL.test(answer.english) && amount === addUp(answer.cups) ? amount : null
}

// Two words on Mohan's board are English. Our rules would spell them by sound.
const BORROWED = [[/\bk(?:a|aa)t+in(?:gu?)?\b/gi, 'cutting'], [/\b(?:ph|p)ul+(?:lu)?\b/gi, 'full'], [/\bsaay?a?\b|\bsai\b/gi, 'chai']]
/** "Do kating chai" is how it sounds. "Do cutting chai" is how it is written on the board. */
export const asOnTheBoard = roman => BORROWED.reduce((text, [sound, word]) =>
  text.replace(sound, found => /^[A-Z]/.test(found) ? word[0].toUpperCase() + word.slice(1) : word), roman)

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']
const sizeName = (size, n) => size === 'full' ? n === 1 ? 'full chai' : 'full chais' : n === 1 ? 'cutting' : 'cuttings'

/** The sum in words, such as "Two cuttings and one full chai come to ₹40." */
export function sumInWords(cups) {
  const parts = Object.keys(MENU).map(size => [size, cups.filter(cup => cup.size === size).length]).filter(([, n]) => n)
  if (!parts.length) return 'There is no tea on the counter.'
  const text = parts.map(([size, n], i) => (i ? COUNT[n].toLowerCase() : COUNT[n]) + ' ' + sizeName(size, n)).join(' and ')
  return `${text} ${cups.length === 1 ? 'is' : 'come to'} ₹${addUp(cups)}.`
}
