import { plateStill } from '../stage/lens-scenes.js'
import type { HintLangCode } from '../types/gullylingo'
import { clipBytes, matchesLessonClip } from '../lesson-integrity.js'
import endings from '../fare-endings.json'
import { POCKET_CITIES, canRestorePocket, firstCompletePack, getPocketPack, restoredHints } from '../pocket-packs.js'

export const PACK_UPDATED = 'gullylingo:pack-updated'
export const POCKET_CACHE = 'gullylingo-pocket-v1'
const SAVED_CITY = 'gullylingo-pocket-city'
const SAVED_HINTS = 'gullylingo-pocket-hints'

export function rememberHints(hints: string) {
  try { localStorage.setItem(SAVED_HINTS, hints) } catch { /* Storage is optional. */ }
}

// Old packs had one shared hint setting. Pin a working legacy language to
// this city before a visit to another destination can replace it.
export async function savedHintsFor(cityId: string): Promise<HintLangCode> {
  try {
    const key = SAVED_HINTS + '-' + cityId
    const pinned = localStorage.getItem(key)
    const selected = await restoredHints(cityId, [pinned, localStorage.getItem(SAVED_HINTS)], countCachedUrls)
    if (!pinned && selected !== 'en' && !localStorage.getItem(key)) {
      try { localStorage.setItem(key, selected) } catch { /* Optional. */ }
    }
    return selected as HintLangCode
  } catch { return 'en' }
}

// Look up recordings only for the home and bare Pocket shortcuts. If the
// learner navigates or reconnects during the lookup, leave the new URL alone.
export async function restoreOfflinePack() {
  if (navigator.onLine || !canRestorePocket(location) || !('caches' in window)) return
  const address = location.href
  const pack = await firstCompletePack(preferredCity(''), countCachedUrls)
  if (!pack || navigator.onLine || address !== location.href) return
  const url = new URL(location.href)
  url.searchParams.set('scene', 'pocket')
  url.searchParams.set('city', pack.id)
  url.searchParams.set('speak', pack.lang)
  url.searchParams.set('hints', await savedHintsFor(pack.id))
  if (navigator.onLine || address !== location.href) return
  history.replaceState(history.state, '', url)
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function preferredCity(fallback: string, explicitLanguage = false): string {
  const requested = new URLSearchParams(location.search).get('city')
  if (requested && POCKET_CITIES.some(city => city.id === requested)) return requested
  if (explicitLanguage) return fallback
  try {
    const saved = localStorage.getItem(SAVED_CITY)
    if (saved && POCKET_CITIES.some(city => city.id === saved)) return saved
  } catch { /* Private browsing. */ }
  return fallback
}

export function rememberCity(cityId: string) {
  try { localStorage.setItem(SAVED_CITY, cityId) } catch { /* The URL still works. */ }
  const url = new URL(location.href)
  if (url.searchParams.get('scene') === 'pocket') {
    url.searchParams.set('city', cityId)
    history.replaceState(null, '', url)
  }
}

async function ensureOfflineShell(): Promise<void> {
  if (!('serviceWorker' in navigator)) throw new Error('This browser cannot open the app offline.')
  let timer: number | undefined
  try {
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('The app is still downloading. Stay online and try saving again.')), 20000)
      })
    ])
  } finally {
    window.clearTimeout(timer)
  }
}

// On a first visit the street may be drawn before the service worker takes control.
// Keep what this device draws from: the paintings, or finished drawings in the
// format this browser chose. Art is optional and must never prevent learners from
// saving their recordings.
export async function saveOfflineDrawings(scenes: string[]) {
  const worker = navigator.serviceWorker
  if (!worker) return
  const signal = AbortSignal.timeout(6000)
  const waitFor = (target: EventTarget, ...events: string[]) => new Promise<void>(resolve => {
    const done = () => {
      for (const event of events) target.removeEventListener(event, done)
      signal.removeEventListener('abort', done)
      resolve()
    }
    for (const event of events) target.addEventListener(event, done)
    signal.addEventListener('abort', done)
  })
  // On first install, ready can resolve before clients.claim(). Fetching
  // during that gap would bypass the worker and leave the other scenes blank.
  if (!worker.controller) {
    await waitFor(worker, 'controllerchange')
    if (signal.aborted || !worker.controller) return
  }
  // React can mount the picture after window.load. Until the first image
  // settles, currentSrc can still be empty even with an active worker.
  const image = document.querySelector<HTMLImageElement>('.stage-still img')
  if (image && !image.currentSrc && !image.complete) await waitFor(image, 'load', 'error')
  if (signal.aborted) return
  const current = image?.currentSrc
  const format = current?.match(/poster-(?:mobile|desktop)(?:-2x)?\.(avif|webp|jpg)$/)?.[1]
  if (image && !format) return
  const drawings = new Set<string>()
  for (const scene of scenes) {
    // A phone turned on its side gets the wide painting.
    for (const size of ['mobile', 'desktop']) {
      drawings.add(new URL(image ? `./scenes/${scene}/poster-${size}.${format}` : plateStill(scene, size), location.href).href)
    }
  }
  await Promise.allSettled([...drawings].map(async url => {
    const res = await fetch(url, { cache: 'force-cache', signal, priority: 'low' })
    if (res.ok) await res.arrayBuffer()
  }))
}

// A visitor can leave the exercise before the first service worker takes
// control. Remember the visit in this page so the app can finish the download.
let practiceRequested = ''

export function requestPracticeAudio(lang?: string) {
  if (!('serviceWorker' in navigator)) return
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (connection?.saveData) return
  practiceRequested = lang && lang !== 'hi' ? 'save-bill-' + lang : 'save-practice'
  refreshPracticeAudio()
}

export function refreshPracticeAudio() {
  if (!practiceRequested || !navigator.onLine) return
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  const controller = navigator.serviceWorker?.controller
  if (connection?.saveData || !controller) return
  void saveOfflineDrawings(['chai', 'lab']).catch(() => {})
  try { controller.postMessage(practiceRequested) } catch { /* Retry after the controller changes. */ }
}

// Checking keys first avoids opening a missing clip for every unsaved city.
// Verify clip contents before offering a pack to an offline learner.
export async function storedPacks(verify = true) {
  if (!('caches' in window) || !(await caches.has(POCKET_CACHE))) return []
  const cache = await caches.open(POCKET_CACHE)
  const urls = new Set((await cache.keys()).map(request => request.url))
  if (!urls.size) return []
  const found = []
  for (const city of POCKET_CITIES) {
    const pack = getPocketPack(city.id)
    if (!pack.clipUrls.every(path => urls.has(new URL(path, location.href).href))) continue
    if (!verify || await countCachedUrls(pack.clipUrls) === pack.clipUrls.length) found.push(pack)
  }
  return found
}

// Updating the shell discards its drawings, but saved audio lives in a separate
// cache. Warm only artwork used by the packs the learner already has.
export async function refreshSavedArtwork() {
  if (!navigator.onLine || !navigator.serviceWorker?.controller) return
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (connection?.saveData) return
  const scenes = new Set<string>()
  for (const pack of await storedPacks(false)) {
    scenes.add('pocket')
    for (const item of pack.phrases) scenes.add(item.scene)
  }
  if (scenes.size) await saveOfflineDrawings([...scenes])
}

async function validClip(path: string, res?: Response): Promise<boolean> {
  if (res?.status !== 200) return false
  try { return await matchesLessonClip(path, await res.arrayBuffer()) } catch { return false }
}

export function audioSize(urls: string[], lang?: string) {
  const bonus = lang && Object.hasOwn(endings, lang) ? endings[lang as keyof typeof endings].bytes : 0
  return (urls.reduce((size, path) => size + clipBytes(path), bonus) / 1e6).toFixed(1) + ' MB'
}

// The alternate closing line belongs to the optional listening exercise.
// It has its own manifest so old city packs keep their original 35/41 counts.
export async function readRefusal(lang: string, signal: AbortSignal) {
  if (!Object.hasOwn(endings, lang)) throw Error('Unknown ride')
  const path = './practice/ride/' + lang + '.wav'
  const expected = endings[lang as keyof typeof endings]
  async function verified(response?: Response) {
    if (response?.status !== 200) return null
    const data = await response.arrayBuffer()
    if (data.byteLength !== expected.bytes) return null
    const digest = await crypto.subtle.digest('SHA-256', data)
    const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
    return hash === expected.sha256 ? data : null
  }
  const cache = 'caches' in window ? await caches.open(POCKET_CACHE).catch(() => null) : null
  if (cache) {
    const local = await cache.match(path, { ignoreVary: true }).then(verified).catch(() => null)
    if (local) return local
  }
  const response = await fetch(path, { signal })
  const data = await verified(response)
  if (!data) throw Error('Unexpected ride audio')
  if (cache && !signal.aborted) {
    await cache.put(path, new Response(data, { headers: { 'Content-Type': 'audio/wav' } })).catch(() => {})
  }
  return data
}

// A successful WAV response can still be a different speaker or language.
// Check the exact recording before local playback, even on a warm cache hit.
export async function readLessonClip(path: string, signal = AbortSignal.timeout(15000)) {
  let response: Response | undefined
  if (!navigator.onLine && 'caches' in window) {
    const cache = await caches.open(POCKET_CACHE)
    response = await cache.match(path, { ignoreSearch: true })
  }
  if (!response) response = await fetch(path, { signal })
  if (response.status !== 200) throw Error('Missing voice')
  const bytes = await response.arrayBuffer()
  if (!await matchesLessonClip(path, bytes)) throw Error('Voice file did not match this lesson')
  return bytes
}

export async function countCachedUrls(urls: string[]): Promise<number> {
  if (!('caches' in window)) return 0
  try {
    const cache = await caches.open(POCKET_CACHE)
    let hits = 0
    for (const u of urls) {
      const m = await cache.match(u, { ignoreSearch: true })
      if (await validClip(u, m)) hits++
    }
    return hits
  } catch {
    return 0
  }
}

// A familiar reply in one city can be a model answer in another. Share the
// cache check and write too, so simultaneous saves cannot both miss the clip.
const pendingClips = new Map<string, Promise<void>>()

async function storeClip(cache: Cache, url: string) {
  const existing = await cache.match(url, { ignoreSearch: true })
  if (await validClip(url, existing)) return
  // Remove a damaged response before fetching. The worker reads this cache.
  if (existing) await cache.delete(url, { ignoreSearch: true })
  if (!navigator.onLine) throw new Error('Reconnect and save again.')
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), cache: 'reload' }).catch(() => {
    throw new Error('Check your connection and save again.')
  })
  if (!res.ok) throw new Error('One clip is unavailable. Try saving again shortly.')
  if (!await validClip(url, res.clone())) {
    throw new Error('A voice file did not match this lesson. Reconnect and save again.')
  }
  try { await cache.put(url, res) } catch {
    throw new Error('Check available storage and save again.')
  }
}

function saveClip(cache: Cache, url: string) {
  const pending = pendingClips.get(url)
  if (pending) return pending
  const task = storeClip(cache, url).finally(() => pendingClips.delete(url))
  pendingClips.set(url, task)
  return task
}

export async function saveCityPackOffline(
  cityId: string,
  onProgress?: (done: number, total: number) => void,
  hints?: string
): Promise<number> {
  if (!('caches' in window)) throw new Error('Offline storage unavailable in this browser.')
  const selected = hints ?? new URLSearchParams(location.search).get('hints') ?? 'en'
  const pack = getPocketPack(cityId, selected)
  const urls = pack.downloadClips
  // Selection belongs to the initiating tap. A late download may finish after
  // a different city has been chosen in another part of the app.
  rememberCity(pack.id)
  if (selected && /^[a-z]{2}$/.test(selected)) rememberHints(selected)
  await ensureOfflineShell()
  const cache = await caches.open(POCKET_CACHE)
  const scenes = new Set(['pocket', ...pack.phrases.map(item => item.scene)])
  const drawings = saveOfflineDrawings([...scenes]).catch(() => {})
  const alternate = readRefusal(pack.lang, AbortSignal.timeout(6000)).catch(() => null)
  let saved = 0
  // Bound concurrency on slow connections. Finish the six essentials and
  // then the familiar replies before spending bandwidth on the full scenes.
  async function saveGroup(group: string[], incomplete: string) {
    for (let i = 0; i < group.length; i += 4) {
      const results = await Promise.allSettled(group.slice(i, i + 4).map(async url => {
        await saveClip(cache, url)
        saved++
        onProgress?.(saved, urls.length)
      }))
      const failed = results.find(result => result.status === 'rejected')
      if (failed) {
        const error = failed.reason
        const next = error instanceof Error && error.name === 'Error'
          ? error.message : 'Check available storage and save again.'
        throw new Error(incomplete + ' ' + next)
      }
    }
  }
  try {
    await saveGroup(pack.clipUrls, 'The ' + pack.city + ' pack is incomplete. Your saved clips are still here.')
    await saveGroup(pack.hintClips, pack.city + ' is ready. Some ' + pack.hintName + ' replies still need to download.')
    // Browsing an unsaved city later must not replace a working pair.
    try { localStorage.setItem(SAVED_HINTS + '-' + pack.id, pack.hintCode ?? (selected === pack.lang ? selected : 'en')) } catch { /* Optional. */ }
    await saveGroup(pack.sceneClips, 'The six exchanges are ready. Resume to finish saving the three scenes.')
    await Promise.all([drawings, alternate])
    return saved
  } finally {
    // A failed download can still leave new clips ready to play.
    window.dispatchEvent(new Event(PACK_UPDATED))
  }
}
