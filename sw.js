// Each release installs as a unit. An interrupted update leaves the previous
// HTML and its matching bundles intact. City recordings survive all upgrades.
const SHELL_PREFIX = 'gullylingo-shell-'
const SHELL_CACHE = SHELL_PREFIX + '95971903d1c79f13'
const POCKET_CACHE = 'gullylingo-pocket-v1'
const SHELL_FILES = [
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  "./assets/index-Bln3XC8-.js",
  "./assets/index-BfqZBEqE.css",
  "./assets/modulepreload-polyfill-BnyTyFZV.js",
  "./assets/PocketPanel-D-GQ275J.js",
  "./assets/PocketPanel-EQ217u0Y.css",
  "./assets/study-audio-7YiLD-Wn.js",
  "./assets/VoiceLabPanel-Dgzaf8I3.js",
  "./assets/VoiceLabPanel-DGoGmbDV.css",
  "./assets/atkinson-hyperlegible-next-latin-400-normal-FfmJh7DR.woff2",
  "./assets/atkinson-hyperlegible-next-latin-700-normal-Dpiyiu63.woff2",
  "./assets/newsreader-latin-400-italic-CEihAR-f.woff2",
  "./assets/newsreader-latin-400-normal-BFBkh4jY.woff2",
  "./assets/newsreader-latin-700-normal-rIgV_oaK.woff2"
]
const root = new URL('./', self.location.href)
const appShell = new Set(SHELL_FILES.map(file => new URL(file, root).href))

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE)
    const requests = [...appShell].map(url => new Request(url, {
      cache: url.includes('/assets/') ? 'force-cache' : 'reload'
    }))
    await cache.addAll(requests)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith(SHELL_PREFIX) && key !== SHELL_CACHE)
      .map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

async function serveShell(req, url) {
  const cache = await caches.open(SHELL_CACHE)
  if (req.mode === 'navigate') {
    try {
      const res = await fetch(req)
      if (res.ok || res.status < 500) return res
    } catch { /* The installed release is available below. */ }
    return (await cache.match('./index.html')) || Response.error()
  }
  const cached = await cache.match(url.href, { ignoreVary: true })
  if (cached) return cached
  const res = await fetch(req)
  if (res.ok && res.type === 'basic') {
    try { await cache.put(url.href, res.clone()) } catch { /* A full cache must not block playback. */ }
  }
  return res
}

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  const path = url.pathname.slice(root.pathname.length)
  if (path.startsWith('api/') || path.endsWith('.webm') || path.endsWith('.mp4')) return

  if (path.startsWith('voices/') && path.endsWith('.wav')) {
    event.respondWith(caches.open(POCKET_CACHE).then(async cache =>
      (await cache.match(req, { ignoreSearch: true })) || fetch(req)
    ))
    return
  }

  if (req.mode === 'navigate') {
    if (path && path !== 'index.html') return
  } else if (!appShell.has(url.href) && !/^scenes\/[a-z]+\/poster-(mobile|desktop)\.(avif|webp|jpg)$/.test(path)) {
    return
  }
  event.respondWith(serveShell(req, url))
})
