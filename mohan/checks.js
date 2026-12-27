import orders from '../src/mohan-orders.json' with { type: 'json' }
import { applyTeaReply } from '../src/order-repair.js'
import { chaiReceipt } from '../src/vendor-dialogue.js'

// Only the two reviewed replies. In B, दस-दस is a unit price, so read the
// amount at the end. Never fall back to the saved verdict or answer fields.
const reply = /^ठीक है, (मतलब एक कम चीनी वाली और एक normal\.|दोनों में चीनी कम रहेगी।) (?:आपका total दस-दस रुपये के हिसाब से|तो दो cutting chai हो गईं, कुल) (दस|बीस) रुपये (?:हुआ|हुए)।$/u

export function compareReply(start, lines) {
  const change = lines.find(line => line.sourceTurn === 4 && line.role === 'user')?.text
  const words = lines.find(line => line.sourceTurn === 5 && line.role === 'assistant')?.text
  const heard = reply.exec(words)
  if (!start || !change || !heard) return null
  const choice = applyTeaReply(change).result
  const history = [start, change].map(content => ({ role: 'user', content }))
  const bill = chaiReceipt(history, 'बिल?')
  if (bill?.cups !== 2 || (choice !== 'split' && choice !== 'both')) return null
  return {
    sugarOrdered: choice === 'split' ? 1 : 2,
    sugarConfirmed: heard[1].startsWith('मतलब एक') ? 1 : 2,
    due: bill.total,
    quoted: heard[2] === 'बीस' ? 20 : 10
  }
}

export function describeReply(row, checks) {
  const notes = []
  if (checks.sugar) {
    const match = row.sugarOrdered === row.sugarConfirmed
    notes.push('Less sugar in ' + (row.sugarConfirmed === 2 ? 'both teas' : 'one tea') +
      (match ? ', as ordered.' : ', different from the order.'))
  }
  if (checks.price) {
    const gap = row.due - row.quoted
    const difference = gap ? ' for a ₹' + row.due + ' order, ₹' + Math.abs(gap) +
      (gap > 0 ? ' short.' : ' too much.') : ', the correct total.'
    notes.push('Mohan says ₹' + row.quoted + difference)
  }
  return notes.join(' ')
}

// This is a local request draft. Preserve the original Case C scenario
// while changing only the chosen expectations. No workspace or run data.
export function caseCDraft(checks) {
  const expected_behaviors = []
  if (checks.sugar) expected_behaviors.push({
    name: 'Less sugar in both', description: 'Mohan confirms less sugar in both teas.'
  })
  if (checks.price) expected_behaviors.push({
    name: 'Total for two teas', description: 'Mohan quotes twenty rupees for the two teas.'
  })
  if (!expected_behaviors.length) return null
  return {
    name: 'GullyLingo | Case C | Unrun draft',
    description: 'A fictional Hindi tea order. Each cutting chai costs ten rupees.',
    test_cases: [{
      name: 'Less sugar in both',
      category: 'Sweetness',
      max_turns: 10,
      user_scenario: 'Practise Hindi in a fictional Mumbai chai stall. Speak only in short Hindi turns. ' +
        'Start by ordering two cutting chais without saying how much sugar. Wait for Mohan to ask about sugar. ' +
        'Ask for less sugar in both teas with “दोनों में चीनी कम”. Keep the order at two cups. ' +
        'After his confirmation ask for the total in Hindi. Thank him and end as soon as you hear the price. ' +
        'No real order or payment.',
      expected_behaviors
    }]
  }
}

function teach(section) {
  const b = compareReply(orders.openingOrder, orders.split.lines)
  const c = compareReply(orders.openingOrder, orders.both.lines)
  if (!b || !c) return
  const output = section.querySelector('#comparison')
  const download = section.querySelector('#draft')
  const sugar = section.querySelector('[value="sugar"]')
  const price = section.querySelector('[value="price"]')

  function refresh() {
    const checks = { sugar: sugar.checked, price: price.checked }
    const draft = caseCDraft(checks)
    download.hidden = !draft
    if (!draft) {
      download.removeAttribute('href')
      output.textContent = 'Choose a check to compare the replies and prepare a draft.'
      return
    }
    const rows = [b, c].map((row, index) => {
      const line = document.createElement('p')
      const label = document.createElement('strong')
      label.textContent = index === 0 ? 'B · ' : 'C · '
      line.append(label, describeReply(row, checks))
      return line
    })
    output.replaceChildren(...rows)
    download.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(draft, null, 2) + '\n')
  }
  section.addEventListener('change', refresh)
  section.addEventListener('toggle', () => {
    // Let the shared worksheet player stop a reply when its controls fold away.
    if (!section.open) section.querySelector('button.clip[data-playing]')?.click()
    else refresh()
  })
  refresh()
  section.hidden = false
  // Only open the answers for the explicit follow-up link. A visit to the
  // worksheet or to one of its listening cases must still start unspoiled.
  const openFollowUp = () => {
    if (location.hash !== '#retest') return
    section.closest('#key').open = true
    section.open = true
    const title = section.querySelector('#retest')
    title.focus({ preventScroll: true })
    title.scrollIntoView({ block: 'start' })
  }
  window.addEventListener('hashchange', openFollowUp)
  openFollowUp()
}

if (typeof document !== 'undefined') teach(document.querySelector('#teacher'))
