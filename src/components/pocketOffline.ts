import { getPocketPack } from '../pocket-packs.js'

export const POCKET_CACHE = 'gullylingo-pocket-v1'
export const SHELL_CACHE = 'gullylingo-shell-v1'

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export async function cacheActiveAppShell(): Promise<void> {
  if (!('caches' in window)) return
  const cache = await caches.open(SHELL_CACHE)
  const urls = new Set<string>([
    './',
    './index.html',
    './manifest.webmanifest',
    './icon.svg',
    './icon-192.png',
    './icon-512.png'
  ])
  for (const el of document.querySelectorAll('script[src], link[rel="stylesheet"]')) {
    const u = (el as HTMLScriptElement).src || (el as HTMLLinkElement).href
    if (u && u.startsWith(location.origin)) urls.add(u)
  }
  for (const entry of performance.getEntriesByType('resource')) {
    if (
      entry.name.startsWith(location.origin) &&
      /\.(?:js|css|woff2?|svg|png|webp|avif|jpg|webmanifest)(?:\?|$)/i.test(entry.name) &&
      !entry.name.includes('/voices/')
    ) {
      urls.add(entry.name)
    }
  }
  await Promise.allSettled(
    [...urls].map(async u => {
      const hit = await cache.match(u)
      if (!hit) {
        const res = await fetch(u)
        if (res.ok) await cache.put(u, res)
      }
    })
  )
}

export async function countCachedUrls(urls: string[]): Promise<number> {
  if (!('caches' in window)) return 0
  try {
    const cache = await caches.open(POCKET_CACHE)
    let hits = 0
    for (const u of urls) {
      const m = await cache.match(u, { ignoreSearch: true })
      if (m) hits++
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
  await cacheActiveAppShell()
  const cache = await caches.open(POCKET_CACHE)
  let saved = 0
  for (const url of pack.clipUrls) {
    const existing = await cache.match(url, { ignoreSearch: true })
    if (!existing) {
      const res = await fetch(url)
      if (!res.ok) throw new Error('Could not download clip ' + url)
      await cache.put(url, res)
    }
    saved++
    onProgress?.(saved, pack.clipUrls.length)
  }
  return saved
}
