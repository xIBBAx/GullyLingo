import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { CHAI_PRICE, chaiReceipt } from '../src/vendor-dialogue.js'
import { applyTeaReply } from '../src/order-repair.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url))
const html = read('mohan/index.html').toString()
const one = JSON.parse(read('src/diagnostics.json')).samvaadVoiceAgent
const pair = JSON.parse(read('src/mohan-orders.json'))
const cases = [
  { id: 'A', choice: 'one', start: one.testsApi.order.text, lines: one.transcriptExcerpts,
    cups: one.testsApi.correctedCups, lowSugarCups: one.testsApi.correctedCups, quotedRupees: one.testsApi.totalRupees },
  ...['split', 'both'].map((choice, i) => ({
    id: i ? 'C' : 'B', choice, start: pair.openingOrder, cups: pair.cups, ...pair[choice]
  }))
].map(row => ({
  ...row,
  customer: row.lines.find(line => line.sourceTurn === 4),
  price: row.lines.findLast(line => line.role === 'assistant'),
  answers: { cups: row.cups, sugar: row.lowSugarCups, due: row.cups * CHAI_PRICE, heard: row.quotedRupees }
}))

test('the printable answer key separates the menu total from the recorded quote', () => {
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m => m[1])
  for (const { id, choice, start, customer, price, answers } of cases) {
    const history = [start, customer.text].map(content => ({ role: 'user', content }))
    const bill = chaiReceipt(history, one.testsApi.bill.text)
    assert.equal(bill?.cups, answers.cups, id)
    assert.equal(bill.total, answers.due, id)
    assert.equal(applyTeaReply(customer.text).result, choice, id)
    const row = rows.find(r => new RegExp('<th\\b[^>]*>\\s*' + id + '\\b', 'i').test(r))
    assert.ok(row, 'Missing key for ' + id)
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
    const values = cells.slice(0, 4).map(m => Number(m[1].replace(/<[^>]+>/g, '').match(/\d+/)?.[0]))
    assert.deepEqual(values, Object.values(answers), id)
    assert.match(cells[3][1], new RegExp('\\b' + price.sourceTurn + '\\b'), 'Price turn in ' + id)
  }
  assert.deepEqual(cases.filter(c => c.answers.due !== c.answers.heard).map(c => c.id), ['C'])
})

test('the subpath entry, three exercises and seven fallback clips resolve to the published files', () => {
  const root = new URL('https://example.test/GullyLingo/')
  const targets = [...html.matchAll(/<(a|script|link)\b[^>]*?\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)]
  const links = tag => targets.filter(m => m[1] === tag)
    .map(m => new URL(m[2].replaceAll('&amp;', '&'), new URL('mohan/', root)))
  for (const [tag, file] of [['script', 'sheet.js'], ['script', 'checks.js'], ['link', 'sheet.css']]) {
    assert.ok(links(tag).some(link => link.href === new URL('mohan/' + file, root).href), file)
  }
  assert.match(read('mohan/sheet.css').toString(), /@media\s+print\b/)
  const anchors = links('a')
  const routes = anchors.filter(link => link.searchParams.get('scene') === 'agent')
  assert.equal(routes.length, 3)
  for (const { choice } of cases) {
    assert.ok(routes.some(link => link.origin + link.pathname === root.href &&
      (choice === 'one' ? link.searchParams.get('speak') === 'hi' && !link.searchParams.has('tea')
        : link.searchParams.get('tea') === choice)), choice)
  }
  const clips = [...cases.flatMap(c => [c.customer, c.price]), pair.suggestedReply]
  const actual = anchors.filter(link => link.pathname.endsWith('.wav')).map(link => link.href)
  const expected = clips.map(({ key, sha256 }) => {
    const path = 'practice/chai-' + key + '.wav'
    assert.equal(createHash('sha256').update(read('public/' + path)).digest('hex'), sha256, path)
    return new URL(path, root).href
  })
  // Keep the seven original links in order. The teacher replays the same B and C replies.
  assert.deepEqual(actual.slice(0, expected.length), expected)
  assert.deepEqual(actual.slice(expected.length), [expected[3], expected[5]])
})

// Run the shipped click handler with only the form controls. No browser,
// audio device or service worker is required by the local scorer.
function worksheet() {
  const node = (props = {}) => ({
    textContent: '', append() {}, replaceChildren() {}, scrollIntoView() {},
    querySelector() { return null },
    addEventListener(event, handler) { this[event] = handler },
    setAttribute(key, value) { this[key] = value },
    removeAttribute(key) { delete this[key] },
    ...props
  })
  const fields = [...html.matchAll(/<input\b[^>]*\bid=["']([^"']+)["']/gi)]
    .map(([, id]) => node({ id, labels: [{ firstChild: { textContent: id } }] }))
  const details = html.match(/<details\b[^>]*\bid=["']key["'][^>]*>/i)?.[0]
  assert.ok(details, 'Missing answer disclosure')
  const controls = {
    '#key': node({ open: /\bopen\b/.test(details) }),
    '#check': node({ hidden: true }), '#result': node(), '#feedback': node()
  }
  for (const id of Object.keys(controls)) assert.match(html, new RegExp('\\bid=["\']' + id.slice(1) + '["\']'))
  const document = node({ createElement: () => node(), querySelector: id => controls[id], querySelectorAll: () => fields })
  const window = node()
  const script = read('mohan/sheet.js').toString().replaceAll('import.meta.env.MODE', '"test"')
  runInNewContext(script, { window, document, navigator: {} }, { filename: 'sheet.js' })
  return { fields, check: controls['#check'], key: controls['#key'], window }
}

test('the real scorer accepts Indic figures and flags only changed fields without revealing the key', () => {
  const { fields, check, key, window } = worksheet()
  const expected = new Map(cases.flatMap(c => Object.entries(c.answers).map(([k, v]) => [c.id + '-' + k, String(v)])))
  assert.deepEqual(fields.map(f => f.id).sort(), [...expected.keys()].sort())
  assert.equal(check.hidden, false)
  const score = () => {
    check.click()
    assert.equal(key.open, false)
    return fields.filter(f => f['aria-invalid'] === 'true').map(f => f.id)
  }
  for (const zero of '0०০੦૦୦௦౦೦൦෦٠۰') {
    for (const f of fields) {
      const prefix = zero !== '0' && /-(due|heard)$/.test(f.id) ? '₹' : ''
      f.value = prefix + expected.get(f.id).replace(/\d/g, d => String.fromCodePoint(zero.codePointAt(0) + Number(d)))
    }
    assert.deepEqual(score(), [], zero)
  }
  for (const field of fields) {
    const saved = field.value
    field.value = '0'
    assert.deepEqual(score(), [field.id])
    field.value = saved
  }
  const cups = fields.find(f => f.id === 'A-cups')
  for (const invalid of ['', '1.0', '१ cup', '-1', '₹1']) {
    cups.value = invalid
    assert.deepEqual(score(), [cups.id])
  }
  cups.value = expected.get(cups.id)
  const due = fields.find(f => f.id === 'C-due')
  const heard = fields.find(f => f.id === 'C-heard')
  due.value = expected.get(heard.id)
  heard.value = expected.get(due.id)
  assert.deepEqual(score().sort(), ['C-due', 'C-heard'])
  for (const open of [false, true]) {
    key.open = open
    window.beforeprint()
    assert.equal(key.open, true)
    window.afterprint()
    assert.equal(key.open, open)
  }
})
