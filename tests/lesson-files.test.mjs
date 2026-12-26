import assert from 'node:assert/strict'
import test from 'node:test'
import { publicVoices, lessonFiles, voiceDigest } from '../scripts/lesson-files.mjs'

test('public release inputs are a fixed set of 360 voice URLs with a name-sensitive digest', () => {
  assert.equal(lessonFiles.length, 360)
  assert.deepEqual(lessonFiles.slice().sort(), lessonFiles)
  const files = new Map(lessonFiles.map((name, i) => [name, Buffer.from(String(i))]))
  const baseline = voiceDigest(files)
  const reverse = new Map([...files].reverse())
  assert.equal(voiceDigest(reverse), baseline)
  const [a, b] = lessonFiles
  files.set(a, reverse.get(b))
  files.set(b, reverse.get(a))
  assert.notEqual(voiceDigest(files), baseline)
  files.delete(b)
  assert.throws(() => voiceDigest(files))
})

test('the public packager rejects a changed collection, sends no credentials and never follows redirects', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://xibbax.github.io')
    assert(url.pathname.startsWith('/GullyLingo/voices/'))
    assert.equal(url.search, '')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert(!options.headers)
    requests.push(url.pathname.replace('/GullyLingo/', './'))
    return new Response(new Uint8Array(64))
  })
  await assert.rejects(publicVoices(), /do not match/)
  assert.deepEqual(requests.sort(), lessonFiles)
})

test('a partial, missing or oversized response stops the public audio build', async t => {
  const bad = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  await assert.rejects(publicVoices(), /returned 404/)
  bad.mock.mockImplementation(async () => new Response(new Uint8Array(44)))
  await assert.rejects(publicVoices(), /Empty public clip/)
  bad.mock.mockImplementation(async () => new Response(new Uint8Array(22050 * 15 * 2 + 45)))
  await assert.rejects(publicVoices(), /Unexpected size/)
})
