// Each release installs as a unit. An interrupted update leaves the previous
// HTML and its matching bundles intact. City recordings survive all upgrades.
const SHELL_PREFIX = 'gullylingo-shell-'
const SHELL_CACHE = SHELL_PREFIX + 'fc26758f70c804d1'
const POCKET_CACHE = 'gullylingo-pocket-v1'
const SHELL_FILES = [
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  "./assets/index-MQF7S-Lf.js",
  "./assets/index-JWzacZSQ.css",
  "./assets/modulepreload-polyfill-BnyTyFZV.js",
  "./assets/PocketPanel-BUZPjDj5.js",
  "./assets/PocketPanel-CMwN8Fhu.css",
  "./assets/study-audio-7YiLD-Wn.js",
  "./assets/VoiceLabPanel-CPNrOJjJ.js",
  "./assets/VoiceLabPanel-CQKeS7_y.css",
  "./assets/atkinson-hyperlegible-next-latin-400-normal-FfmJh7DR.woff2",
  "./assets/atkinson-hyperlegible-next-latin-700-normal-Dpiyiu63.woff2",
  "./assets/newsreader-latin-400-italic-CEihAR-f.woff2",
  "./assets/newsreader-latin-400-normal-BFBkh4jY.woff2",
  "./assets/newsreader-latin-700-normal-rIgV_oaK.woff2",
  "./assets/noto-sans-bengali-bengali-wght-normal-ClmTIVcr.woff2",
  "./assets/noto-sans-devanagari-devanagari-wght-normal-DLJbwLm2.woff2",
  "./assets/noto-sans-gujarati-gujarati-wght-normal-C1ZCR2dR.woff2",
  "./assets/noto-sans-gurmukhi-gurmukhi-wght-normal-S8tIJcbK.woff2",
  "./assets/noto-sans-kannada-kannada-wght-normal-CdFj8rrf.woff2",
  "./assets/noto-sans-malayalam-malayalam-wght-normal-qcynNhUc.woff2",
  "./assets/noto-sans-oriya-oriya-wght-normal-BMXemEtO.woff2",
  "./assets/noto-sans-tamil-tamil-wght-normal-D1EP2TUl.woff2",
  "./assets/noto-sans-telugu-telugu-wght-normal-TRb9oAe1.woff2"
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
