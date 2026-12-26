// GullyLingo Smart Offline Service Worker
// Caches the lightweight app shell on install (NEVER pre-caches all 39 MB of WAVs).
// Plays saved city survival packs 100% offline from CacheStorage ('gullylingo-pocket-v1').

const SHELL_CACHE = 'gullylingo-shell-v1'
const POCKET_CACHE = 'gullylingo-pocket-v1'

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
  , './assets/index-C8M6TULu.css', './assets/index-DQzafl23.js', './assets/pixiSceneEngine-Cj7wq0Yx.js', './assets/PocketPanel-0QC8oXTJ.js', './assets/rolldown-runtime-BLXQ4ufn.js', './assets/vendor-gsap-B-kaMygS.js', './assets/vendor-react-CU1MWjoB.js', './assets/VoiceLabPanel-B9SAeSfQ.js', './assets/VoiceLabPanel-mdHkzj0z.css'
]

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(cache =>
      Promise.allSettled(SHELL_FILES.map(async u => {
        const absUrl = new URL(u, self.location.href).href
        const res = await fetch(new Request(absUrl, { cache: 'reload' }))
        if (res.ok) await cache.put(absUrl, res)
      }))
    ).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k.startsWith('gullylingo-') && k !== SHELL_CACHE && k !== POCKET_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Never intercept cross-origin APIs (Cloudflare Worker) or live /api/* calls
  if (url.origin !== self.location.origin) return
  if (url.pathname.includes('/api/')) return

  // Never cache video plates in SW (browser HTTP range cache handles streaming; keeps PWA compact)
  if (url.pathname.endsWith('.webm') || url.pathname.endsWith('.mp4')) return

  // Audio clips: serve from saved Pocket pack cache first, else network
  if (url.pathname.endsWith('.wav')) {
    event.respondWith(
      caches.open(POCKET_CACHE).then(async cache => {
        const hit = await cache.match(req, { ignoreSearch: true })
        if (hit) return hit
        return fetch(req)
      })
    )
    return
  }

  // Navigation requests (HTML): network-first when online, cached index.html when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(SHELL_CACHE).then(c => c.put('./index.html', copy))
          }
          return res
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE)
          return (await cache.match('./index.html')) || (await cache.match('./'))
        })
    )
    return
  }

  // Static app shell assets (JS, CSS, fonts, images): cache-first with URL-keyed lookup (handles crossorigin ES modules offline)
  event.respondWith(
    caches.open(SHELL_CACHE).then(async cache => {
      const hit = (await cache.match(req, { ignoreVary: true })) || (await cache.match(url.href, { ignoreVary: true }))
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok && res.type === 'basic') {
        cache.put(url.href, res.clone())
      }
      return res
    })
  )
})
