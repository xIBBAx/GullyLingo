// Each release installs as a unit. An interrupted update leaves the previous
// HTML and its matching bundles intact. City recordings survive all upgrades.
const SHELL_PREFIX = 'gullylingo-shell-'
const SHELL_CACHE = SHELL_PREFIX + '__SHELL_VERSION__'
const POCKET_CACHE = 'gullylingo-pocket-v1'
const SHELL_FILES = [
  './index.html',
  './mohan/index.html',
  './manifest.webmanifest',
  './kettle.svg',
  './icon-192.png',
  './icon-512.png',
  /*__PRECACHE_ASSETS__*/
]
const root = new URL('./', self.location.href)
const appShell = new Set(SHELL_FILES.map(file => new URL(file, root).href))

// The recorded orders and the dub are only wanted in Street practice and Dubbing.
// Stable URLs can outlive the recording. Migrate only exact matches and never
// let an unavailable dub prevent the Hindi conversation from working offline.
const practiceHashes = { /*__PRACTICE_HASHES__*/ }
const recordings = new Set(Object.keys(practiceHashes)
  .map(name => new URL('./practice/' + name, root).href))
// Mohan's bills in the other nine languages are saved one language at a time.
const billFile = /\/bill-([a-z]{2})-[a-z-]+\.wav$/
const practiceFiles = new Set([...recordings].filter(url => !billFile.test(url)))

async function matchesRecording(url, response) {
  const expected = practiceHashes[url.split('/').pop()]
  if (!expected || !response || response.status !== 200) return false
  const bytes = await response.clone().arrayBuffer()
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') === expected
}

async function copyRecordings(previous, current) {
  const old = await caches.open(previous)
  for (const url of recordings) {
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
const worksheetFiles = ['change', 'total', 'split-change', 'split-confirm', 'both-change', 'both-confirm', 'check-bill']
  .map(key => new URL('./practice/chai-' + key + '.wav', root).href)
const orderFiles = [...practiceFiles].filter(url => !/chai-(?:source-hi|dub-ta)\.wav$/.test(url))
const pending = new Map()

function cacheVoice(cache, url) {
  // A learner can open the worksheet while the exercise is still saving.
  // Share the overlapping requests while letting either page add missing files.
  if (!pending.has(url)) {
    const promise = (async () => {
      if (await matchesRecording(url, await cache.match(url, { ignoreVary: true }))) return
      const response = await fetch(new Request(url, { cache: 'reload' }))
      if (await matchesRecording(url, response)) await cache.put(url, response)
    })().finally(() => pending.delete(url))
    pending.set(url, promise)
  }
  return pending.get(url)
}

async function savePractice(paths, requested = false) {
  // Chromium may send a message before the activate event even starts.
  // Wait for the new controller to finish copying the saved recordings.
  const controller = self.registration?.active
  if (controller?.state === 'activating') {
    await new Promise(resolve => controller.addEventListener('statechange', resolve, { once: true }))
    if (controller.state !== 'activated') return
  }
  await activating
  const cache = await caches.open(SHELL_CACHE)
  if (requested || !self.navigator?.connection?.saveData) {
    await Promise.allSettled(Array.from(paths, url => cacheVoice(cache, url)))
  }
  return cache
}

self.addEventListener('message', event => {
  const requested = event.data === 'save-orders'
  const bill = /^save-bill-([a-z]{2})$/.exec(event.data)?.[1]
  if (!requested && !bill && event.data !== 'save-practice' && event.data !== 'save-worksheet') return
  // The worksheet normally needs seven clips. Its explicit download adds
  // the four missing turns from the linked exercises and leaves out dubbing.
  const files = bill ? [...recordings].filter(url => billFile.exec(url)?.[1] === bill) : requested ? orderFiles : event.data === 'save-worksheet' ? worksheetFiles : practiceFiles
  const reply = event.ports?.[0]
  event.waitUntil(savePractice(files, requested).then(async cache => {
    if (!reply) return
    const present = await Promise.all(orderFiles.map(async url =>
      matchesRecording(url, await cache.match(url, { ignoreVary: true }))))
    reply.postMessage({ saved: present.filter(Boolean).length, total: orderFiles.length })
  }).catch(() => reply?.postMessage(null)))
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
    const worksheet = url.pathname === root.pathname + 'mohan/' || url.pathname === root.pathname + 'mohan/index.html'
    return (await cache.match(worksheet ? './mohan/index.html' : './index.html', { ignoreVary: true })) || Response.error()
  }
  // A tap can arrive while this same recording is still downloading.
  // If saving fails, the normal playback request gets another chance.
  const saving = pending.get(url.href)
  if (saving) await saving.catch(() => {})
  const cached = await cache.match(url.href, { ignoreVary: true })
  if (cached) return cached
  const res = await fetch(req)
  if (res.ok && res.type === 'basic') {
    try {
      if (!recordings.has(url.href) || await matchesRecording(url.href, res)) {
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

  // The sharper picture is never stored. Use the saved one offline.
  if (/^scenes\/[a-z]+\/poster-(?:mobile|desktop)-2x\.avif$/.test(path)) {
    event.respondWith(fetch(req).catch(async () =>
      (await caches.match(url.href.replace('-2x.', '.'), { ignoreVary: true })) || Response.error()))
    return
  }

  if (req.mode === 'navigate') {
    if (path === 'mohan') {
      const target = new URL('./mohan/', root)
      target.search = url.search
      event.respondWith(Response.redirect(target.href, 308))
      return
    }
    if (path && !['index.html', 'mohan/', 'mohan/index.html'].includes(path)) return
  } else if (!appShell.has(url.href) && !recordings.has(url.href) && !/^scenes\/[a-z]+\/(?:poster-(?:mobile|desktop)\.(?:avif|webp|jpg)|plate-(?:mobile|desktop)\.avif)$/.test(path)) {
    return
  }
  event.respondWith(serveShell(req, url))
})
