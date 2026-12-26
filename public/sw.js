// Each release installs as a unit. An interrupted update leaves the previous
// HTML and its matching bundles intact. City recordings survive all upgrades.
const SHELL_PREFIX = 'gullylingo-shell-'
const SHELL_CACHE = SHELL_PREFIX + '__SHELL_VERSION__'
const POCKET_CACHE = 'gullylingo-pocket-v1'
const SHELL_FILES = [
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  /*__PRECACHE_ASSETS__*/
]
const root = new URL('./', self.location.href)
const appShell = new Set(SHELL_FILES.map(file => new URL(file, root).href))

// The recorded order and the dub are only wanted in Street practice and Dubbing.
// Keep them out of the initial download and replace them with the matching release.
const practiceFiles = new Set(['ask', 'change', 'confirm', 'total', 'source-hi', 'dub-ta']
  .map(key => new URL('./practice/chai-' + key + '.wav', root).href))
let savingPractice
async function savePractice() {
  const cache = await caches.open(SHELL_CACHE)
  const missing = []
  for (const url of practiceFiles) {
    if (!(await cache.match(url, { ignoreVary: true }))) missing.push(new Request(url, { cache: 'reload' }))
  }
  if (missing.length) await cache.addAll(missing)
}

self.addEventListener('message', event => {
  if (event.data !== 'save-practice') return
  // A failed download is optional and can be retried when the device reconnects.
  savingPractice ??= savePractice().catch(() => {}).finally(() => { savingPractice = null })
  event.waitUntil(savingPractice)
})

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
  } else if (!appShell.has(url.href) && !practiceFiles.has(url.href) && !/^scenes\/[a-z]+\/poster-(mobile|desktop)\.(avif|webp|jpg)$/.test(path)) {
    return
  }
  event.respondWith(serveShell(req, url))
})
