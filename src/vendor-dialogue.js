// Shared by the Worker and local server. Keep a lesson's rules stable across turns.
export const CHAI_PRICE = 10
export const HISTORY_LIMIT = 10

// A guided answer leads to a known next question. The vendor must not invent
// preferences, fares or treatment before the learner gets to that question.
export function guidedAcknowledgement(scene, row) {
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

// A small, intentionally narrow receipt rule for the Hindi practice case.
// Only explicit cup counts in learner turns count. Never take a number from a model reply.
export function chaiReceipt(history, utterance) {
  const text = utterance.toLowerCase()
  if (!/(?:कितन[ेा]\s*(?:हुआ|हुए|लगे|रुप|पैसे|दे|हो|का|की)|कुल|दाम|कीमत|बिल|\b(?:total|bill|price|kitn[aei]|how much)\b)/iu.test(text)) return null
  if (/(?:कितन[ेाी]\s*(?:चीनी|शक्कर|दूध|समय|देर)|\bhow much (?:sugar|milk|time)\b)/iu.test(text)) return null
  const counts = { 'एक':1, '१':1, ek:1, one:1, '1':1, 'दो':2, '२':2, do:2, two:2, '2':2, 'तीन':3, '३':3, teen:3, three:3, '3':3 }
  const lines = [...history.filter(m => m.role === 'user').map(m => m.content), text]
  let n
  for (const line of lines) {
    const value = line.toLowerCase().normalize('NFC')
    if (/(?:कैंसल|रद्द|नहीं चाहिए|\bcancel\b|\bno tea\b)/u.test(value)) n = undefined
    const matches = [...value.matchAll(/(?:^|[^\p{L}\p{N}\p{M}])([\p{L}\p{N}\p{M}]+)\s+(?:कटिंग|चाय|कप|ही\s+कर|cutting|chai|cups?\b|teas?\b|hi kar)/gu)]
    if (matches.length) {
      const word = matches.at(-1)[1]
      if (Object.hasOwn(counts, word)) n = counts[word]
      else if (/^[\p{N}]+$|^(?:चार|पाँच|पांच|छह|सात|आठ|नौ|दस|four|five|six|seven|eight|nine|ten)$/u.test(word)) n = undefined
    }
  }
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
