import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transformWithOxc } from 'vite'
import diagnostics from '../src/diagnostics.json' with { type: 'json' }

// Render only the practice section. No application shell or network is needed.
const file = new URL('../src/components/CityPractice.tsx', import.meta.url)
const compile = async url => (await transformWithOxc(await readFile(url, 'utf8'), fileURLToPath(url),
  { jsx: { runtime: 'automatic' } })).code
const asModule = code => 'data:text/javascript,' + encodeURIComponent(code)
const code = (await compile(file))
  .replace('"react"', JSON.stringify(import.meta.resolve('react')))
  .replace('react/jsx-runtime', import.meta.resolve('react/jsx-runtime'))
  .replace('"../diagnostics.json"', JSON.stringify(import.meta.resolve('../src/diagnostics.json')) + ' with { type: "json" }')
  .replace('../languages.js', import.meta.resolve('../src/languages.js'))
  .replace('./revealDetails', asModule(await compile(new URL('./revealDetails.ts', file))))
const { CityPractice } = await import(asModule(code))

function render(lang, isLive = false) {
  const plan = () => assert.fail('Displaying a saved drill must not request a plan')
  return renderToStaticMarkup(createElement(CityPractice, { lang, isLive, plan }))
}

test('Tamil opens all three saved Chennai lines before the folded planner, even offline', () => {
  const html = render('ta')
  const [practice, planner] = html.split('<details>')
  assert.match(practice, /id="cityPractice"[^>]*tabindex="-1"/)
  assert.match(practice, /<h2 id="coworkCoachHeading"[^>]*tabindex="-1"/)
  assert.match(practice, /Saved Cowork drills[\s\S]*<h3 id="coworkDrillHeading"[^>]*tabindex="-1"[^>]*>Chennai · Tamil<\/h3>/)
  assert.equal(practice.match(/type="checkbox"/g)?.length, 3)
  for (const line of diagnostics.coworkCoach.chennai.steps) {
    assert.ok(practice.includes(line.replaceAll('"', '&quot;')))
  }
  assert.doesNotMatch(practice, /<form|<textarea/)
  assert.match(planner, /<summary>[^<]*Offline<\/summary>/)
  assert.match(planner, /id="coworkPlanBtn"[^>]*disabled/)
  assert.match(planner, /<\/details><p id="coworkStatus"[^>]*role="status"[^>]*tabindex="-1"/)
})

test('Kannada and the Hindi fallback open Bengaluru with the live planner still optional', () => {
  for (const lang of ['kn', 'hi']) {
    const [practice, planner] = render(lang, true).split('<details>')
    assert.match(practice, /Bengaluru · Kannada/)
    assert.match(practice, /0 of 3 rehearsed/)
    assert.equal(practice.match(/type="button"/g)?.length, 2)
    assert.match(planner, /<summary>Plan your own drill<\/summary>/)
    assert.match(planner, /Leave out names, addresses and personal details/)
    assert.ok(planner.includes(diagnostics.coworkCoach.sampleGoal))
    assert.match(planner, /<button type="submit"[^>]*>Plan a drill<\/button>/)
    assert.doesNotMatch(planner, /disabled=/)
  }
})
