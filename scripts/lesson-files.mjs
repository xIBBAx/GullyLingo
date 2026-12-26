import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { SCENE_IDS } from '../src/scenes.js'
import { languages } from '../src/languages.js'
import { clipFileFor } from '../src/pocket-packs.js'
import timing from '../docs/lesson-timing.json' with { type: 'json' }

const kinds = ['line-clear', 'line-street', 'model-clear', 'response-street']
const base = 'https://xibbax.github.io/GullyLingo/'
const maxSize = 22050 * 15 * 2 + 44
export const lessonFiles = SCENE_IDS.flatMap(scene => Object.keys(languages).flatMap(lang =>
  [0, 1, 2].flatMap(step => kinds.map(part => clipFileFor(scene, lang, step, part))))).sort()

if (lessonFiles.length !== 360 || new Set(lessonFiles).size !== 360 ||
    !lessonFiles.every(n => /^\.\/voices\/(?:auto-|pharmacy-)?[a-z]{2}-[012]-(?:line-clear|line-street|model-clear|response-street)\.wav$/.test(n))) {
  throw Error('Check the public voice inventory')
}

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
export function voiceDigest(files) {
  return digest(lessonFiles.map(name => digest(files.get(name)) + '  ' + name + '\n').join(''))
}

// A transient CDN error on one WAV should not force a fresh download of
// the whole collection. Honour Retry-After and keep the original deadline.
async function getFile(name, work) {
  const url = new URL(name, base)
  const options = {
    redirect: 'error', credentials: 'omit',
    signal: AbortSignal.any([work.signal, AbortSignal.timeout(30000)])
  }
  const response = await fetch(url, options)
  if (![502, 503, 504].includes(response.status)) return response
  const after = response.headers.get('retry-after') ?? '1'
  const wait = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now()
  if (!Number.isFinite(wait) || wait > 20000) return response
  await response.body?.cancel()
  await delay(Math.max(1000, wait), undefined, { signal: options.signal })
  return fetch(url, options)
}

// Explicit public build only. No account, speech calls or access to private files.
// Check the entire collection before a single downloaded byte reaches disk.
export async function publicVoices() {
  const files = new Map()
  const todo = lessonFiles.slice()
  const work = new AbortController()
  async function load() {
    while (todo.length && !work.signal.aborted) {
      const name = todo.shift()
      const response = await getFile(name, work)
      if (response.status !== 200 || !response.body) throw Error(name + ' returned ' + response.status)
      const parts = []
      let size = 0
      for await (const part of response.body) {
        size += part.byteLength
        if (size > maxSize) throw Error('Unexpected size for ' + name)
        parts.push(part)
      }
      if (size <= 44) throw Error('Empty public clip ' + name)
      files.set(name, Buffer.concat(parts, size))
    }
  }
  try {
    await Promise.all(Array.from({ length: 3 }, load))
  } finally {
    work.abort()
  }
  if (voiceDigest(files) !== timing.summary.sortedSha256ListDigest) {
    throw Error('Public voices do not match this version. Check the release before building.')
  }
  return files
}
