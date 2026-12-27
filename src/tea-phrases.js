// Additional *complete* replies to a vendor who already has two teas on order.
// The regular parser handles incremental replies. These rules never carry over
// a missing detail from a previous turn, or consult the lesson's target.
const alternatives = {
  both: 'donon donno donoo',
  mein: 'mey men',
  sugar: 'cheenee shakar shakr shkr शकर सक्कर शक़्कर मिठास mithaas mithas sweetness',
  ki: 'का ka',
  less: 'km kamm',
  sweet: 'मीठी मीठा mithi meethi meetha mitha',
  light: 'हल्की हलकी halki',
  reduce: 'घटा ghata ghataa',
  thoda: 'thoree thodhi थोड़ा-सा थोड़ी-सी',
  tea: 'चायें चायों chaai chaye',
  now: 'अब ab',
  aap: 'आप',
  mujhe: 'मुझे muje',
  karna: 'करिए करिये कीजिए कीजिये कीजिएगा kijiye kariye',
  si: 'सी सा sa',
  regular: 'normal नॉर्मल नार्मल रेगुलर सामान्य',
  first: 'पहली पहले pehli pahli pehle',
  other: 'दूसरी दूसरे दूसरीवाली dusri doosri doosre dusre doosra second',
  mine: 'मेरी मेरीवाली meri mere मेरे',
  theirs: 'उसकी उसकीवाली uski unki unke उनकी',
  every: 'हर har each',
  but: 'पर लेकिन par lekin',
  bana: 'बना बनाओ बनाइए बनाना banao banana banaiye',
  rakhiye: 'रख रखो रखियेगा rakho rakh rakhiyega rakhiyo',
  lijiye: 'लीजिए लीजिये leejiye',
  kar: 'करके karke',
  dijiye: 'deejie dije dejie',
  removed: 'हटा hata cancel कैंसल रद्द',
  rest: 'बाकी बची bachi baaki baki',
  same: 'वैसे वैसी waise waisi',
  daily: 'रोज़ रोज roz roj',
  than: 'से se',
  equal: 'बराबर barabar',
  too: 'भी bhi',
  full: 'पूरी poori puri',
  usualAmount: 'जितनी jitni',
  pour: 'डालते daalte dalte',
  change: 'बदल badal',
  order: 'ऑर्डर',
  usual: 'जैसी जैसे jaise jaisi',
  make: 'बनाते banate',
  ho: 'हो',
  liye: 'लिए लिये',
  theek: 'ठीक thik',
  hai: 'है hain हैं'
}
const forms = new Map()
for (const [token, variants] of Object.entries(alternatives)) {
  for (const word of variants.split(' ')) forms.set(word.normalize('NFC'), token)
}

// Only remove an imperative at the end of a complete clause. A leftover
// negative, number, question, unit or extra ingredient prevents a match.
const imperative = / (?:kar(?: do| dena| dijiye| lijiye)?|karna|kardo|dalna|daaliye|dal (?:do|dena|dijiye)|bana(?: do| dena| dijiye| lijiye)?|rakhiye(?: do| dena| dijiye)?|de (?:do|dijiye)|dena|dijiye|chahiye)$/
/** @param {string} line */
const trimVerb = line => line.replace(imperative, '')

/** @param {string} line */
function low(line, scoped = false) {
  const body = trimVerb(line).replace(/ (?:hi|wali|ki)(?: hi)?$/, '').replace(/^(?:daily|usual) than /, '')
    .replace(/^(?:just )?thoda (?:si )?/, 'thoda ')
  if (scoped && /^(?:thoda )?less$/.test(body)) return true
  return /^(?:(?:thoda )?(?:less (?:sugar|sweet)|(?:sugar|sweet) (?:thoda )?less|sugar (?:thoda )?light)|(?:sugar|sweet) (?:thoda )?reduce(?: dena| do| dijiye)?)$/.test(body)
}

/** @param {string} text */
function count(text) {
  const wording = trimVerb(text.replace(/ now$/, ''))
  if (/^(?:tea )?(?:now )?do$/.test(wording)) return 0
  const line = wording.replace(/^(?:tea )?(?:now )?(?=(?:just )?(?:one|two|do|both)\b)/, '')
  const n = /^(?:just )?(one|two|do|both)(?: hi)?(?: cup)?(?: cutting)?(?: tea)?(?: hi| just)?$/.exec(line)
  return n ? n[1] === 'one' ? 1 : 2 : 0
}

const single = /^(?:just )?(one|first|other|mine|theirs)(?: hi)?(?: wali)?(?: cup)?(?: cutting)?(?: tea)?(?: mein| ki|(?: ke)? liye)$/
const all = /^(?:(?:both|two|do|every)(?: hi)?(?: cup)?(?: cutting)?(?: tea)?(?: mein| ki| ke liye)(?: equal)?|both ki both|mine too and theirs too)$/
const serving = /^(one|first|other|mine|theirs|rest)(?: wali)?(?: cup)?(?: cutting)?(?: tea)?(?: mein| ki|(?: ke)? liye)? (.+)$/

/** @param {string} line */
function* partitions(line) {
  for (let i = line.indexOf(' '); i > 0; i = line.indexOf(' ', i + 1)) {
    yield [line.slice(0, i), line.slice(i + 1).replace(/^(?:but|and|with) /, '')]
  }
}

// "One regular, one less sweet" has two servings. "Just one less
// sweet tea" only has one. Read the two serving descriptions together.
/** @param {string} line */
function contrast(line) {
  const part = serving.exec(line)
  if (!part) return
  const detail = trimVerb(part[2]).replace(/ hi$/, '')
  const scope = line.slice(0, line.length - part[2].length).trim()
  // In "one tea less", less can subtract a serving. Allow "less" alone
  // only when the request says which tea it goes in, as in "ek mein".
  const inCup = scope.endsWith(' mein')
  // "The same" could mean either the usual tea or the sweetness of the
  // first cup. Require a clear reference to regular sugar.
  const regular = /^(?:regular(?: sugar)?(?: hi theek hai)?|theek hai|usual make ho(?: same)?|daily usual|daily usualAmount|full|usualAmount daily pour ho)$/.test(detail)
  if (regular || low(part[2].replace(/^with /, ''), inCup)) return { slot: part[1], regular }
}

/**
 * @param {string} line
 * @param {boolean} [pairOnly]
 * @returns {'one' | 'split' | 'both' | null}
 */
function interpret(line, pairOnly = false) {
  // "Sugar, just one cup, less" puts the serving between the two words.
  const splitSugar = /^sugar (.+) ((?:thoda )?less(?: .+)?)$/.exec(line)
  if (splitSugar && low('sugar ' + splitSugar[2])) {
    if (single.test(splitSugar[1])) return 'split'
    if (all.test(splitSugar[1])) return 'both'
  }
  for (const [left, right] of partitions(line)) {
    const a = contrast(left)
    if (a) {
      const b = contrast(right)
      if (b && (a.slot !== b.slot || a.slot === 'one')) {
        if (a.regular !== b.regular) return 'split'
        if (!a.regular) return 'both'
      }
    }
    // A trailing "do" is a verb in "kam meethi bana do". It cannot
    // establish a quantity. A leading "do chai" still means two teas.
    if (pairOnly) continue
    for (const [subject, detail] of [[left, right], [right, left]]) {
      if (subject === 'do' && subject === right) continue
      if (single.test(subject) && low(detail, true)) return 'split'
      if (all.test(subject) && low(detail, true)) return 'both'
      const amount = count(subject)
      if (amount && low(detail)) return amount === 1 ? 'one' : 'both'
    }
  }
  return null
}

/**
 * @param {string} phrase A token-normalised short reply.
 * @param {boolean} [pairOnly] Ambiguous quantity followed by sugar. Require two servings.
 * @returns {'one' | 'split' | 'both' | null}
 */
export function completeTea(phrase, pairOnly = false) {
  if (!phrase || phrase.length > 240) return null
  const words = phrase.split(' ').map(x => forms.get(x) ?? x)
    .filter(x => !['bhaiya', 'ji', 'please'].includes(x)).join(' ')
    .replace(/^(?:order change (?:do|dijiye) )?(?:now )?(?:aap )?(?:mujhe )?(?:now )?/, '')
    .replace(/\bthoda si\b/g, 'thoda')
    .replace(/ haan (?=both\b)/, ' ')
    .replace(/^(?:one mein nahi|not in one) (?=both mein )/, '')
  const cleaned = words.replace(/^(?:do|two)(?: cup| tea)? (?:nahi|ki jagah) (?=(?:just )?one\b)/, '')
  if (!cleaned || /(?:^| )(?:nahi|not|no|mat|मत|ya|या|or)(?: |$)/.test(cleaned)) return null
  const direct = interpret(cleaned, pairOnly)
  // Having rejected two teas, the customer cannot then order a pair.
  if (cleaned !== words && direct !== 'one') return null
  if (direct || pairOnly) return direct

  // A separately stated quantity must agree with the scope that follows.
  for (const [first, last] of partitions(cleaned)) {
    if (count(first) === 2) {
      const preference = interpret(last)
      if (preference === 'split' || preference === 'both') return preference
    }
    if (/^one(?: tea)? removed (?:do|kar do|kar dena|kar dijiye)$/.test(first)) {
      const remaining = /^(?:other|rest)(?: wali)?(?: tea)? mein (.+)$/.exec(last)
      if (remaining && low(remaining[1])) return 'one'
    }
    const cancel = /^(first|other)(?: tea)? removed (?:do|kar do|kar dena|kar dijiye)$/.exec(first)
    if (cancel) {
      const keep = /^(first|other)(?: wali)?(?: tea)?(?: mein)? (.+)$/.exec(last)
      if (keep && keep[1] !== cancel[1] && low(keep[2])) return 'one'
    }
  }
  return null
}
