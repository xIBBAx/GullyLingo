import { readOrderChange } from './order-repair.js'

// Shared by the Worker and local server. Keep a lesson's rules stable across turns.
export const CHAI_PRICE = 10
export const HISTORY_LIMIT = 10

// A guided answer leads to a known next question. The vendor must not invent
// preferences, fares or treatment before the learner gets to that question.
export function guidedAcknowledgement(scene, row) {
  // A question about a line in a fictional scene never merits directions for
  // the person holding the phone. Let the client replay the learner's question.
  if (row.questionOnly) return null
  return { vendor: scene.vendor, reply: row.response, gloss: row.english, source: 'guided', latencyMs: 0 }
}

const groundRules = {
  chai: 'Offer only cutting chai. Every cutting chai costs 10 rupees. Ask how much sugar if missing. When the customer corrects the quantity, replace it. Preserve their sugar preference and calculate the total from the latest quantity.',
  auto: 'This is a fictional ride towards Indiranagar Metro. The opening offer is 150 rupees flat. Honour a request to use the meter. Never invent a metered total or real-world fare advice.',
  pharmacy: 'This is language practice only. Do not give medical advice, recommend a medicine, diagnose, or specify how or when to use one. Refer health questions to a qualified pharmacist. A fictional receipt in this exercise is 32 rupees.'
}

export function recentDialogue(history) {
  return history.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-HISTORY_LIMIT)
    .map(m => ({ role: m.role, content: m.content.trim().slice(0, 200) }))
}

export function vendorPrompt(scene, language) {
  return [
    'You are ' + scene.vendor + ' at ' + scene.venue + ' (' + scene.city + '), speaking natural colloquial ' + language + '.',
    'This is a fictional rehearsal. Do not collect payment, contact information, or place real orders.',
    groundRules[scene.id],
    'Keep the reply to one short sentence in native script. Follow with " || " and a brief English meaning.',
    'Stay in the scene. No markdown, links or meta commentary.'
  ].join(' ')
}

function asksForPrice(text) {
  if (ingredientMeasure.test(text.toLowerCase()) && /(?:का दाम|की कीमत|\b(?:price of|how much for)\b)/iu.test(text)) return false
  if (/(?:कितन[ेाी]\s*(?:चीनी|शक्कर|दूध|समय|देर)|\b(?:how much|kitn[aei])\s+(?:less\s+)?(?:sugar|milk|time|cheeni|chini|doodh|shakkar|chamm?ach|cups?)\b)/iu.test(text)) return false
  if (/\b(?:cheeni|chini|doodh|shakkar|sugar|milk)\s+(?:kitn[aei]|how much)\b/iu.test(text)) return false
  return /(?:कितन[ेा]\s*(?:हुआ|हुए|लगे|रुप|पैसे|दे|हो|का|की)|(?:^|[^\p{L}\p{M}])(?:कुल|दाम|कीमत|बिल)(?![\p{L}\p{M}])|\b(?:total|bill|price|kitn[aei]|how much)\b)/iu.test(text)
}

const counts = { 'एक':1, '१':1, ek:1, one:1, '1':1, 'दो':2, '२':2, do:2, two:2, '2':2, 'तीन':3, '३':3, teen:3, three:3, '3':3 }

// Speech recognition may join an order and a price question without a stop.
// Keep an explicit object in "bill for three teas". Only strip a price tail
// when the whole prefix can be read as a correction to an existing order.
function beforePrice(value) {
  return value.replace(/^(?:can|could|would) you (?=make (?:it|that) )/u, '')
    .split(/\s+(?:(?:अब|ab|now)\s+)?(?:कितन[ेा]|कुल|बिल|दाम|कीमत|(?:kitn[aei]|how much|bill|price|total)\b)/u, 1)[0]
}

// A distinct unit or an uncertain quantity should never become a priced cup.
const ingredientMeasure = /(?:^| )(?:कप|cups?) (?:of )?(?:चीनी|शक्कर|दूध|sugar|milk|cheeni|chini|shakkar|doodh|dudh)(?![\p{L}\p{M}\p{N}])/u
// “In one cup” describes how to prepare part of an order. Do not pass
// that one to the count parser, even when speech recognition omits a comma.
const inOne = /(?:^| )(?:(?:एक(?:-एक)?|१|1|ek(?:-ek)?|one)(?: (?:ही|hi))?(?: (?:कप|cup))? (?:में|मे|mein|me|main?)|in (?:one|1)(?: cup)?)(?: |$)/u
const inOther = /(?:द[ुू]सर[ीेा]|\b(?:d(?:oo|u)sa?r[iae]|other)\b)/u
const splitTea = /(?:^| )(?:एक|१|1|ek|one)(?: (?:चाय|कप|tea|chai|cup))? (?:में|मे|mein|me|main?|with)(?: |$)/u
const request = /(?:कर (?:दीजि(?:ए|ये)|दो)|दे दो|\b(?:kar (?:dijiye|do)|de do|can i get|make (?:it|that)|please)\b)/u
const negated = /(?:^| )(?:मत|mat|nahin?|nhi|ni|don['’]?t|no (?:one|two|three)|न एक न दो)(?: |$)/u
const relative = /(?:^| )(?:और|aur|more|less|(?:एक|कप|चाय) कम कर (?:दो|दीजिए)|(?:ek|cup|chai) kam kar (?:do|dijiye))$|\baur (?:chai|cups?)\b/u
const cancelled = /(?:कैंसि?ल|रद्द|नहीं?\s+चाहि(?:ए|ये)|(?:चाय|कप)\s+नहीं?|\bcancel(?:led|ed)?\b|\bno (?:more )?(?:cups?|teas?|chai)\b|\bnahin?\s+chahiye\b|\b(?:chai|teas?|cups?)\s+nahin?\b)/u
const alternatives = /(?:\b(?:or|ya|not)\b|(?:^|\s)या\s|नहीं?|(?:\band\b|और)\s+(?:an?\s+)?(?:chai|teas?|cups?|चाय|कप)|\bmore (?:chai|teas?|cups?)\b)/u
const tooMany = /^(?:शून्य|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|zero|four|five|six|seven|eight|nine|ten|chaar|char|paanch|panch|\p{N}+)$/u

// Short corrections only make sense after the customer established an order.
// Never count an example in a model reply, an amount of sugar or a cancelled cup.
function orderedCups(lines) {
  let n
  for (const raw of lines) {
    const line = raw.toLowerCase().normalize('NFC').replace(/\s+/gu, ' ')
    const divided = inOther.test(line)
    let correcting = false
    for (const [, part, stop] of line.matchAll(/([^।॥,.!?;，…]+)([।॥,.!?;，…]*)/gu)) {
      const prefix = part.split(inOne, 1)[0]
      const order = divided ? prefix.split(splitTea, 1)[0] : prefix
      const value = order.replace(/(?:चीनी|शक्कर|दूध)\s+नहीं?\s+चाहि(?:ए|ये)|\b(?:cheeni|chini|doodh)\s+nahin?\s+chahiye\b/gu, ' ').trim()
      if (!value) continue
      const retracted = /^(?:दो नहीं?|do nahin?|not two)$/u.test(value)
      if (retracted || cancelled.test(value)) {
        correcting = Boolean(n) && (retracted || /(?:चाय|कप|chai|teas?|cups?)\s+(?:नहीं?|nahin?)$/u.test(value))
        n = undefined
        continue
      }
      const hasOrder = n || correcting
      correcting = false
      const statement = beforePrice(value)
      const repair = hasOrder && readOrderChange(statement, true)?.cups
      // A bare “ek hi?” asks about the count. Keep polite requests and
      // “ek hi, kitne hue?” distinct from a tentative or repeated quantity.
      const tentative = stop.includes('?') && !asksForPrice(part) && !request.test(part)
      if (repair && !tentative) {
        n = repair
        continue
      }
      if (ingredientMeasure.test(value)) continue
      const words = value.split(' ')
      const numbers = words.filter(word => Object.hasOwn(counts, word))
      if ((numbers.length && (alternatives.test(value) || negated.test(value) || relative.test(statement))) ||
          (numbers.length > 1 && /\b(?:and|aur)\b| और /u.test(value)) ||
          (hasOrder && /^(?:(?:make (?:it|that)|just|बस|सिर्फ़?) )?[^ ]+(?: ही)?$/.test(value) && tooMany.test(words.at(-1)))) {
        n = undefined
        continue
      }
      const matches = [...value.matchAll(/(?:^|[^\p{L}\p{N}\p{M}])([\p{L}\p{N}\p{M}]+)(?: ही| hi)?\s+(?:कटिंग|चाय|कप|cutting\b|chai\b|cups?\b|teas?\b)/gu)]
      if (tentative && (repair || (numbers.length && matches.length))) {
        n = undefined
        continue
      }
      if (!matches.length) continue
      const word = matches.at(-1)[1]
      if (matches.length > 1) n = undefined
      else if (Object.hasOwn(counts, word)) n = counts[word]
      else if (tooMany.test(word)) n = undefined
    }
  }
  return n
}

export function chaiReceipt(history, utterance) {
  if (!asksForPrice(utterance)) return null
  const lines = history.filter(m => m.role === 'user').map(m => m.content)
  const n = orderedCups([...lines, utterance])
  if (!n) return null
  const total = CHAI_PRICE * n
  return {
    cups: n, total,
    reply: ['', 'एक कटिंग चाय के दस रुपये हुए।', 'दो कटिंग चाय के बीस रुपये हुए।', 'तीन कटिंग चाय के तीस रुपये हुए।'][n],
    gloss: n + (n === 1 ? ' cutting chai' : ' cutting chais') + ' for ₹' + total + '.'
  }
}

export function priceTurn(scene, lang, history, utterance) {
  if (scene !== 'chai' || lang !== 'hi') return null
  const receipt = chaiReceipt(history, utterance)
  if (!receipt) return null
  return {
    reply: receipt.reply,
    gloss: receipt.gloss,
    receipt: { cups: receipt.cups, total: receipt.total },
    model: 'scene-menu',
    latencyMs: 0
  }
}

// If a Hindi bill request has no clear count, ask for it rather than guessing
// a total in free conversation. Keep this separate from a verified receipt.
export function menuTurn(scene, lang, history, utterance) {
  if (scene !== 'chai' || lang !== 'hi' || !asksForPrice(utterance)) return null
  return priceTurn(scene, lang, history, utterance) ?? {
    reply: 'एक कटिंग चाय दस रुपये की है। कितनी गिनूँ?',
    gloss: 'One cutting chai costs ₹10. How many should I count?',
    model: 'scene-menu',
    latencyMs: 0
  }
}
