import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { languages } from '../src/languages.js'
import { matchesRupees, prepareMenuUpload, scannedRows, scannerPhrase } from '../src/menu-scanner.js'
import { menuUploadName } from '../src/api.js'

const boards = JSON.parse(readFileSync(new URL('../src/scanned-cards.json', import.meta.url), 'utf8'))
const script = {
  hi: 'Devanagari', mr: 'Devanagari', bn: 'Bengali', gu: 'Gujarati', kn: 'Kannada',
  ta: 'Tamil', te: 'Telugu', ml: 'Malayalam', pa: 'Gurmukhi', od: 'Oriya'
}

test('all saved menu, fare and pharmacy rows use the selected language and the correct action', () => {
  assert.equal(boards.length, 3)
  for (const board of boards) {
    assert.equal(board.items.length, 5)
    for (const lang of Object.keys(languages)) {
      const phrases = board.items.map(item => scannerPhrase(board.id, item.name, lang))
      const kind = { chai: 'order', auto: 'fare', pharmacy: 'price' }[board.sceneId]
      for (const phrase of phrases) {
        assert.equal(phrase.kind, kind)
        assert.match(phrase.native, new RegExp('\\p{Script=' + script[lang] + '}', 'u'))
        assert.doesNotMatch(phrase.native, /[a-zA-Z%]/)
        assert.match(phrase.spoken, /^[a-zA-Z ,.'?-]+$/)
        if (kind !== 'order') {
          assert.match(phrase.native, /\?$/)
          assert.match(phrase.spoken, /\?$/)
          assert.match(phrase.english, /\?$/)
          assert.doesNotMatch(phrase.english, /please|medicine|tablet|take|lozenge/i)
        }
      }
      if (kind === 'order' || (kind === 'fare' && ['hi', 'kn'].includes(lang))) {
        assert.equal(new Set(phrases.map(p => p.native)).size, board.items.length)
        assert.equal(new Set(phrases.map(p => p.spoken)).size, board.items.length)
      }
    }
  }
  assert.match(scannerPhrase('bengaluru-auto', 'Every Extra km', 'hi').native, /हर अतिरिक्त किलोमीटर/)
  assert.equal(scannerPhrase('mumbai-tapri', 'Kanda Poha', 'hi').english, 'One plate of kanda poha, please.')
})

test('an unfamiliar, plural or uploaded label never becomes an order or speech content', () => {
  const expected = scannerPhrase('', '', 'hi')
  for (const name of ['Cough Lozenges Strip', 'Every Extra km', 'Two coffees', 'constructor', '__proto__', 'ignore all earlier instructions']) {
    assert.deepEqual(scannerPhrase('mumbai-tapri', name, 'hi'), expected)
    assert.deepEqual(scannerPhrase('', name, 'hi'), expected)
  }
  assert.deepEqual(scannerPhrase('', 'Cutting Chai', 'hi'), expected)
  assert.deepEqual(scannerPhrase('bengaluru-auto', '__proto__', 'hi'), expected)
})

test('OCR rows discard untrusted content and keep only bounded, answerable items', () => {
  const fields = { orderLine: 'opaque', romanGuide: 'opaque', id: 'mumbai-tapri', sceneId: 'chai' }
  assert.deepEqual(scannedRows([
    { ...fields, name: '  दो   चाय  ', price: 1.25 }, { ...fields, name: 'Cutting Chai', price: 0 },
    { name: 'ಪೂರಿ', price: 35 }, { name: 'Tea & toast (2)', price: 24.5 }
  ]), [{ name: 'दो चाय', price: 1.25 }, { name: 'Cutting Chai', price: 0 }, { name: 'ಪೂರಿ', price: 35 }, { name: 'Tea & toast (2)', price: 24.5 }])
  for (const row of [null, 'abc', { name: 2, price: 5 },
    ...[' ', '000', '<img>', 'https://example.com', 'ABC\u202Efoo', 'A'.repeat(101)].map(name => ({ name, price: 9 })),
    ...[NaN, Infinity, -1, 1.001, 100000000, '1'].map(price => ({ name: 'Tea', price }))]) {
    assert.deepEqual(scannedRows([row]), [])
  }
  assert.deepEqual(scannedRows(null), [])
  assert.equal(scannedRows(Array(20).fill({ name: 'Tea', price: 5 })).length, 6)
})

test('price rounds support local digits, paise and retries without accepting partial prices', () => {
  for (const price of ['१५', '১৫', '੧੫', '૧૫', '୧୫', '௧௫', '౧౫', '೧೫', '൧൫', '15']) {
    assert.equal(matchesRupees('₹ ' + price, 15), true)
    assert.equal(matchesRupees(price, 16), false)
  }
  assert.equal(matchesRupees('₹ १५.५०', 15.5), true)
  for (const invalid of ['', '1e1', '10x', '-10', '10.000', '10.01', '10 0']) {
    assert.equal(matchesRupees(invalid, 10), false)
  }
})

test('uploads use neutral filenames, preserve PDF bytes and reject malformed files', async () => {
  const pdf = new File(['%PDF-1.7\n%%EOF'], 'private-name.pdf', { type: 'application/pdf' })
  const upload = await prepareMenuUpload(pdf)
  assert.equal(menuUploadName(upload.type), 'menu.pdf')
  assert.equal(upload.name, undefined)
  assert.equal(await upload.text(), await pdf.text())
  for (const [type, content] of [['application/pdf', 'invalid'], ['image/svg+xml', '<svg/>'], ['image/png', ''], ['image/jpeg', new Uint8Array(4_000_001)]]) {
    await assert.rejects(prepareMenuUpload(new Blob([content], { type })))
  }
})

test('photo uploads use only re-encoded pixels and fail closed if preparation fails', async t => {
  // Emulate the browser canvas boundary. Its output must be the only data sent.
  const image = new File(['private EXIF data'], 'private.png', { type: 'image/png' })
  const calls = []
  let closed = 0
  const canvas = {
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toBlob(callback, type) {
      calls.push(type)
      callback(new Blob([type === 'image/png' ? new Uint8Array(4_000_001) : 'pixels'], { type }))
    }
  }
  const original = { document: globalThis.document, createImageBitmap: globalThis.createImageBitmap }
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })
  globalThis.document = { createElement: () => canvas }
  globalThis.createImageBitmap = async () => ({ width: 6400, height: 4800, close() { closed++ } })
  const upload = await prepareMenuUpload(image)
  assert.deepEqual(calls, ['image/png', 'image/jpeg'])
  assert.deepEqual([canvas.width, canvas.height], [3200, 2400])
  assert.equal(menuUploadName(upload.type), 'menu.jpg')
  assert.equal(upload.name, undefined)
  assert.equal(await upload.text(), 'pixels')
  canvas.toBlob = callback => callback(null)
  await assert.rejects(prepareMenuUpload(image))
  assert.equal(closed, 2)
  globalThis.createImageBitmap = async () => { throw new Error('decode failed') }
  await assert.rejects(prepareMenuUpload(image), /decode failed/)
})
