import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformWithOxc } from 'vite'
import { languages } from '../src/languages.js'
import { getSceneRows, SCENES } from '../src/scenes.js'
import { vendorExample } from '../src/vendor-example.js'

const steps = { chai: 2, auto: 1, pharmacy: 2 }
const scripts = {
  hi: /\p{Script=Devanagari}/u, mr: /\p{Script=Devanagari}/u,
  ta: /\p{Script=Tamil}/u, kn: /\p{Script=Kannada}/u, te: /\p{Script=Telugu}/u,
  ml: /\p{Script=Malayalam}/u, bn: /\p{Script=Bengali}/u, gu: /\p{Script=Gujarati}/u,
  pa: /\p{Script=Gurmukhi}/u, od: /\p{Script=Oriya}/u
}

test('all 30 examples follow the selected lesson and use the right speaker and script', () => {
  let count = 0
  for (const [scene, step] of Object.entries(steps)) {
    const { vendor, englishMeaning } = SCENES[scene]
    for (const [lang, [name]] of Object.entries(languages)) {
      const sample = vendorExample(scene, lang)
      const row = getSceneRows(scene, lang)[step]
      assert.equal(sample.vendor, vendor)
      assert.equal(sample.language, name)
      assert.equal(sample.tag, lang === 'od' ? 'or' : lang)
      const expected = [
        ['You', row.model, englishMeaning[step]],
        [vendor, row.response, row.english]
      ]
      if (scene !== 'pharmacy') {
        expected.unshift([vendor, row.line, row.meaning])
        assert.equal(sample.turns[0].roman, row.latin)
      }
      assert.deepEqual(sample.turns.map(t => [t.speaker, t.text, t.gloss]), expected)
      assert.equal(sample.turns.at(-2).roman, row.phonetic)
      for (const turn of sample.turns) {
        assert.match(turn.text, scripts[lang])
        assert.match(turn.roman, /^[A-Za-z][A-Za-z ,.'?!-]+$/)
        assert.ok(turn.gloss.trim())
      }
      count++
    }
  }
  assert.equal(count, 30)
})

test('the lesson distinguishes one tea, a refused surcharge and a receipt with no treatment directions', () => {
  for (const lang of Object.keys(languages)) {
    const tea = vendorExample('chai', lang).turns
    assert.match(tea.at(-1).gloss, /ten rupees/i)
    const auto = vendorExample('auto', lang).turns
    assert.match(auto[0].gloss, /₹20 over the meter/)
    assert.match(auto[1].gloss, /meter fare only/i)
    assert.match(auto[2].gloss, /meter fare it is/i)
    assert.doesNotMatch(auto[2].gloss, /\d/)
    const bill = vendorExample('pharmacy', lang).turns
    assert.equal(bill.length, 2)
    assert.match(bill[0].gloss, /bill/i)
    assert.match(bill[1].gloss, /thirty-two rupees/i)
    assert.doesNotMatch(JSON.stringify(bill), /paracetamol|\d+\s*mg|tablet|dose|after food|meal|stomach/i)
  }
})

test('unknown choices cannot silently fall back to another language or vendor', () => {
  for (const invalid of [undefined, 'en', 'constructor', '__proto__']) {
    assert.throws(() => vendorExample('chai', invalid), RangeError)
    assert.throws(() => vendorExample(invalid, 'hi'), RangeError)
  }
})

test('the local disclosure labels each example and tags both scripts and the English gloss', async () => {
  // Compile the standalone component in memory without starting a server.
  const file = new URL('../src/components/VendorExample.tsx', import.meta.url)
  const { code } = await transformWithOxc(await readFile(file, 'utf8'), fileURLToPath(file), { jsx: { runtime: 'automatic' } })
  const moduleText = code.replace('../vendor-example.js', new URL('../vendor-example.js', file).href)
    .replace('react/jsx-runtime', import.meta.resolve('react/jsx-runtime'))
  const { VendorExample } = await import('data:text/javascript,' + encodeURIComponent(moduleText))
  for (const scene of Object.keys(steps)) {
    for (const lang of Object.keys(languages)) {
      const { vendor, language, tag, turns } = vendorExample(scene, lang)
      const html = renderToStaticMarkup(createElement(VendorExample, { scene, lang }))
      assert.ok(html.startsWith('<details><summary>Read the ' + language + ' lesson example with ' + vendor + '</summary>'))
      for (const { text, roman, gloss } of turns) {
        assert.ok(html.includes('<bdi lang="' + tag + '">' + text + '</bdi>'))
        assert.ok(html.includes('<p lang="' + tag + '-Latn">' + roman + '</p>'))
        assert.ok(html.includes('<p lang="en">' + gloss + '</p>'))
      }
      if (scene === 'pharmacy') assert.match(html, /fictional/)
    }
  }
})
