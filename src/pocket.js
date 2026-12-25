// "Just Moved Here" Pocket Survival Mode + Offline PWA Cache Controller
import { POCKET_CITIES, getPocketPack } from './pocket-packs.js'

const POCKET_CACHE = 'gullylingo-pocket-v1'
const SHELL_CACHE = 'gullylingo-shell-v1'
const tag = code => (code === 'od' ? 'or' : code)

let deferredInstallPrompt = null
let activeCityId = 'bengaluru'
let pocketAudio = new Audio()
let playingUrl = null

export function registerPwaLifecycle(onInstallReady) {
  if ('serviceWorker' in navigator) {
    const reg = () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
    if (document.readyState === 'complete') reg()
    else window.addEventListener('load', reg)
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    deferredInstallPrompt = event
    onInstallReady?.(true)
  })
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null
    onInstallReady?.(false)
  })
}

async function cacheActiveAppShell() {
  if (!('caches' in window)) return
  const cache = await caches.open(SHELL_CACHE)
  const urls = new Set(['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'])
  for (const el of document.querySelectorAll('script[src], link[rel="stylesheet"]')) {
    const u = el.src || el.href
    if (u && u.startsWith(location.origin)) urls.add(u)
  }
  for (const entry of performance.getEntriesByType('resource')) {
    if (entry.name.startsWith(location.origin) && /\.(?:js|css|woff2?|svg|png|webmanifest)(?:\?|$)/i.test(entry.name)) {
      urls.add(entry.name)
    }
  }
  await Promise.allSettled([...urls].map(async u => {
    const hit = await cache.match(u)
    if (!hit) {
      const res = await fetch(u)
      if (res.ok) await cache.put(u, res)
    }
  }))
}

async function countCachedUrls(urls) {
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

async function saveCityPackOffline(pack, onProgress) {
  if (!('caches' in window)) throw new Error('Offline storage unavailable in this browser.')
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

async function playOfflineCapableClip(url, statusEl) {
  if (playingUrl === url && !pocketAudio.paused) {
    pocketAudio.pause()
    playingUrl = null
    return
  }
  pocketAudio.pause()
  playingUrl = url
  try {
    let playSrc = url
    let objUrl = null
    if ('caches' in window) {
      const cache = await caches.open(POCKET_CACHE)
      const hit = await cache.match(url, { ignoreSearch: true })
      if (hit) {
        const blob = await hit.blob()
        objUrl = URL.createObjectURL(blob)
        playSrc = objUrl
      }
    }
    pocketAudio.src = playSrc
    pocketAudio.onended = () => {
      playingUrl = null
      if (objUrl) URL.revokeObjectURL(objUrl)
    }
    pocketAudio.onerror = () => {
      playingUrl = null
      if (objUrl) URL.revokeObjectURL(objUrl)
      if (statusEl) statusEl.textContent = 'Save this city pack while online first so audio works without signal.'
    }
    await pocketAudio.play()
  } catch {
    playingUrl = null
    if (statusEl) statusEl.textContent = 'Tap Save City Pack Offline while online to play audio with zero signal.'
  }
}

export function initPocketView(rootEl, { guided, onPracticeScene }) {
  if (!rootEl) return { refresh: () => {} }
  const cityGrid = rootEl.querySelector('#pocketCityGrid')
  const packHeader = rootEl.querySelector('#pocketPackHead')
  const saveBtn = rootEl.querySelector('#saveCityOfflineBtn')
  const installBtn = rootEl.querySelector('#installPwaBtn')
  const statusEl = rootEl.querySelector('#pocketStatus')
  const netBanner = rootEl.querySelector('#pocketNetBanner')
  const phraseGrid = rootEl.querySelector('#pocketPhraseGrid')
  const tipsBox = rootEl.querySelector('#pocketLocalTips')
  const bigDialog = document.getElementById('counterCardDialog')
  const bigNative = document.getElementById('counterCardNative')
  const bigPhonetic = document.getElementById('counterCardPhonetic')
  const bigEnglish = document.getElementById('counterCardEnglish')
  const bigPlay = document.getElementById('counterCardPlay')
  const bigClose = document.getElementById('counterCardClose')

  let activeBigClip = null

  function updateNetworkBanner() {
    const offline = !navigator.onLine
    netBanner.hidden = !offline
    if (offline) {
      netBanner.textContent = 'You are offline — saved Pocket Survival Packs play straight from device storage.'
    }
  }
  window.addEventListener('online', updateNetworkBanner)
  window.addEventListener('offline', updateNetworkBanner)
  updateNetworkBanner()

  if (bigClose && bigDialog) bigClose.onclick = () => bigDialog.close()
  if (bigPlay) bigPlay.onclick = () => { if (activeBigClip) playOfflineCapableClip(activeBigClip, statusEl) }

  installBtn.onclick = async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt()
      const choice = await deferredInstallPrompt.userChoice.catch(() => null)
      deferredInstallPrompt = null
      if (choice?.outcome === 'accepted') {
        statusEl.textContent = 'GullyLingo added to your home screen!'
      }
    } else {
      statusEl.textContent = 'On iPhone/Safari: tap Share -> “Add to Home Screen”. On Android/Chrome: tap browser menu -> “Install app”.'
    }
  }

  async function renderPack() {
    const pack = getPocketPack(activeCityId)
    const cachedCount = await countCachedUrls(pack.clipUrls)
    const fullySaved = cachedCount === pack.clipUrls.length

    // Render city selector pills
    cityGrid.replaceChildren(...POCKET_CITIES.map(c => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'city-pill'
      btn.setAttribute('aria-pressed', String(c.id === activeCityId))
      const name = document.createElement('strong'); name.textContent = c.city
      const sub = document.createElement('span'); sub.textContent = `${getPocketPack(c.id).langName}`
      btn.append(name, sub)
      btn.onclick = () => { activeCityId = c.id; renderPack() }
      return btn
    }))

    packHeader.replaceChildren()
    const title = document.createElement('h3')
    title.textContent = `${pack.city} Survival Pack · ${pack.langName} (${pack.langNative})`
    const area = document.createElement('p')
    area.className = 'section-sub'
    area.textContent = `${pack.area} · Polite greeting: ${pack.greeting}`
    packHeader.append(title, area)

    if (!guided) {
      saveBtn.textContent = 'Offline audio pack works on GitHub Pages build'
      saveBtn.disabled = false
    } else if (fullySaved) {
      saveBtn.textContent = `Saved offline ✓ (${cachedCount}/${pack.clipUrls.length} street clips)`
      saveBtn.classList.add('saved')
    } else {
      saveBtn.textContent = `Save ${pack.city} Pack Offline (${pack.clipUrls.length} clips · ~1.1 MB)`
      saveBtn.classList.remove('saved')
    }

    saveBtn.onclick = async () => {
      if (!guided) {
        statusEl.textContent = 'Run npm run site or open https://xibbax.github.io/GullyLingo/?scene=pocket to cache the 12 static WAV clips offline.'
        return
      }
      saveBtn.disabled = true
      statusEl.textContent = `Saving ${pack.city} voice clips for zero-signal use…`
      try {
        const n = await saveCityPackOffline(pack, (done, total) => {
          saveBtn.textContent = `Saving ${done}/${total} clips…`
        })
        statusEl.textContent = `${pack.city} pack saved offline (${n}/${pack.clipUrls.length} verified Sarvam clips). Works even in airplane mode!`
        await renderPack()
      } catch (err) {
        statusEl.textContent = err.message || 'Could not save offline pack right now.'
      } finally {
        saveBtn.disabled = false
      }
    }

    // Local survival tips + 112 emergency strip
    tipsBox.replaceChildren()
    const t1 = document.createElement('p'); const b1 = document.createElement('strong'); b1.textContent = 'Fare & counter tip: '; t1.append(b1, pack.fareTip)
    const t2 = document.createElement('p'); const b2 = document.createElement('strong'); b2.textContent = 'Payment & signal tip: '; t2.append(b2, pack.upiTip)
    const t3 = document.createElement('p'); const b3 = document.createElement('strong'); b3.textContent = 'India Emergency Helpline: '; t3.append(b3, 'Dial 112 (Police / Ambulance / Fire — works nationwide without SIM balance).')
    tipsBox.append(t1, t2, t3)

    // Render 6 survival phrase cards
    phraseGrid.replaceChildren(...pack.phrases.map(item => {
      const card = document.createElement('article')
      card.className = 'pocket-card'
      const top = document.createElement('div'); top.className = 'pocket-card-top'
      const tagPill = document.createElement('span'); tagPill.className = 'tag-pill'; tagPill.textContent = item.tag
      const goal = document.createElement('span'); goal.className = 'pocket-goal'; goal.textContent = item.english
      top.append(tagPill, goal)

      const nativeEl = document.createElement('p')
      nativeEl.className = 'pocket-native'
      nativeEl.lang = tag(pack.lang)
      nativeEl.textContent = item.sayNative

      const romEl = document.createElement('p')
      romEl.className = 'pocket-phonetic'
      romEl.textContent = item.sayPhonetic

      const hear = document.createElement('p')
      hear.className = 'pocket-vendor'
      hear.textContent = `Vendor may ask: “${item.vendorLatin}” (${item.vendorMeaning})`

      const actions = document.createElement('div'); actions.className = 'pocket-actions'
      const playSay = document.createElement('button')
      playSay.type = 'button'
      playSay.className = 'play-mini'
      playSay.textContent = 'Play phrase'
      playSay.onclick = () => playOfflineCapableClip(item.modelClip, statusEl)

      const playVendor = document.createElement('button')
      playVendor.type = 'button'
      playVendor.className = 'secondary-btn'
      playVendor.textContent = 'Hear vendor'
      playVendor.onclick = () => playOfflineCapableClip(item.vendorClip, statusEl)

      const showBig = document.createElement('button')
      showBig.type = 'button'
      showBig.className = 'secondary-btn'
      showBig.textContent = 'Show big'
      showBig.onclick = () => {
        if (!bigDialog) return
        activeBigClip = item.modelClip
        bigNative.lang = tag(pack.lang)
        bigNative.textContent = item.sayNative
        bigPhonetic.textContent = item.sayPhonetic
        bigEnglish.textContent = `${pack.city} (${pack.langName}) · ${item.english}`
        bigDialog.showModal()
      }

      actions.append(playSay, playVendor, showBig)
      card.append(top, nativeEl, romEl, hear, actions)
      return card
    }))

    // Quick link to practice full interactive scene in this city's language
    const jump = rootEl.querySelector('#pocketPracticeBtn')
    if (jump) {
      jump.textContent = `Practice full ${pack.langName} auto fare scene →`
      jump.onclick = () => onPracticeScene?.('auto', pack.lang)
    }
  }

  return { refresh: renderPack }
}
