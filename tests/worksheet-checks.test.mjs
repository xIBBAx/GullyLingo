import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import orders from '../src/mohan-orders.json' with { type: 'json' }
import { caseCDraft, compareReply, describeReply } from '../mohan/checks.js'
import { contrastSuite } from '../server/mohan-contrast.mjs'
import { indexBehaviors } from '../server/voice-agent.mjs'

const compare = lines => compareReply(orders.openingOrder, lines)
const b = compare(orders.split.lines)
const c = compare(orders.both.lines)

test('the same menu and separate sugar checks expose C, ignoring the per-cup price in B', () => {
  assert.deepEqual(b, { sugarOrdered: 1, sugarConfirmed: 1, due: 20, quoted: 20 })
  assert.deepEqual(c, { sugarOrdered: 2, sugarConfirmed: 2, due: 20, quoted: 10 })
  for (const row of [b, c]) {
    assert.match(describeReply(row, { sugar: true }), /as ordered/)
    assert.doesNotMatch(describeReply(row, { sugar: true }), /₹/)
    assert.doesNotMatch(describeReply(row, { price: true }), /sugar/)
    assert.equal(describeReply(row, {}), '')
  }
  assert.match(describeReply(b, { price: true }), /₹20, the correct total/)
  assert.match(describeReply(c, { price: true }), /₹10.*₹20.*₹10 short/)
  assert.match(describeReply(c, { sugar: true, price: true }), /both teas.*as ordered.*₹10 short/)
})

test('changing only the customer or only the spoken total changes only that comparison', () => {
  const lines = structuredClone(orders.both.lines)
  lines[1].text = orders.split.lines[1].text
  assert.deepEqual(compare(lines), { ...c, sugarOrdered: 1 })
  assert.match(describeReply(compare(lines), { sugar: true }), /different from the order/)
  lines[2].text = lines[2].text.replace('दस रुपये', 'बीस रुपये')
  assert.deepEqual(compare(lines), { ...c, sugarOrdered: 1, quoted: 20 })
  assert.match(describeReply(compare(lines), { price: true }), /correct total/)
})

test('a missing turn, wrong speaker or unreviewed phrase cannot produce a local assessment', () => {
  const lines = structuredClone(orders.both.lines)
  assert.equal(compare(lines.slice(0, 2)), null)
  assert.equal(compareReply('', lines), null)
  const broken = changes => compare([lines[0], lines[1], { ...lines[2], ...changes }])
  assert.equal(broken({ sourceTurn: 6 }), null)
  assert.equal(broken({ role: 'user' }), null)
  assert.equal(broken({ text: lines[2].text.replace('दोनों', 'एक') }), null)
  assert.equal(broken({ text: lines[2].text.replace('दस', 'तीस') }), null)
  lines[1].text = 'एक ही चाय देना'
  assert.equal(compare(lines), null)
})

test('the single-case request draft preserves the scenario and allows only selected expectations', () => {
  // Only read the existing public definition. No client, suite creation or run.
  const [originalB, originalC] = contrastSuite('mohan').test_cases
  assert.equal(caseCDraft({}), null)
  for (const [checks, sources] of [
    [{ sugar: true }, [originalC]],
    [{ price: true }, [originalB]],
    [{ sugar: true, price: true }, [originalC, originalB]]
  ]) {
    const draft = caseCDraft({ ...checks, learner: 'private answer', app_id: 'unwanted' })
    assert.deepEqual(Object.keys(draft).sort(), ['description', 'name', 'test_cases'])
    assert.match(draft.name, /Unrun draft/)
    assert.ok(draft.name.length <= 255 && draft.description.length <= 20000)
    assert.equal(draft.test_cases.length, 1)
    const { expected_behaviors, ...scenario } = draft.test_cases[0]
    assert.deepEqual({ ...scenario, expected_behaviors: originalC.expected_behaviors }, originalC)
    assert.deepEqual(expected_behaviors.map(item => item.description),
      sources.map(source => source.expected_behaviors[0].description))
    for (const item of expected_behaviors) {
      assert.deepEqual(Object.keys(item).sort(), ['description', 'name'])
      assert.ok(item.name.length <= 255 && item.description.length <= 500)
    }
    assert.equal(indexBehaviors(expected_behaviors).size, sources.length * 2)
    assert.doesNotMatch(JSON.stringify(draft), /private answer|unwanted|verdict|run_id|https?:/i)
  }
})

test('the teacher exercise starts folded inside the answer key and is excluded from print', () => {
  const read = file => readFileSync(new URL('../mohan/' + file, import.meta.url), 'utf8')
  const html = read('index.html')
  const teacher = html.match(/<details id="key">[\s\S]*?<details id="teacher" class="screen" hidden>([\s\S]*?)<\/details>\s*<\/details>/)?.[1]
  assert.ok(teacher)
  assert.match(teacher, /type="checkbox" value="sugar" checked/)
  assert.match(teacher, /type="checkbox" value="price">/)
  assert.match(teacher, /role="status" aria-atomic="true"/)
  assert.match(teacher, /download="GullyLingo-Case-C-draft.json" hidden/)
  assert.match(read('sheet.css'), /@media print[\s\S]*?\.screen,[^{]+\{\s*display: none/)
})
