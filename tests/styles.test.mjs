import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import postcss from 'postcss'
import { LAYERS, streetStyles } from '../build/styles.mjs'
import { theme } from '../src/theme.js'

// These run the build rule on small samples in memory. Nothing is written.
const run = (css, name = 'bill.css') => postcss([streetStyles()]).process(css, { from: '/sample/' + name }).then(result => result.css)

test('a raw colour, a misspelt layer or an unregistered stylesheet stops the build', async () => {
  for (const css of ['a { color: #194d39 }', 'a { background: rgb(74 41 14 / .4) }', 'a { border: 1px solid #fff }']) {
    await assert.rejects(run(css), /as a colour from src\/theme\.js/)
  }
  await assert.rejects(run('a { color: var(--ink) }', 'surprise.css'), /has no layer/)
  await assert.rejects(run('a { text-decoration: underline }'), /does not underline/)
  await assert.doesNotReject(run('a { color: color-mix(in srgb, var(--ink) 40%, transparent) }'))
})

test('every stylesheet states the same layer order, so loading order cannot change the look', async () => {
  const first = '@layer ' + LAYERS.join(', ')
  for (const name of ['bill.css', 'frame.css', 'order.css']) {
    const css = await run('@import "x.css";\n.a { color: var(--ink) }', name)
    assert.ok(css.indexOf(first) > css.indexOf('@import') && css.indexOf(first) < css.indexOf('.a'), name)
  }
  assert.match(await run('.a { color: var(--ink) }', 'frame.css'), /@layer frame \{\s*\.a/)
})

test('the theme expands from one file and keeps text readable', async () => {
  const css = await run('@theme;')
  for (const value of Object.values(theme)) assert.ok(css.includes(value))
  const light = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * b
  }
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
  for (const [text, ground] of [['ink', 'paper'], ['muted', 'paper'], ['muted', 'wash'], ['pen', 'paper'], ['pen', 'wash'], ['penOnDark', 'night'], ['paper', 'ink']]) {
    assert.ok(contrast(theme[text], theme[ground]) >= 4.5, `${text} on ${ground} is ${contrast(theme[text], theme[ground]).toFixed(2)}`)
  }
})

test('no page keeps the browser’s blue tap flash or blue selection', async () => {
  const css = await run('@theme;')
  assert.match(css, /:root \{[^}]*-webkit-tap-highlight-color: transparent/)
  assert.match(css, /::selection \{[^}]*currentColor/)
  // One place decides. A stylesheet that brings its own would come back unseen.
  for (const file of [...readdirSync('src/styles').map(f => 'src/styles/' + f), 'watch/watch.css', 'mohan/sheet.css', 'first-look/first-look.css']) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /::selection|tap-highlight/, file)
  }
})

test('pages, icons and the install manifest use the same colours', () => {
  const known = new Set(Object.values(theme))
  const pages = readdirSync('watch', { recursive: true }).filter(f => f.endsWith('.html')).map(f => 'watch/' + f)
  for (const file of ['index.html', 'mohan/index.html', 'first-look/index.html', 'public/kettle.svg', 'docs/logo.svg', 'docs/logo-light.svg', 'public/manifest.webmanifest', ...pages]) {
    for (const [hex] of readFileSync(file, 'utf8').matchAll(/#[0-9a-f]{6}\b/gi)) assert.ok(known.has(hex.toLowerCase()), `${file} uses ${hex}`)
  }
})
