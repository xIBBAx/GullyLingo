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
