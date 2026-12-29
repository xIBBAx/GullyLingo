import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { placeList, stepOption, typedOption } from '../src/choose.js'
import { teaSigns } from '../src/tea-signs.js'
import { languages, scripts } from '../src/languages.js'
import { getLesson } from '../src/lesson.js'

const names = Object.entries(languages).map(([value, [text, note]]) => ({ value, text, note, noteLang: value }))
const named = at => names[at]?.text

test('arrow keys stop at the ends of the list', () => {
  assert.equal(stepOption('ArrowDown', 0, 3), 1)
  assert.equal(stepOption('ArrowDown', 2, 3), 2)
  assert.equal(stepOption('ArrowUp', 0, 3), 0)
  assert.equal(stepOption('End', 0, 3), 2)
  assert.equal(stepOption('Home', 2, 3), 0)
  assert.equal(stepOption('PageDown', 1, 10), 6)
  assert.equal(stepOption('a', 0, 3), null)
})

test('typing finds a language in either script', () => {
  assert.equal(named(typedOption(names, 'ta', 0)), 'Tamil')
  assert.equal(named(typedOption(names, 'த', 0)), 'Tamil')
  assert.equal(named(typedOption(names, 'বাং', 0)), 'Bengali')
  assert.equal(typedOption(names, 'zz', 0), null)
  assert.equal(typedOption(names, '', 0), null)
  // The same letter again walks through every name that starts with it.
  const mal = typedOption(names, 'm', 0)
  const mar = typedOption(names, 'mm', mal)
  assert.deepEqual([named(mal), named(mar)].sort(), ['Malayalam', 'Marathi'])
  // A longer word keeps matching the line it is already on.
  assert.equal(named(typedOption(names, 'mar', names.findIndex(n => n.value === 'mr'))), 'Marathi')
  // A note such as "saved" is not a name.
  assert.equal(typedOption([{ text: 'Pune', note: 'saved' }], 's', 0), null)
})

test('the chosen line opens exactly over its word and the list stays on the screen', () => {
  const screen = { width: 390, height: 844 }
  const row = { top: 88, height: 44 }
  const list = { width: 200, height: 440 }
  const over = placeList({ word: { left: 60, top: 300, height: 44 }, row, list, screen, gutter: 14 })
  assert.equal(over.top + row.top, 300)
  assert.equal(over.left, 46)
  assert.equal(over.scroll, 0)
  for (const top of [0, 120, 500, 800]) for (const left of [0, 180, 380]) for (const height of [120, 440, 1200]) {
    const place = placeList({ word: { left, top, height: 44 }, row, list: { width: 200, height }, screen, gutter: 14 })
    assert.ok(place.top >= 8 && place.top + place.height <= 836, 'fits top to bottom')
    assert.ok(place.left >= 8 && place.left + 200 <= 382, 'fits side to side')
    assert.ok(place.scroll >= 0 && place.scroll <= Math.max(0, height - place.height))
    assert.ok(place.from >= 0 && place.to >= 0)
  }
})

test('every sign uses the word for tea from that language’s own lesson', () => {
  assert.deepEqual(Object.keys(teaSigns).sort(), Object.keys(languages).sort())
  for (const [lang, word] of Object.entries(teaSigns)) {
    const lines = JSON.stringify(scripts[lang] ?? getLesson(lang, 'chai'))
    assert.ok(lines.includes(word), lang + ' ' + word)
  }
})

test('the browser never draws a control for us', () => {
  // Every choice, tick and arrow is Gully Lingo's own, so none can slip back in.
  const files = readdirSync('src/components').filter(name => name.endsWith('.tsx')).map(name => ['src/components/' + name, readFileSync('src/components/' + name, 'utf8')])
  for (const [name, source] of [...files, ['src/App.tsx', readFileSync('src/App.tsx', 'utf8')]]) {
    assert.doesNotMatch(source, /<select[\s>]/, name + ' uses a native dropdown')
    if (!name.endsWith('/Tick.tsx')) assert.doesNotMatch(source, /type="checkbox"/, name + ' uses a native checkbox')
  }
  assert.match(readFileSync('src/styles/choose.css', 'utf8'), /summary::-webkit-details-marker \{ display: none; \}/)
})
