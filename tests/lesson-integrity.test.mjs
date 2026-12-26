import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import timing from '../docs/lesson-timing.json' with { type: 'json' }
import manifest from '../src/lesson-integrity.json' with { type: 'json' }
import { lessonFiles } from '../scripts/lesson-files.mjs'
import { clipBytes, matchesLessonClip } from '../src/lesson-integrity.js'

const voice = code => './voices/' + code + '-1-model-clear.wav'
const publicClip = async code => {
  const raw = await readFile(new URL('../public/' + voice(code), import.meta.url))
  return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
}

test('every lesson hash contributes to the published sorted collection digest', () => {
  assert.deepEqual(Object.keys(manifest), lessonFiles)
  const hashes = new Set()
  const collection = createHash('sha256')
  for (const path of lessonFiles) {
    const bytes = clipBytes(path)
    assert.ok(Number.isInteger(bytes) && bytes > 44 && bytes % 2 === 0)
    const hash = Buffer.from(manifest[path][1], 'base64')
    assert.equal(hash.byteLength, 32)
    hashes.add(hash.toString('hex'))
    collection.update(hash.toString('hex') + '  ' + path + '\n')
  }
  assert.equal(hashes.size, timing.summary.distinct)
  assert.equal(collection.digest('hex'), timing.summary.sortedSha256ListDigest)
})

test('four real lesson WAVs match only their own entries', async () => {
  const codes = ['hi','gu','ta','ml']
  for (const code of codes) {
    const bytes = await publicClip(code)
    assert.equal(clipBytes(voice(code)), bytes.byteLength)
    for (const label of codes) {
      assert.equal(await matchesLessonClip(voice(label), bytes), code === label)
    }
  }
})

test('a plausible header or correct file size cannot hide a substituted response', async () => {
  const path = voice('hi')
  const raw = await publicClip('hi')
  for (const index of [0, 43, 44, raw.byteLength - 1]) {
    const damaged = raw.slice(0)
    new Uint8Array(damaged)[index] ^= 1
    assert.equal(await matchesLessonClip(path, damaged), false)
  }
  const portal = new Uint8Array(raw.byteLength)
  portal.set(new TextEncoder().encode('<!DOCTYPE html><title>Wi-Fi login</title>'))
  for (const invalid of [portal.buffer, raw.slice(0, -2), new ArrayBuffer(raw.byteLength + 2),
    new Uint8Array(raw), null, undefined, { byteLength: raw.byteLength }, Object.create(ArrayBuffer.prototype)]) {
    assert.equal(await matchesLessonClip(path, invalid), false)
  }
})

test('only canonical local lesson paths admit a size or a verified clip', async () => {
  const path = voice('hi')
  const raw = await publicClip('hi')
  for (const bad of [null,undefined,[path],'constructor','__proto__','toString','',
    path.slice(2),path.toUpperCase(),path + '?v=1',path + '#1',path.replace('voices','voices/../voices'),
    './voices/hi-9-model-clear.wav','https://example.invalid/' + path]) {
    assert.equal(clipBytes(bad), 0)
    assert.equal(await matchesLessonClip(bad, raw), false)
  }
})

test('unavailable and rejecting Web Crypto cannot turn length into success', async () => {
  const raw = await publicClip('hi')
  const original = Object.getOwnPropertyDescriptor(globalThis,'crypto')
  try {
    for (const value of [undefined, {}, { subtle: { digest: async () => { throw Error('Unavailable') } } }]) {
      Object.defineProperty(globalThis,'crypto',{ value, configurable:true })
      assert.equal(await matchesLessonClip(voice('hi'),raw), false)
    }
  } finally {
    Object.defineProperty(globalThis,'crypto',original)
  }
  assert.equal(await matchesLessonClip(voice('hi'),raw), true)
})
