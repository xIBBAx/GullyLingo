import { CHAI_PRICE } from './vendor-dialogue.js'

// Three short orders, three different words. Each entry follows one saved
// Sarvam Voice Agents conversation. The price Mohan quoted and the price the
// menu gives stay separate, because in one of them they disagree.
export const BILL_ORDERS = ['both', 'one', 'split']

export function billRounds(orders, agent) {
  const quoted = { both: orders.both.quotedRupees, one: agent.testsApi.totalRupees, split: orders.split.quotedRupees }
  const cups = { both: orders.cups, one: agent.testsApi.correctedCups, split: orders.cups }
  const cue = { both: ['Dono', 'दोनों'], one: ['ek hi', 'एक ही'], split: ['Ek mein', 'एक में'] }
  // Sugar cubes beside each glass once the change is known. Two is the usual.
  const sugar = { both: [1, 1], one: [1], split: [1, 2] }
  return BILL_ORDERS.map(id => {
    const lines = id === 'one' ? agent.transcriptExcerpts : orders[id].lines
    const due = cups[id] * CHAI_PRICE
    return {
      id, lines, cups: cups[id], sugar: sugar[id], quoted: quoted[id], due, right: quoted[id] === due,
      cue: { roman: cue[id][0], native: cue[id][1] },
      // The learner's change is always the second line of the exchange.
      change: 1
    }
  })
}

// The other nine languages retell the same three orders with the same cups and
// prices. Only the words and the voices change, so the answers cannot drift.
export function billRoundsIn(lang, voices, orders, agent) {
  const rounds = billRounds(orders, agent)
  const told = voices.languages[lang]
  if (!told) return rounds
  return rounds.map(round => {
    const [roman, native] = told.cues[round.id]
    return {
      ...round, cue: { roman, native },
      lines: round.lines.map(line => billLine(lang, voices, line.key.startsWith(round.id) ? line.key : round.id + '-' + line.key, line.role))
    }
  })
}

export function billLine(lang, voices, key, role) {
  const [text, roman, ms] = voices.languages[lang].lines[key]
  return { key, role, text, roman, ms, english: voices.english[key] }
}

export const billClip = (lang, key) => './practice/' + (lang === 'hi' ? 'chai-' : 'bill-' + lang + '-') + key + '.wav'

export const isCorrect = (round, saysRight) => saysRight === round.right

// Split a line around the word that changed the order, without altering it.
export function splitCue(text, cue) {
  const at = text.indexOf(cue)
  return at < 0 ? [text, '', ''] : [text.slice(0, at), cue, text.slice(at + cue.length)]
}

export function billStart(search) {
  const wanted = new URLSearchParams(search).get('tea')
  return Math.max(0, BILL_ORDERS.indexOf(wanted))
}
