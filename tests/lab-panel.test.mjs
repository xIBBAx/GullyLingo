import test from 'node:test'
import assert from 'node:assert/strict'
import { readLabPanel, setLabPanelLink } from '../src/lab-panel.js'

const page = query => new URL('https://example.org/GullyLingo/?' + query)

test('a saved exercise is round-trippable only in its actual parent view', () => {
  for (const [scene, panel, hash] of [
    ['lab', 'dubbing', '#dubComparison'],
    ['lab', 'diagnostics', '#diagnostics'],
    ['agent', 'city', '#cityPractice']
  ]) {
    const url = page('scene=' + scene + '&speak=ta&hints=hi' + hash)
    assert.equal(readLabPanel(url), panel)
    setLabPanelLink(url, panel)
    assert.equal(url.hash, '')
    assert.equal(readLabPanel(new URL(url.href)), panel)
    assert.equal(url.searchParams.get('hints'), 'hi')
    assert.equal(url.searchParams.get('speak'), 'ta')
    url.searchParams.set('scene', 'pocket')
    assert.equal(readLabPanel(url), null)
    setLabPanelLink(url, panel)
    assert.equal(url.searchParams.has('panel'), false)
  }
})

test('leaving a panel clears only its own route and ignores unsupported sections', () => {
  const url = page('scene=lab&panel=diagnostics#other')
  setLabPanelLink(url, 'dubbing')
  assert.equal(readLabPanel(url), 'dubbing')
  setLabPanelLink(url, null)
  assert.equal(url.search, '?scene=lab')
  assert.equal(url.hash, '#other')
  for (const query of ['scene=lab', 'scene=agent&panel=diagnostics', 'scene=lab&panel=city',
    'scene=agent&panel=__proto__', 'scene=turn#cityPractice', 'panel=dubbing', 'scene=lab&panel=constructor']) {
    assert.equal(readLabPanel(page(query)), null)
  }
})
