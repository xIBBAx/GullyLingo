// Each release installs as a unit. An interrupted update leaves the previous
// HTML and its matching bundles intact. City recordings survive all upgrades.
const SHELL_PREFIX = 'gullylingo-shell-'
const SHELL_CACHE = SHELL_PREFIX + '8d9c4b3df66a23e7'
const POCKET_CACHE = 'gullylingo-pocket-v1'
const SHELL_FILES = [
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  "./assets/index-DxOxxlCS.js",
  "./assets/index-BI4zU3OA.css",
  "./assets/modulepreload-polyfill-BnyTyFZV.js",
  "./assets/PocketPanel-Snx4jx3n.js",
  "./assets/PocketPanel-B3RWueHq.css",
  "./assets/study-audio-7YiLD-Wn.js",
  "./assets/VoiceLabPanel-CI11jm0g.js",
  "./assets/VoiceLabPanel-BPFs3yqr.css",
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
// Stable URLs can outlive the recording. Migrate only exact matches and never
// let an unavailable dub prevent the Hindi conversation from working offline.
const practiceHashes = { "chai-ask.wav":"260494bf82ff781ad413174d97971ece1ac315bd247fd2f6b2e036f119786fe4","chai-change.wav":"a2623b076676dfb6b87e071ba63b0d81dbe302577b02c9b86b134a58bf2bd22e","chai-confirm.wav":"d7bfead03c1258a17ab068efe75306773e8ffc95be767e78baf2cf5f975306a4","chai-dub-ta.wav":"d803faf6c2dbf5dce10447d7e38eeecc9fe97dbb47eff0356b8522a692bd936d","chai-source-hi.wav":"42946d40513462f0acdf1264058033ee970ebfc871608463f3de66755e9020f4","chai-total.wav":"b0c228f090aad2252cb67ca760b0fadf3faec6f0649d022222f20a9608228b76" }
const practiceFiles = new Set(['ask', 'change', 'confirm', 'total', 'source-hi', 'dub-ta']
  .map(key => new URL('./practice/chai-' + key + '.wav', root).href))

async function matchesRecording(url, response) {
  const expected = practiceHashes[url.split('/').pop()]
  if (!expected || !response || response.status !== 200) return false
  const bytes = await response.clone().arrayBuffer()
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') === expected
}

async function copyRecordings(previous, current) {
  const old = await caches.open(previous)
  for (const url of practiceFiles) {
    if (await current.match(url, { ignoreVary: true })) continue
    const saved = await old.match(url, { ignoreVary: true })
    if (await matchesRecording(url, saved)) await current.put(url, saved)
  }
}

// An open tab can still request a previous lazy module after clients.claim().
// Keep one generation of deferred scripts and CSS. The private suffix prevents
// copying them on the next upgrade or matching a current bundle by mistake.
function deferredAsset(url) {
  return url.href.startsWith(root.href) && !url.search && !appShell.has(url.href) &&
    /^assets\/(?!index-)[\w-]+\.(?:js|css)$/.test(url.pathname.slice(root.pathname.length))
}

async function copyDeferredAssets(previous, current) {
  const old = await caches.open(previous)
  for (const req of await old.keys()) {
    if (!deferredAsset(new URL(req.url))) continue
    const response = await old.match(req, { ignoreVary: true })
    if (response?.ok) await current.put(req.url + '?previous', response)
  }
}

let activating
let savingPractice
async function savePractice() {
  // Chromium may send a message before the activate event even starts.
  // Wait for the new controller to finish copying the saved recordings.
  const controller = self.registration?.active
  if (controller?.state === 'activating') {
    await new Promise(resolve => controller.addEventListener('statechange', resolve, { once: true }))
    if (controller.state !== 'activated') return
  }
  await activating
  const cache = await caches.open(SHELL_CACHE)
  await Promise.allSettled([...practiceFiles].map(async url => {
    if (await cache.match(url, { ignoreVary: true })) return
    const response = await fetch(new Request(url, { cache: 'reload' }))
    if (await matchesRecording(url, response)) await cache.put(url, response)
  }))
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
  activating = (async () => {
    const keys = await caches.keys()
    const previous = keys.filter(key => key.startsWith(SHELL_PREFIX) && key !== SHELL_CACHE)
    const current = await caches.open(SHELL_CACHE)
    for (const key of previous) {
      // Optional recordings must never block a working app update.
      try { await copyRecordings(key, current) } catch { /* Retry when the exercise opens. */ }
      try { await copyDeferredAssets(key, current) } catch { /* A full cache must not block activation. */ }
      await caches.delete(key)
    }
    await self.clients.claim()
  })()
  event.waitUntil(activating)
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
    try {
      if (!practiceFiles.has(url.href) || await matchesRecording(url.href, res)) {
        await cache.put(url.href, res.clone())
      }
    } catch { /* A full cache must not block playback. */ }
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

  if (req.mode !== 'navigate' && deferredAsset(url)) {
    event.respondWith(caches.open(SHELL_CACHE).then(async cache =>
      (await cache.match(url.href + '?previous', { ignoreVary: true })) || fetch(req)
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
