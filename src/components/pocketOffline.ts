import { POCKET_CITIES, firstCompletePack, getPocketPack } from '../pocket-packs.js'

export const POCKET_CACHE = 'gullylingo-pocket-v1'
const SAVED_CITY = 'gullylingo-pocket-city'
const SAVED_HINTS = 'gullylingo-pocket-hints'

export function rememberHints(hints: string) {
  try { localStorage.setItem(SAVED_HINTS, hints) } catch { /* Storage is optional. */ }
}

// Only a new, address-free offline launch should restore a pack. A shared
// scene, saved exercise or language link always takes precedence.
export async function restoreOfflinePack() {
  if (navigator.onLine || location.search || location.hash || !('caches' in window)) return
  const pack = await firstCompletePack(preferredCity(''), countCachedUrls)
  if (!pack || navigator.onLine || location.search || location.hash) return
  const url = new URL(location.href)
  url.searchParams.set('scene', 'pocket')
  url.searchParams.set('city', pack.id)
  url.searchParams.set('speak', pack.lang)
  try {
    const hints = localStorage.getItem(SAVED_HINTS)
    if (hints && /^[a-z]{2}$/.test(hints)) url.searchParams.set('hints', hints)
  } catch { /* The city still works if storage is disabled. */ }
  history.replaceState(null, '', url)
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

// On a first visit the hero may finish before the service worker takes control.
// Warm the installed shell with the actual image format this browser selected.
// Art is optional and must never prevent learners from saving their recordings.
export async function saveOfflinePosters(scenes: string[]) {
  if (!navigator.serviceWorker.controller) return
  const current = document.querySelector<HTMLImageElement>('.stage-poster-img')?.currentSrc
  const format = current?.match(/poster-(?:mobile|desktop)\.(avif|webp|jpg)$/)?.[1]
  if (!format || !current) return
  const posters = new Set([current])
  for (const scene of scenes) {
    for (const size of ['mobile', 'desktop']) {
      posters.add(new URL(`./scenes/${scene}/poster-${size}.${format}`, location.href).href)
    }
  }
  const signal = AbortSignal.timeout(6000)
  await Promise.allSettled([...posters].map(async url => {
    const res = await fetch(url, { cache: 'force-cache', signal, priority: 'low' })
    if (res.ok) await res.arrayBuffer()
  }))
}

// Updating the shell discards its posters, but saved audio lives in a separate
// cache. Warm only artwork used by the packs the learner already has.
export async function refreshSavedArtwork() {
  if (!navigator.onLine || !navigator.serviceWorker?.controller || !('caches' in window)) return
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (connection?.saveData || !(await caches.has(POCKET_CACHE))) return
  const cache = await caches.open(POCKET_CACHE)
  const urls = new Set((await cache.keys()).map(request => request.url))
  if (!urls.size) return
  const scenes = new Set<string>()
  for (const city of POCKET_CITIES) {
    const pack = getPocketPack(city.id)
    if (pack.clipUrls.every(path => urls.has(new URL(path, location.href).href))) {
      scenes.add('pocket')
      for (const item of pack.phrases) scenes.add(item.scene)
    }
  }
  if (scenes.size) await saveOfflinePosters([...scenes])
}

async function validClip(res?: Response): Promise<boolean> {
  if (!res?.ok || res.status !== 200) return false
  const bytes = await res.arrayBuffer()
  if (bytes.byteLength <= 44) return false
  const view = new DataView(bytes)
  return view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57415645 &&
    view.getUint32(4, true) + 8 <= bytes.byteLength
}

export async function countCachedUrls(urls: string[]): Promise<number> {
  if (!('caches' in window)) return 0
  try {
    const cache = await caches.open(POCKET_CACHE)
    let hits = 0
    for (const u of urls) {
      const m = await cache.match(u, { ignoreSearch: true })
      if (await validClip(m)) hits++
    }
    return hits
  } catch {
    return 0
  }
}

export async function saveCityPackOffline(
  cityId: string,
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  if (!('caches' in window)) throw new Error('Offline storage unavailable in this browser.')
  const pack = getPocketPack(cityId)
  await ensureOfflineShell()
  const cache = await caches.open(POCKET_CACHE)
  const scenes = new Set(['pocket', ...pack.phrases.map(item => item.scene)])
  const posters = saveOfflinePosters([...scenes]).catch(() => {})
  let saved = 0
  for (const url of pack.clipUrls) {
    const existing = await cache.match(url, { ignoreSearch: true })
    if (!await validClip(existing)) {
      if (existing) await cache.delete(url, { ignoreSearch: true })
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
      if (!await validClip(res.clone())) throw new Error('A voice clip was incomplete. Reconnect and try saving again.')
      await cache.put(url, res)
    }
    saved++
    onProgress?.(saved, pack.clipUrls.length)
  }
  await posters
  rememberCity(pack.id)
  const hints = new URLSearchParams(location.search).get('hints')
  if (hints && /^[a-z]{2}$/.test(hints)) rememberHints(hints)
  return saved
}
