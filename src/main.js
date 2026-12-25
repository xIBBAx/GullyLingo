import './style.css'
import { makeCard } from './card.js'
import { getLesson, sampleAnswer } from './lesson.js'
import { languages } from './languages.js'
import { SCENES, SCENE_IDS, getScene } from './scenes.js'
import { createEditorialScene } from './scenes-art.js'
import { analyzeWavBuffer, drawWaveform } from './waveform.js'
import { createApiClient, base64WavToBlob } from './api.js'
import { renderFieldReport } from './field-report.js'
import { initPocketView, registerPwaLifecycle } from './pocket.js'
import guides from './guides.json'
import checks from './examples.json'
import diagnostics from './diagnostics.json'
import scannedCards from './scanned-cards.json'

const $ = id => document.getElementById(id)
const set = (id, value) => { $(id).textContent = value }
const tag = code => (code === 'od' ? 'or' : code)
const guided = import.meta.env.MODE === 'pages'
const api = createApiClient()
const url = new URL(location.href)
const knownLang = key => (Object.hasOwn(languages, url.searchParams.get(key)) ? url.searchParams.get(key) : null)
const knownView = v => (['chai', 'auto', 'pharmacy', 'pocket', 'scanner', 'agent', 'lab', 'report'].includes(v) ? v : null)

let activeView = knownView(url.searchParams.get('scene')) || 'chai'
let sceneId = SCENE_IDS.includes(activeView) ? activeView : 'chai'
let lang = knownLang('speak') || SCENES[sceneId].defaultLang
let hints = knownLang('hints') || 'en'
let lesson = getLesson(lang, sceneId)
let step = 0, mode = 'street', speed = 1, muted = false, busy = false, useDictate = false
let recording, localReply, sceneCtrl, street3dMod, ready = guided

const clips = new Map()
const rawBuffers = new Map()
const durations = new Map()
const votes = new Map()
const labAnalyses = new Map()
const labVotes = new Map()
const customClips = { clear: null, street: null }
const player = new Audio()
let sequence = 0, active = null, comparison = 0, chaiToastTimer = null
let reportRendered = false

const PRODUCTS = [
  { name: 'Bulbul (Sarvam TTS)', ep: '/text-to-speech', desc: 'Textbook vs. Street prosody synthesis across 10 languages & 3 scenes.' },
  { name: 'Saaras', ep: '/speech-to-text', desc: 'Raw multilingual ASR & transcript-vs-intent diagnostic bench.' },
  { name: 'Sarvam 105B', ep: '/v2/chat/completions', desc: 'Pragmatic street coach that scores meaning without accent penalties.' },
  { name: 'Mayura / Sarvam Translate', ep: '/translate · /transliterate · /text-lid', desc: 'Cross-language hints, spoken Romanization, and script-mismatch LID.' },
  { name: 'Sarvam Prism', ep: '/v2/systemone', desc: 'Calibrated intent probabilities, 5-level politeness score & repair trigger.' },
  { name: 'Dictate', ep: '/v2/dictate', desc: 'Vocabulary-assisted street dictation rescuing script & code-mix drift.' },
  { name: 'Token Factory', ep: 'gemma4 · embeddinggemma-2', desc: 'Regional street etiquette tips & 768-dim semantic phrase similarity.' },
  { name: 'Document AI', ep: '/doc-ai/v1/job/parse', desc: 'Street menu & auto fare-card scanner turning boards into playable orders.' },
  { name: 'Voice Agents', ep: 'sarvam-105b-conversations', desc: 'Multi-turn colloquial street vendor dialogue loop.' },
  { name: 'Content Studio', ep: '/dubbing/jobs', desc: 'Voice-preserved cross-language dubbing for street dialogue clips.' }
]

// Safari fallback for <dialog closedby="any"> (Modern Web Guidance)
function enableLightDismiss(dialog) {
  if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    const inside = r.top <= event.clientY && event.clientY <= r.top + r.height && r.left <= event.clientX && event.clientX <= r.left + r.width
    if (!inside) dialog.close()
  })
}
enableLightDismiss($('langDialog'))
enableLightDismiss($('dialog'))
enableLightDismiss($('counterCardDialog'))

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const paths = {
    sound: 'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
    mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
    pin: 'M12 22S4 15 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
    mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M9 22h6',
    play: 'M7 4l12 8-12 8z',
    stop: 'M6 6h12v12H6z'
  }
  const p = document.createElementNS(svg.namespaceURI, 'path')
  for (const [k, v] of Object.entries({
    d: paths[name],
    fill: ['play', 'stop'].includes(name) ? 'currentColor' : 'none',
    stroke: 'currentColor',
    'stroke-width': '1.9',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round'
  })) p.setAttribute(k, v)
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.append(p)
  return svg
}

const status = message => set($('finish').hidden ? 'notice' : 'copyStatus', message)

function updateLiveBadge() {
  const live = api.isLive()
  const pill = $('livePill')
  pill.classList.toggle('online', live)
  pill.classList.toggle('offline', !live)
  set('livePillText', live ? 'Live Sarvam API' : 'Offline Pack · 360 clips')
  pill.title = live
    ? `Connected to real-time Sarvam AI inference (${api.mode()}).`
    : 'Running on 360 verified offline Sarvam clips & pre-scanned boards.'
  $('dictateToggle').hidden = !live
  set('uploadBtnText', live ? 'Upload / snap street photo (Live)' : 'Upload / snap street photo')
  set('customBenchMode', live ? 'Live Sarvam TTS' : 'Offline fallback')
  micLabel(Boolean(recording))
}

function voiceFilename(sId, lCode, idx, part, style) {
  return sId === 'chai'
    ? [lCode, idx, part, style].join('-') + '.wav'
    : [sId, lCode, idx, part, style].join('-') + '.wav'
}

function paintLanguages() {
  const meta = getScene(sceneId)
  set('languageName', languages[lang][0])
  set('placeCity', meta.city)
  set('placeLanguage', languages[lang][0])
  $('language').setAttribute('aria-label', 'Change language, practising ' + languages[lang][0])
  $('line').lang = tag(lang)
  $('goal').lang = $('meaning').lang = tag(sceneId === 'chai' ? hints : 'en')
  if (sceneId === 'chai') {
    set('goal', guides[hints][step * 2])
    set('meaning', guides[hints][step * 2 + 1])
  } else {
    const row = lesson[step]
    set('goal', row.goal)
    set('meaning', row.meaning)
  }
}

for (const [key, [name, native]] of Object.entries(languages)) {
  for (const sel of ['practiceLang', 'hintLang', 'labLang', 'customPhraseLang']) {
    $(sel).add(new Option(name + ' · ' + native, key))
  }
}
$('hintLang').add(new Option('English', 'en'), 0)

$('language').onclick = () => {
  if (busy) return
  stop()
  $('practiceLang').value = lang
  $('hintLang').value = hints
  $('langDialog').showModal()
}
$('langClose').onclick = () => $('langDialog').close()
$('applyLang').onclick = () => {
  const reset = lang !== $('practiceLang').value
  lang = $('practiceLang').value
  hints = $('hintLang').value
  url.searchParams.set('speak', lang)
  url.searchParams.set('hints', hints)
  history.replaceState(null, '', url)
  $('langDialog').close()
  if (reset) {
    votes.clear()
    durations.clear()
    comparison = 0
    $('comparePhrase').value = '0'
    lesson = getLesson(lang, sceneId)
    step = 0
    paint()
  }
  paintLanguages()
  $('labLang').value = lang
  $('customPhraseLang').value = lang
  if (activeView === 'lab') updateLabHeader()
}

if (guided) {
  document.body.classList.add('guided')
  $('action').prepend($('mirror'), $('options'))
  set('howTo', 'Pick any of three Indian street scenes—Mumbai Chai Stall, Bengaluru Auto Stand, or Neighborhood Medicals—and reply live by voice, tapping, or typing across 10 Indian languages.')
  set('privacy', 'When the Live Sarvam API indicator is green, speaking sends up to 10 seconds of audio through our rate-limited proxy for live Saaras + Dictate + Prism + Voice Agent replies. If offline or capped, GullyLingo falls back seamlessly to 360 verified recorded Sarvam voices.')
}

function sound() {
  $('sound').setAttribute('aria-pressed', String(!muted))
  $('sound').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off')
  $('sound').replaceChildren(icon(muted ? 'mute' : 'sound'))
}

function stop() {
  ++sequence
  player.onended = player.onerror = null
  player.pause()
  sceneCtrl?.speak?.(false)
  active = null
  $('play').replaceChildren(icon('play'))
  $('play').setAttribute('aria-label', 'Listen to vendor')
}

function lock(value) {
  busy = value
  $('language').disabled = value
  for (const el of document.querySelectorAll('#action button,#action input')) el.disabled = value
}

async function fetchAudioBlob(sId, lCode, idx, part, style) {
  // On GitHub Pages, serve the 360 verified static clips locally (0 credits, instant load!)
  if (guided) {
    const file = voiceFilename(sId, lCode, idx, part, style)
    const response = await fetch('./voices/' + file)
    if (!response.ok) throw new Error('Clip missing')
    return response.blob()
  }
  const { blob } = await api.fetchWav('say', { step: idx, part, mode: style, speed: 1, lang: lCode, scene: sId }, 90000)
  return blob
}

async function playRawBlobUrl(blobUrl) {
  stop()
  if (muted) { muted = false; sound() }
  const ticket = sequence
  active = blobUrl
  player.src = blobUrl
  player.playbackRate = 1
  player.onended = () => { if (ticket === sequence) stop() }
  player.onerror = () => { if (ticket === sequence) stop() }
  try {
    await player.play()
    if (ticket === sequence) sceneCtrl?.speak?.(true)
  } catch {}
}

function forgetRecording() {
  if (localReply) URL.revokeObjectURL(localReply)
  localReply = null
  $('replayMe').hidden = true
}

async function play(part, index = step, style = mode, rate = speed, auto = false, after, overrideScene = sceneId, overrideLang = lang) {
  if (recording || busy || (auto && muted)) return
  const id = [overrideScene, overrideLang, index, part, style].join('/')
  if (active === id && player.playbackRate === rate) { stop(); status(''); return }
  stop()
  if (muted) { muted = false; sound() }
  const ticket = sequence
  active = id
  status('')
  if (part === 'line' && activeView === overrideScene) {
    $('play').replaceChildren(icon('stop'))
    $('play').setAttribute('aria-label', 'Stop listening')
  }
  try {
    let blobUrl = part === 'mine' ? localReply : clips.get(id)
    if (!blobUrl) {
      status('Getting the voice ready…')
      const blob = await fetchAudioBlob(overrideScene, overrideLang, index, part, style)
      if (ticket !== sequence) return
      rawBuffers.set(id, await blob.arrayBuffer())
      blobUrl = URL.createObjectURL(blob)
      clips.set(id, blobUrl)
    }
    if (ticket !== sequence || !blobUrl) return
    player.src = blobUrl
    player.playbackRate = part === 'mine' ? 1 : rate
    player.onended = () => {
      if (ticket !== sequence) return
      if (part === 'line' && Number.isFinite(player.duration)) {
        durations.set(overrideScene + '/' + overrideLang + '/' + index + '/' + style, Math.round(player.duration * 1000))
        if (!$('reviewLab').hidden) updateReview()
      }
      stop()
      after?.()
    }
    player.onerror = () => { if (ticket === sequence) { stop(); status('Couldn’t play that clip. You can still read the words.') } }
    await player.play()
    if (ticket !== sequence) return
    sceneCtrl?.speak?.(part !== 'mine')
    status('')
    return rawBuffers.get(id)
  } catch (e) {
    if (ticket !== sequence) return
    stop()
    status(e.name === 'NotAllowedError' ? 'Tap play to hear it.' : e.message === '429' ? 'Voice limit reached. Keep playing with text.' : 'Voice unavailable. Keep playing with text.')
  }
}

function mountStage() {
  sceneCtrl?.destroy?.()
  sceneCtrl = null
  const world = $('world')
  const meta = getScene(sceneId)
  world.setAttribute('aria-label', `${meta.vendor} at ${meta.venue} in ${meta.city}.`)
  $('chaiToast').hidden = true
  if (sceneId === 'chai') {
    world.classList.remove('still')
    if (street3dMod) {
      sceneCtrl = street3dMod.street(world)
      sceneCtrl.setStep(step)
    } else {
      world.classList.add('still')
      Promise.all([import('./street.js'), document.fonts.ready]).then(([mod]) => {
        street3dMod = mod
        if (sceneId === 'chai') {
          world.classList.remove('still')
          sceneCtrl = mod.street(world)
          sceneCtrl.setStep(step)
        }
      }).catch(() => { world.classList.add('still') })
    }
  } else {
    world.classList.remove('still')
    sceneCtrl = createEditorialScene(world, sceneId)
    sceneCtrl.setStep(step)
  }
}

function turnStampLabel(sId, idx, pass) {
  const passMap = {
    chai: ['CUTTING ORDERED', 'LESS SUGAR · ✓', 'SERVED · ₹10'],
    auto: ['METER ASKED', 'METER ON · ₹30', 'METRO DROP · ✓'],
    pharmacy: ['PARACETAMOL · ✓', 'DOSAGE CHECKED', 'GST BILL · ₹32']
  }
  const wrongMap = {
    chai: ['2 COFFEES? TRY AGAIN', 'TOO SWEET? TRY AGAIN', 'ASK THE PRICE'],
    auto: ['₹150 FLAT? HOLD FIRM', 'METER ONLY · NO EXTRA', 'CHECK LANDMARK'],
    pharmacy: ['CHECK MEDICINE', 'AFTER FOOD ONLY!', 'ASK FOR BILL']
  }
  return (pass ? passMap : wrongMap)[sId]?.[idx] || (pass ? 'VERIFIED · ✓' : 'TRY AGAIN')
}

function showStageWrong(msg) {
  sceneCtrl?.reactWrong?.()
  if (sceneCtrl?.flashWrong) {
    sceneCtrl.flashWrong(msg)
  } else {
    clearTimeout(chaiToastTimer)
    set('chaiToast', msg)
    $('chaiToast').hidden = false
    chaiToastTimer = setTimeout(() => { $('chaiToast').hidden = true }, 2800)
  }
}

function showInput(text) {
  $('options').hidden = true
  $('answer').hidden = false
  if (text !== undefined) $('input').value = text
  $('input').focus()
}

function micLabel(liveRec) {
  $('mic').dataset.live = String(liveRec)
  const label = liveRec
    ? 'Stop recording'
    : api.isLive()
      ? (useDictate ? 'Speak live (Dictate + Prism)' : 'Speak live (Saaras + Dictate)')
      : 'Practise out loud'
  $('mic').replaceChildren(icon(liveRec ? 'stop' : 'mic'), label)
}

function stopMic(cancel = false) {
  if (recording && cancel) recording.cancelled = true
  if (recording?.state === 'recording') recording.stop()
}

function renderLiveTelemetry(liveData, simpleLatencyMs = null) {
  const box = $('liveTelemetry')
  box.replaceChildren()
  if (liveData) {
    const top = document.createElement('div')
    const badge = document.createElement('strong')
    badge.textContent = liveData.vendorReply
      ? `Live ${liveData.vendorReply.vendor} replied: “${liveData.vendorReply.reply}”`
      : 'Live Sarvam multi-product voice pipeline'
    top.append(badge)
    if (liveData.vendorReply?.gloss) {
      const gloss = document.createElement('span')
      gloss.textContent = ` — ${liveData.vendorReply.gloss}`
      top.append(gloss)
    }
    box.append(top)

    if (liveData.saaras || liveData.dictate) {
      const diff = document.createElement('div')
      diff.className = 'diff-pair'
      if (liveData.saaras) {
        const p1 = document.createElement('div')
        const b1 = document.createElement('strong'); b1.textContent = 'Saaras raw: '
        const tag1 = document.createElement('span'); tag1.className = 'script-badge ' + (liveData.transcriptsDiffer ? 'warn' : 'ok')
        tag1.textContent = `${liveData.saaras.scriptCode || liveData.saaras.languageCode || 'auto'} · ${liveData.saaras.latencyMs} ms`
        p1.append(b1, liveData.saaras.text + ' ', tag1)
        diff.append(p1)
      }
      if (liveData.dictate) {
        const p2 = document.createElement('div')
        const b2 = document.createElement('strong'); b2.textContent = 'Dictate (street vocab): '
        const tag2 = document.createElement('span'); tag2.className = 'script-badge ok'
        tag2.textContent = `${liveData.dictate.scriptCode || liveData.dictate.languageCode || 'ok'} · ${liveData.dictate.latencyMs} ms`
        p2.append(b2, liveData.dictate.text + ' ', tag2)
        diff.append(p2)
      }
      box.append(diff)
    }

    const t = liveData.timingsMs || {}
    const lat = document.createElement('div')
    lat.className = 'telemetry-latencies'
    lat.textContent = `Measured latency · Saaras ${t.saaras || 0} ms · Dictate ${t.dictate || 0} ms · 105B ${t.coach || 0} ms · Prism ${t.prism || 0} ms${t.tts ? ` · Live TTS ${t.tts} ms` : ''} · Total ${t.total || 0} ms`
    box.append(lat)
    box.hidden = false
  } else if (simpleLatencyMs) {
    const lat = document.createElement('div')
    lat.className = 'telemetry-latencies'
    lat.textContent = `Live Sarvam API · 105B + Prism graded in ${simpleLatencyMs} ms`
    box.append(lat)
    box.hidden = false
  } else {
    box.hidden = true
  }
}

async function speak() {
  if (recording) { stopMic(); return }
  if (busy) return
  stop()
  if ((ready === false && !api.isLive()) || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    status('Microphone unavailable. Try a phrase or type instead.')
    return
  }
  let stream, timeout
  try {
    lock(true)
    status(api.isLive()
      ? 'Listening… Sarvam Saaras + Dictate + Prism + Voice Agent will process your turn live.'
      : 'Allow your microphone for local replay.')
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t))
    if (!mimeType) throw new Error()
    const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48000 })
    recording = rec
    const parts = []
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    rec.onstop = async () => {
      clearTimeout(timeout)
      stream.getTracks().forEach(t => t.stop())
      recording = null
      micLabel(false)
      sceneCtrl?.setListening?.(false)
      if (rec.cancelled) { lock(false); status('Recording cancelled.'); return }
      lock(true)
      try {
        const audio = new Blob(parts, { type: mimeType.split(';')[0] })
        if (!audio.size) throw new Error()
        forgetRecording()
        localReply = URL.createObjectURL(audio)
        $('replayMe').hidden = false

        if (api.isLive()) {
          status('Running live Saaras + Dictate + Prism + Sarvam 105B…')
          try {
            const { data } = await api.postBlob(
              'live-turn',
              audio,
              `?scene=${encodeURIComponent(sceneId)}&lang=${encodeURIComponent(lang)}&step=${step}&replyAudio=1`,
              45000
            )
            lock(false)
            presentOutcome(data.verdict, data.transcript, data.prism, data)
            if (data.replyAudioBase64) {
              const wavBlob = base64WavToBlob(data.replyAudioBase64)
              const liveUrl = URL.createObjectURL(wavBlob)
              playRawBlobUrl(liveUrl)
              setTimeout(() => URL.revokeObjectURL(liveUrl), 30000)
            }
            return
          } catch (err) {
            // Automatic, seamless fallback if rate-limited or unreachable
            status(err.status === 429
              ? 'Live demo quota reached—continuing seamlessly in local voice practice!'
              : 'Live ASR unreachable—continuing with local voice replay & verified phrases.')
          }
        }

        // Offline / fallback mirror mode
        lock(false)
        $('answer').hidden = true
        $('mirror').hidden = false
        $('options').hidden = false
        set('mirrorLine', lesson[step].model + '  ' + lesson[step].phonetic)
        $('mirror').scrollIntoView({ block: 'nearest' })
        play('mine', step, mode, speed, false, () => play('model', step, 'clear', 1))
      } catch {
        status('Couldn’t hear that clearly. Try again or type your reply.')
      } finally { lock(false) }
    }
    if (document.hidden || $('dialog').open) throw new Error()
    rec.start()
    micLabel(true)
    sceneCtrl?.setListening?.(true)
    status('Listening for up to 10 seconds. Tap stop when you’re done.')
    $('mic').disabled = false
    timeout = setTimeout(stopMic, 10000)
  } catch {
    stream?.getTracks().forEach(t => t.stop())
    lock(false)
    micLabel(false)
    recording = null
    status('Can’t access your microphone. Type or pick a phrase instead.')
  }
}

function paint() {
  stop()
  forgetRecording()
  const meta = getScene(sceneId)
  const row = lesson[step]
  set('title', row.title)
  set('line', row.line)
  set('latin', row.latin)
  $('round').hidden = false
  $('action').hidden = false
  $('liveTelemetry').hidden = true
  $('turnStamp').hidden = true
  set('type', 'Type a reply')
  for (const k of ['options', 'answer', 'result', 'finish']) $(k).hidden = true
  $('options').hidden = !guided
  $('mirror').hidden = true
  paintLanguages()
  set('count', 'Step ' + (step + 1) + ' of 3')
  document.querySelectorAll('.track i').forEach((el, i) => el.classList.toggle('lit', i <= step))
  $('input').placeholder = row.phonetic
  $('input').value = ''
  $('options').replaceChildren(...row.helps.map(text => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = text
    btn.onclick = () => submit(text)
    return btn
  }))
  const cp = $('comparePhrase')
  for (let i = 0; i < 3; i++) cp.options[i].textContent = `${i + 1}. ${lesson[i].title}`
  set('won', meta.finishTitle)
  set('finishSummary', meta.finishSummary)
  status(ready === false && !api.isLive() ? 'Practice mode. Pick a phrase to play without audio.' : '')
  sceneCtrl?.setStep?.(step)
}

function renderPrismAndDiagnostics(pass, text, livePrism, liveData = null) {
  const diagRow = diagnostics.languages?.[lang]
  const prismData = livePrism || (
    pass
      ? (sceneId === 'chai' ? diagRow?.prism : sceneId === 'auto' ? diagnostics.edgeCases?.autoMeterKn : diagnostics.edgeCases?.pharmacyFeverHi)
      : (sceneId === 'chai' ? diagnostics.edgeCases?.coffeeMistake : diagnostics.edgeCases?.autoOverpayTrap)
  )

  if (prismData) {
    const confPct = Math.round((prismData.confidence ?? 0.9) * 100)
    const polite = prismData.politenessScore ? `${prismData.politenessScore}/5 (${prismData.politenessLabel})` : 'polite'
    const intentCode = String(prismData.topIntent || prismData.intent || '')
    const bar = $('prismBar')
    bar.replaceChildren()
    const strong1 = document.createElement('strong'); strong1.textContent = livePrism ? 'Live Sarvam Prism check: ' : 'Sarvam Prism calibrated check: '
    const codeEl = document.createElement('code'); codeEl.textContent = intentCode
    const strong2 = document.createElement('strong'); strong2.textContent = polite
    const meter = document.createElement('div'); meter.className = 'prism-meter'
    const fill = document.createElement('i'); fill.style.width = `${Math.max(0, Math.min(100, confPct))}%`
    meter.append(fill)
    bar.append(strong1, `${confPct}% `, codeEl, ' · Politeness ', strong2, meter)
    bar.hidden = false

    const disagreement = livePrism && (livePrism.matched !== pass || livePrism.needsRepair)
    if (disagreement || (!pass && prismData.needsRepair)) {
      $('repairBox').textContent = `Repair cue (Prism × 105B): ${!pass ? `That sounds like "${prismData.topIntent || prismData.intent}" instead of the turn goal.` : 'Low confidence—confirm your intended phrase below.'} Try “${lesson[step].phonetic}”.`
      $('repairBox').hidden = false
    } else {
      $('repairBox').hidden = true
    }
  } else {
    $('prismBar').hidden = true
    $('repairBox').hidden = true
  }

  const tipText = sceneId === 'chai' ? diagRow?.culturalNote : diagnostics.sceneNotes?.[sceneId]?.[step]
  if (tipText) {
    $('cultureNote').textContent = 'Street etiquette (Token Factory · gemma4): ' + tipText
    $('cultureNote').hidden = false
  } else {
    $('cultureNote').hidden = true
  }

  // If this came from a live mic turn, show the live transcripts directly in the diagnostic drawer too
  if (liveData && (liveData.saaras || liveData.dictate)) {
    $('check').hidden = false
    $('check').open = Boolean(liveData.transcriptsDiffer)
    set('exampleTranscript', liveData.saaras?.text || liveData.transcript)
    set('saarasScriptTag', `Text-LID: ${liveData.saaras?.scriptCode || 'auto'}`)
    $('saarasScriptTag').className = 'script-badge ' + (liveData.transcriptsDiffer ? 'warn' : 'ok')
    if (liveData.dictate) {
      set('dictateTranscript', liveData.dictate.text)
      set('dictateScriptTag', `Text-LID: ${liveData.dictate.scriptCode || 'ok'} ✓`)
      $('dictateLine').hidden = false
    } else {
      $('dictateLine').hidden = true
    }
    set('romanGuide', lesson[step].phonetic)
    $('romanLine').hidden = false
    set('exampleNote', liveData.transcriptsDiffer
      ? 'Live comparison: Saaras raw ASR and vocabulary-assisted Sarvam Dictate produced different transcripts on your voice turn!'
      : 'Live voice turn verified across Saaras, Dictate, Text-LID, Sarvam Prism, and Sarvam 105B.')
    return
  }

  if (sceneId === 'chai') {
    const example = checks[lang][step]
    $('check').hidden = false
    $('check').open = false
    $('exampleTranscript').lang = lang === 'gu' && step === 0 ? 'hi' : tag(lang)
    set('exampleTranscript', example.heard)
    if (step === 0 && diagRow) {
      const warn = diagRow.saarasScriptMismatch
      set('saarasScriptTag', warn ? `Text-LID: ${diagRow.saarasScript || 'null'} (mismatch!)` : `Text-LID: ${diagRow.saarasScript}`)
      $('saarasScriptTag').className = 'script-badge ' + (warn ? 'warn' : 'ok')
      set('dictateTranscript', diagRow.dictateHeard)
      set('dictateScriptTag', `Text-LID: ${diagRow.dictateScript} ✓`)
      $('dictateLine').hidden = false
      set('romanGuide', `${diagRow.mayuraSpokenRoman} · EmbeddingGemma-2 similarity ${diagRow.embeddingSimilarity}`)
      $('romanLine').hidden = false
      set('exampleNote', warn
        ? 'Saaras transcribed this Gujarati clip in Devanagari with merged words (Text-LID returned null), yet Sarvam 105B still understood it. Sarvam Dictate with street vocabulary restored exact Gujarati script.'
        : 'Verified example recording tested across Saaras, Dictate, Text-LID, Mayura Transliterate, Sarvam Prism, and Sarvam 105B.')
    } else {
      set('saarasScriptTag', `lang: ${lang}-IN`)
      $('saarasScriptTag').className = 'script-badge ok'
      $('dictateLine').hidden = true
      $('romanLine').hidden = true
      set('exampleNote', 'Recorded example tested through Saaras and Sarvam 105B intent coaching.')
    }
  } else {
    $('check').hidden = false
    $('check').open = false
    set('exampleTranscript', lesson[step].model)
    set('saarasScriptTag', `${lang}-IN`)
    $('saarasScriptTag').className = 'script-badge ok'
    $('dictateLine').hidden = true
    set('romanGuide', lesson[step].phonetic)
    $('romanLine').hidden = false
    set('exampleNote', `Scene vocabulary (${getScene(sceneId).vocabulary.map(v => v.word).join(', ')}) is active for live Sarvam Dictate and Prism calibration.`)
  }
}

function presentOutcome(verdict, text, livePrism = null, liveData = null, simpleLatencyMs = null) {
  status('')
  const row = lesson[step]
  const meta = getScene(sceneId)
  const { pass, feedback } = verdict
  $('action').hidden = true
  $('result').hidden = false
  const stamp = $('turnStamp')
  stamp.textContent = turnStampLabel(sceneId, step, pass)
  stamp.className = 'ink-stamp ' + (pass ? 'pass' : 'wrong')
  stamp.hidden = false
  void stamp.offsetWidth
  stamp.classList.add('stamp-in')
  set('outcome', pass ? row.english : 'Try it another way')
  const cue = sceneId === 'chai' && verdict.style === 'example' && pass ? checks[lang][step].cue : feedback
  set('feedback', cue)
  renderLiveTelemetry(liveData, simpleLatencyMs)
  set('coach', row.model + '  ·  ' + row.phonetic)
  renderPrismAndDiagnostics(pass, text, livePrism, liveData)
  $('shadow').hidden = !localReply
  $('next').hidden = !pass
  set('next', step === 2 ? meta.finishAction : 'Next step')
  $('outcome').focus({ preventScroll: true })
  $('result').scrollIntoView({ block: 'nearest' })

  if (pass) {
    sceneCtrl?.setStep?.(step + 1)
    if (!liveData?.replyAudioBase64 && (ready !== false || api.isLive())) play('response', step, 'street', 1, true)
  } else {
    showStageWrong(sceneId === 'chai' ? 'Not quite—Mohan paused the kettle! Try the local chai phrase.' : sceneId === 'auto' ? 'Hold on—Ravi raised the quote! Stay firm on the meter.' : 'Wait—double-check the medicine and dosage first!')
  }
}

async function submit(value) {
  if (busy) return
  const text = value.trim()
  if (!text) { status('Add a reply first.'); return }
  stop()
  lock(true)
  status(api.isLive() ? 'Checking live via Sarvam 105B + Prism…' : 'Checking your reply…')
  let verdict = null, livePrism = null, liveMs = null
  try {
    if (api.isLive()) {
      const t0 = performance.now()
      const [gRes, pRes] = await Promise.all([
        api.postJson('grade', { step, text, lang, scene: sceneId }),
        api.postJson('decide', { step, text, lang, scene: sceneId }).catch(() => null)
      ])
      verdict = gRes.data
      livePrism = pRes?.data || null
      liveMs = Math.round(performance.now() - t0)
    } else {
      verdict = sampleAnswer(step, text, lang, sceneId)
    }
  } catch {
    verdict = sampleAnswer(step, text, lang, sceneId)
  } finally {
    lock(false)
  }

  if (!verdict) {
    $('options').hidden = false
    $('answer').hidden = true
    status('Live coach is paused or unreachable—pick one of the verified phrases to continue.')
    return
  }

  presentOutcome(verdict, text, livePrism, null, liveMs)
}

function finish() {
  stop()
  forgetRecording()
  $('round').hidden = true
  $('finish').hidden = false
  set('count', '3 of 3 complete')
  set('copyStatus', '')
  const nextIdx = (SCENE_IDS.indexOf(sceneId) + 1) % SCENE_IDS.length
  set('nextScene', `Next: ${SCENES[SCENE_IDS[nextIdx]].name} →`)
  $('book').replaceChildren(...lesson.map((row, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    const label = document.createElement('span')
    const detail = document.createElement('span')
    label.textContent = row.phonetic
    detail.textContent = row.model
    detail.lang = tag(lang)
    label.append(detail)
    button.append(icon('play'), label)
    button.onclick = () => play('model', i, 'clear', 1)
    return button
  }))
  $('won').focus()
}

function updateReview() {
  const row = lesson[comparison]
  set('compareLine', row.latin + ' · ' + row.meaning)
  const available = ['clear', 'street'].map(v => durations.get(sceneId + '/' + lang + '/' + comparison + '/' + v))
  const done = available.every(Number.isFinite)
  set('lengths', done ? `At 1×, Textbook lasts ${available[0]} ms and Street lasts ${available[1]} ms (Δ ${available[1] - available[0] >= 0 ? '+' : ''}${available[1] - available[0]} ms).` : 'Play both clips through to compare their lengths.')
  $('voteRow').hidden = !done
  $('notes').hidden = !votes.size
  for (const b of document.querySelectorAll('[data-vote]')) {
    b.setAttribute('aria-pressed', String(b.dataset.vote === votes.get(comparison)))
  }
}

// === VIEW SWITCHER (ACCESSIBLE TABS) ===
const tabs = [...document.querySelectorAll('.tablist [role="tab"]')]
function selectView(viewName, focusTab = false) {
  stop()
  stopMic(true)
  activeView = viewName
  for (const t of tabs) {
    const sel = t.dataset.view === viewName
    t.setAttribute('aria-selected', String(sel))
    if (sel) {
      t.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      if (focusTab) t.focus()
    }
  }
  const isPlay = SCENE_IDS.includes(viewName)
  $('playView').hidden = !isPlay
  $('pocketView').hidden = viewName !== 'pocket'
  $('scannerView').hidden = viewName !== 'scanner'
  $('agentView').hidden = viewName !== 'agent'
  $('labView').hidden = viewName !== 'lab'
  $('reportView').hidden = viewName !== 'report'
  url.searchParams.set('scene', viewName)
  history.replaceState(null, '', url)

  if (isPlay) {
    $('playView').setAttribute('aria-labelledby', 'tab-' + viewName)
    const changedScene = sceneId !== viewName
    sceneId = viewName
    if (changedScene && !url.searchParams.has('speak')) lang = SCENES[sceneId].defaultLang
    lesson = getLesson(lang, sceneId)
    step = 0
    mountStage()
    paint()
  } else if (viewName === 'pocket') {
    pocketCtrl.refresh()
  } else if (viewName === 'scanner') {
    renderScannerCards()
  } else if (viewName === 'agent') {
    renderAgentPanel()
  } else if (viewName === 'lab') {
    $('labScene').value = sceneId
    $('labLang').value = lang
    $('customPhraseLang').value = lang
    renderLabStaticTables()
    updateLabHeader()
  } else if (viewName === 'report') {
    if (!reportRendered) {
      reportRendered = true
      renderFieldReport($('reportView'))
    }
  }
}

for (const t of tabs) {
  t.onclick = () => selectView(t.dataset.view)
  t.onkeydown = e => {
    const idx = tabs.indexOf(t)
    if (e.key === 'ArrowRight') { e.preventDefault(); selectView(tabs[(idx + 1) % tabs.length].dataset.view, true) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); selectView(tabs[(idx - 1 + tabs.length) % tabs.length].dataset.view, true) }
  }
}

// === DOCUMENT AI STREET MENU / RATE-CARD SCANNER ===
let extraScannedCards = []
function renderScannerCards() {
  const all = [...extraScannedCards, ...scannedCards]
  $('scannedCards').replaceChildren(...all.map(card => {
    const el = document.createElement('article')
    el.className = 'scan-card'
    const head = document.createElement('div'); head.className = 'scan-card-head'
    const h3 = document.createElement('h3'); h3.textContent = card.label || card.title
    const pill = document.createElement('span'); pill.className = 'tag-pill'; pill.textContent = card.city || 'Your Scan'
    head.append(h3, pill)
    const meta = document.createElement('p'); meta.className = 'scan-meta'
    meta.textContent = `${card.pipeline || 'Sarvam Document AI'} · ${card.blockCount || card.items.length} layout blocks${card.latencyMs ? ` · ${card.latencyMs} ms` : ''}`
    const list = document.createElement('div')
    list.className = 'item-list'
    for (const item of card.items) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'item-btn'
      const nameSpan = document.createElement('span'); nameSpan.textContent = item.name
      const priceStrong = document.createElement('strong'); priceStrong.textContent = `₹${item.price} · Order →`
      btn.append(nameSpan, priceStrong)
      btn.onclick = () => launchScannedItemRound(card, item)
      list.append(btn)
    }
    el.append(head, meta, list)
    return el
  }))
}

async function launchScannedItemRound(card, item) {
  const stage = $('customOrderStage')
  stage.hidden = false
  const langName = languages[lang][0]
  const basePrompt = `One ${item.name} please—is it ₹${item.price}?`
  const templates = {
    hi: `भैया, एक ${item.name} दीजिए—₹${item.price} है ना?`,
    kn: `ಅಣ್ಣಾ, ಒಂದು ${item.name} ಕೊಡಿ—₹${item.price} ತಾನೇ?`,
    ta: `அண்ணா, ஒரு ${item.name} கொடுங்க—₹${item.price} தானே?`,
    mr: `दादा, एक ${item.name} द्या—₹${item.price} आहे ना?`,
    te: `అన్నా, ఒక ${item.name} ఇవ్వండి—₹${item.price} కదా?`,
    ml: `ചേട്ടാ, ഒരു ${item.name} തരൂ—₹${item.price} അല്ലേ?`,
    bn: `দাদা, একটা ${item.name} দিন—₹${item.price} তো?`,
    gu: `ભાઈ, એક ${item.name} આપો—₹${item.price} ને?`,
    pa: `ਵੀਰੇ, ਇੱਕ ${item.name} ਦਿਓ—₹${item.price} ਹੈ ਨਾ?`,
    od: `ଭାଇ, ଗୋଟେ ${item.name} ଦିଅନ୍ତୁ—₹${item.price} ତ?`
  }

  let currentLine = item.orderLine || templates[lang] || templates.hi
  stage.replaceChildren()
  const eye = document.createElement('p'); eye.className = 'eyebrow'; eye.textContent = 'Playable Ordering Round Generated from Document AI + Mayura'
  const h3 = document.createElement('h3'); h3.textContent = `Order “${item.name}” (₹${item.price}) in ${langName}`
  const pSrc = document.createElement('p')
  const bSrc = document.createElement('strong'); bSrc.textContent = 'Scanned source: '
  pSrc.append(bSrc, card.title)
  const pSay = document.createElement('p')
  const bSay = document.createElement('strong'); bSay.textContent = `Say at the counter (${langName}): `
  const lineSpan = document.createElement('span'); lineSpan.lang = tag(lang); lineSpan.style.fontSize = '1.2rem'; lineSpan.style.fontWeight = '700'; lineSpan.textContent = currentLine
  pSay.append(bSay, lineSpan)

  const pRom = document.createElement('p')
  const bRom = document.createElement('strong'); bRom.textContent = 'Spoken pronunciation (Mayura Transliterate): '
  const romSpan = document.createElement('span'); romSpan.textContent = item.romanGuide || ''
  pRom.append(bRom, romSpan)
  pRom.hidden = !item.romanGuide

  const pEng = document.createElement('p')
  const bEng = document.createElement('strong'); bEng.textContent = 'English meaning: '
  pEng.append(bEng, basePrompt)

  const alts = document.createElement('div'); alts.className = 'alternatives'
  const hearStatus = document.createElement('p'); hearStatus.className = 'status-line'; hearStatus.setAttribute('role', 'status')

  if (api.isLive()) {
    const hearBtn = document.createElement('button')
    hearBtn.type = 'button'
    hearBtn.className = 'primary compact-btn'
    hearBtn.textContent = 'Hear live via Sarvam TTS'
    hearBtn.onclick = async () => {
      hearBtn.disabled = true
      hearStatus.textContent = 'Synthesizing live street voice…'
      try {
        const { blob, latencyMs, cache } = await api.fetchWav('say-custom', { text: currentLine.slice(0, 120), lang, mode: 'street' })
        const u = URL.createObjectURL(blob)
        playRawBlobUrl(u)
        setTimeout(() => URL.revokeObjectURL(u), 30000)
        hearStatus.textContent = `Played live via Sarvam's latest TTS model (${latencyMs} ms${cache === 'hit' ? ' · edge cache hit' : ''}).`
      } catch (err) {
        hearStatus.textContent = err.status === 429 ? 'Hourly custom voice limit reached—read the Romanized guide above!' : 'Live voice temporarily unavailable.'
      } finally {
        hearBtn.disabled = false
      }
    }
    alts.append(hearBtn)
  }

  const jump = document.createElement('button'); jump.type = 'button'; jump.id = 'jumpFromScan'; jump.className = 'secondary-btn'
  jump.textContent = `Practise full ${SCENES[card.sceneId || 'chai'].name} scene →`
  jump.onclick = () => selectView(card.sceneId || 'chai')
  alts.append(jump)
  stage.append(eye, h3, pSrc, pSay, pRom, pEng, alts, hearStatus)
  stage.scrollIntoView({ block: 'nearest' })

  if (!item.orderLine && api.isLive()) {
    try {
      const tr = await api.postJson('translate', { text: basePrompt, target: lang, source: 'en' })
      if (tr.data?.translated) {
        currentLine = tr.data.translated
        lineSpan.textContent = currentLine
        const tl = await api.postJson('transliterate', { text: currentLine, source: lang, target: 'en', spoken: true }).catch(() => null)
        if (tl?.data?.romanized) {
          romSpan.textContent = tl.data.romanized
          pRom.hidden = false
        }
      }
    } catch {}
  }
}

$('menuFile').onchange = async e => {
  const file = e.target.files?.[0]
  if (!file) return
  if (!api.isLive()) {
    set('scanStatus', 'Live Document AI photo upload requires the live API proxy. Tap any pre-scanned Document AI board below right now!')
    return
  }
  set('scanStatus', 'Uploading to live Sarvam Document AI (/doc-ai/v1/job/parse) + Mayura…')
  try {
    const { data: res, latencyMs } = await api.postBlob(
      'scan-menu',
      file,
      `?name=${encodeURIComponent(file.name)}&lang=en-IN&targetLang=${encodeURIComponent(lang)}`,
      90000
    )
    const newCard = {
      id: res.jobId,
      sceneId: 'chai',
      city: 'Your Photo',
      label: res.title || file.name,
      title: res.title || file.name,
      items: res.items?.length ? res.items : [{ name: 'Extracted street item', price: 20 }],
      blockCount: res.blockCount,
      latencyMs: res.latencyMs || latencyMs,
      pipeline: 'Live Sarvam Document AI + Mayura'
    }
    extraScannedCards.unshift(newCard)
    set('scanStatus', `Document AI extracted ${newCard.items.length} priced item(s) in ${newCard.latencyMs} ms! Launching your custom ordering round…`)
    renderScannerCards()
    launchScannedItemRound(newCard, newCard.items[0])
  } catch (err) {
    set('scanStatus', err.status === 429
      ? 'Hourly photo scan limit reached—try any pre-scanned Document AI board below!'
      : 'Could not parse that photo right now. Upload a clear PNG, JPG, WebP, or PDF up to 4 MB.')
  }
}

// === VOICE AGENTS LIVE VENDOR PANEL ===
let agentHistory = []
function renderAgentPanel() {
  const sId = $('agentScene').value
  const demo = diagnostics.agentDemos?.[sId]
  const feed = $('agentFeed')
  feed.replaceChildren()
  agentHistory = []
  if (demo) {
    for (const ex of demo.exchanges) {
      appendBubble('You', ex.user, '', 'user')
      appendBubble(`${demo.vendor} (${demo.model} · ${ex.latencyMs} ms)`, ex.reply, ex.gloss, 'vendor')
      agentHistory.push({ role: 'user', content: ex.user }, { role: 'assistant', content: ex.reply })
    }
  }
  const quick = {
    chai: ['Ek adrak chai aur bun maska dena!', 'Cheeni bilkul kam rakhna bhaiya.', 'UPI chalega kya?'],
    auto: ['Anna, meter haaki, Indiranagar Metro.', 'Traffic parvagilla, meter ashte kodtini.', 'Illi right side nillisi, dhanyavaada!'],
    pharmacy: ['Sar dard ki dawai milegi?', 'Khaane ke baad leni hai na?', 'Printed bill de dijiye please.']
  }[sId]
  $('agentQuickPrompts').replaceChildren(...quick.map(q => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = q
    b.onclick = () => { $('agentInput').value = q; $('agentForm').requestSubmit() }
    return b
  }))
  set('agentStatus', api.isLive()
    ? 'Live Sarvam Voice Agent ready — replies play out loud via Sarvam’s latest TTS model.'
    : 'Showing verified sarvam-105b-conversations turns. Connect to Live API for open-ended spoken dialogue.')
}

function appendBubble(role, text, gloss, kind) {
  const b = document.createElement('div')
  b.className = 'bubble ' + kind
  const rEl = document.createElement('span'); rEl.className = 'bubble-role'; rEl.textContent = role
  const tEl = document.createElement('div'); tEl.textContent = text
  b.append(rEl, tEl)
  if (gloss) {
    const gEl = document.createElement('span'); gEl.className = 'bubble-gloss'; gEl.textContent = gloss
    b.append(gEl)
  }
  $('agentFeed').append(b)
}

$('agentScene').onchange = renderAgentPanel
$('agentForm').onsubmit = async e => {
  e.preventDefault()
  const text = $('agentInput').value.trim()
  if (!text) return
  const sId = $('agentScene').value
  $('agentInput').value = ''
  appendBubble('You', text, '', 'user')
  if (!api.isLive()) {
    const meta = SCENES[sId]
    const row = getLesson(lang, sId)[0]
    appendBubble(`${meta.vendor} (verified preview)`, row.response, `${row.english} — Live API temporarily paused.`, 'vendor')
    return
  }
  set('agentStatus', 'Vendor replying live via sarvam-105b-conversations + Sarvam TTS…')
  try {
    const { data: res } = await api.postJson('agent-turn', { scene: sId, lang, history: agentHistory, utterance: text, speak: true }, 45000)
    const latNote = `${res.latencyMs || 0} ms${res.ttsLatencyMs ? ` + ${res.ttsLatencyMs} ms TTS` : ''}`
    appendBubble(`${res.vendor} (${res.model} · ${latNote})`, res.reply, res.gloss, 'vendor')
    agentHistory.push({ role: 'user', content: text }, { role: 'assistant', content: res.reply })
    if (res.audioBase64) {
      const u = URL.createObjectURL(base64WavToBlob(res.audioBase64))
      playRawBlobUrl(u)
      setTimeout(() => URL.revokeObjectURL(u), 30000)
    }
    set('agentStatus', '')
  } catch (err) {
    set('agentStatus', err.status === 429 ? 'Rate limit reached—wait a minute or practise the 3 scenes!' : 'Agent reply unavailable right now.')
  }
}

// === BETA TESTERS VOICE EXPERIMENT LAB & LIVE CUSTOM PHRASE BENCH ===
$('customPhraseInput').addEventListener('input', () => {
  set('customCharCount', `${$('customPhraseInput').value.length}/120`)
})
for (const btn of document.querySelectorAll('#customPresets button')) {
  btn.onclick = () => {
    $('customPhraseInput').value = btn.dataset.presetText
    $('customPhraseLang').value = btn.dataset.presetLang
    set('customCharCount', `${$('customPhraseInput').value.length}/120`)
  }
}

$('customVoiceForm').onsubmit = async e => {
  e.preventDefault()
  const text = $('customPhraseInput').value.trim()
  const cLang = $('customPhraseLang').value
  if (!text) return
  if (!api.isLive()) {
    set('customBenchStatus', 'Live custom TTS is currently offline—compare any of the 360 verified scene clips directly below!')
    return
  }
  const btn = $('synthCustomBtn')
  btn.disabled = true
  set('customBenchStatus', `Synthesizing Textbook & Street takes live for ${languages[cLang][0]} via Sarvam’s latest TTS model…`)
  try {
    const [cRes, sRes] = await Promise.all([
      api.fetchWav('say-custom', { text, lang: cLang, mode: 'clear' }),
      api.fetchWav('say-custom', { text, lang: cLang, mode: 'street' })
    ])
    const [cBuf, sBuf] = await Promise.all([cRes.blob.arrayBuffer(), sRes.blob.arrayBuffer()])
    if (customClips.clear) URL.revokeObjectURL(customClips.clear)
    if (customClips.street) URL.revokeObjectURL(customClips.street)
    customClips.clear = URL.createObjectURL(cRes.blob)
    customClips.street = URL.createObjectURL(sRes.blob)

    const cA = analyzeWavBuffer(cBuf)
    const sA = analyzeWavBuffer(sBuf)
    $('customWaveGrid').hidden = false
    drawWaveform($('customWaveClear'), cA, '#123D36')
    drawWaveform($('customWaveStreet'), sA, '#AF3B18')

    const cPadPct = Math.round((cA.paddingMs / Math.max(1, cA.clipMs)) * 100)
    const sPadPct = Math.round((sA.paddingMs / Math.max(1, sA.clipMs)) * 100)
    set('customStatsClear', `${cA.clipMs} ms total · ${cA.spanMs} ms active speech · ${cA.paddingMs} ms silence (${cPadPct}%) · API ${cRes.latencyMs} ms${cRes.cache === 'hit' ? ' (cache)' : ''}`)
    set('customStatsStreet', `${sA.clipMs} ms total · ${sA.spanMs} ms active speech · ${sA.paddingMs} ms silence (${sPadPct}%) · API ${sRes.latencyMs} ms${sRes.cache === 'hit' ? ' (cache)' : ''}`)

    const delta = sA.clipMs - cA.clipMs
    set('customBenchStatus', `Ready! Street − Textbook Δ = ${delta >= 0 ? '+' : ''}${delta} ms total (${sA.spanMs - cA.spanMs >= 0 ? '+' : ''}${sA.spanMs - cA.spanMs} ms active speech). Tap Play 1× to compare!`)
  } catch (err) {
    set('customBenchStatus', err.status === 429
      ? 'Hourly custom voice quota reached—compare any of the 360 verified offline clips below!'
      : 'Could not synthesize that phrase right now. Keep text plain (up to 120 chars).')
  } finally {
    btn.disabled = false
  }
}

$('customPlayClear').onclick = () => { if (customClips.clear) playRawBlobUrl(customClips.clear) }
$('customPlayStreet').onclick = () => { if (customClips.street) playRawBlobUrl(customClips.street) }

function updateLabHeader() {
  const sId = $('labScene').value
  const lCode = $('labLang').value
  const idx = Number($('labStep').value)
  const rows = getLesson(lCode, sId)
  for (let i = 0; i < 3; i++) $('labStep').options[i].textContent = `Turn ${i + 1}: ${rows[i].title}`
  const keyBase = `${sId}/${lCode}/${idx}`
  const cA = labAnalyses.get(keyBase + '/clear')
  const sA = labAnalyses.get(keyBase + '/street')
  set('statsClear', cA ? `${cA.clipMs} ms total · ${cA.spanMs} ms active speech · ${cA.paddingMs} ms silence pad (${cA.rateHz} Hz)` : `Prompt: “${rows[idx].line}” (${rows[idx].latin}) — Tap Play 1× to decode PCM waveform.`)
  set('statsStreet', sA ? `${sA.clipMs} ms total · ${sA.spanMs} ms active speech · ${sA.paddingMs} ms silence pad (${sA.rateHz} Hz)` : 'Tap Play 1× to decode PCM waveform and compare padding.')
  if (cA && sA) {
    const delta = sA.clipMs - cA.clipMs
    set('labDelta', `Measured delta (Street − Textbook): ${delta >= 0 ? '+' : ''}${delta} ms total | Active speech: ${sA.spanMs} vs ${cA.spanMs} ms | Silence pad: ${sA.paddingMs} vs ${cA.paddingMs} ms.`)
  } else {
    set('labDelta', 'Play both Textbook and Street at 1× to decode waveforms and compute exact delta.')
  }
  const currentVote = labVotes.get(keyBase)
  for (const b of document.querySelectorAll('[data-lab-vote]')) b.setAttribute('aria-pressed', String(b.dataset.labVote === currentVote))
  $('labCopyNotes').hidden = !labVotes.size
}

async function playLabClip(delivery) {
  const sId = $('labScene').value
  const lCode = $('labLang').value
  const idx = Number($('labStep').value)
  const buf = await play('line', idx, delivery, 1, false, null, sId, lCode)
  if (buf) {
    try {
      const analysis = analyzeWavBuffer(buf)
      labAnalyses.set(`${sId}/${lCode}/${idx}/${delivery}`, analysis)
      drawWaveform($(delivery === 'clear' ? 'waveClear' : 'waveStreet'), analysis, delivery === 'clear' ? '#123D36' : '#AF3B18')
      updateLabHeader()
    } catch {}
  }
}

$('labScene').onchange = updateLabHeader
$('labLang').onchange = updateLabHeader
$('labStep').onchange = updateLabHeader
$('labPlayClear').onclick = () => playLabClip('clear')
$('labPlayStreet').onclick = () => playLabClip('street')

for (const btn of document.querySelectorAll('[data-lab-vote]')) {
  btn.onclick = () => {
    const key = `${$('labScene').value}/${$('labLang').value}/${$('labStep').value}`
    labVotes.set(key, btn.dataset.labVote)
    updateLabHeader()
  }
}
$('labCopyNotes').onclick = async () => {
  const lines = Array.from(labVotes, ([k, choice]) => {
    const cA = labAnalyses.get(k + '/clear')
    const sA = labAnalyses.get(k + '/street')
    return `${k} | Textbook ${cA ? cA.clipMs + 'ms (span ' + cA.spanMs + 'ms)' : 'n/a'} | Street ${sA ? sA.clipMs + 'ms (span ' + sA.spanMs + 'ms)' : 'n/a'} | Verdict: ${choice}`
  })
  const report = 'GullyLingo Beta Voice Lab Report · Ibrahim Sultan\n' + lines.join('\n')
  try { await navigator.clipboard.writeText(report); set('labDelta', 'Copied benchmark report to clipboard.') } catch { set('labDelta', report) }
}

let labTablesRendered = false
function renderLabStaticTables() {
  if (labTablesRendered) return
  labTablesRendered = true

  const runs = diagnostics.paceExperiment?.runs || []
  $('paceTable').innerHTML = `<caption>Pitch held fixed at 0 on Hindi prompt “${diagnostics.paceExperiment?.prompt || ''}”</caption>
    <thead><tr><th scope="col">Pace</th><th scope="col">Pitch</th><th scope="col">Total WAV (ms)</th><th scope="col">Active Speech (−40 dBFS)</th><th scope="col">Silence Padding</th><th scope="col">Padding Share</th></tr></thead>
    <tbody>${runs.map(r => `<tr><td><strong>${r.pace}×</strong></td><td>${r.pitch}</td><td>${r.clipMs} ms</td><td>${r.spanMs} ms</td><td>${r.paddingMs} ms</td><td>${Math.round((r.paddingMs / r.clipMs) * 100)}%</td></tr>`).join('')}</tbody>`

  const rowsHtml = Object.entries(diagnostics.languages || {}).map(([code, d]) => {
    const cls = d.saarasScriptMismatch ? ' class="highlight-row"' : ''
    const saarasBadge = d.saarasScriptMismatch ? `<span class="script-badge warn">${d.saarasScript || 'null'} mismatch</span>` : `<span class="script-badge ok">${d.saarasScript}</span>`
    return `<tr${cls}>
      <td><strong>${d.language}</strong> (${code})</td>
      <td lang="${tag(code)}">${d.original}<br><small>${d.mayuraSpokenRoman}</small></td>
      <td>${d.saarasHeard} ${saarasBadge}</td>
      <td>${d.dictateHeard} <span class="script-badge ok">${d.dictateScript} ✓</span></td>
      <td>${Math.round(d.prism.confidence * 100)}% · ${d.prism.politenessLabel} (${d.prism.politenessScore}/5)</td>
      <td>${d.embeddingSimilarity}</td>
    </tr>`
  }).join('')
  $('diagTable').innerHTML = `<caption>Verified 10-language diagnostic matrix across Saaras, Dictate, Text-LID, Mayura Transliterate, Prism, and EmbeddingGemma-2</caption>
    <thead><tr><th scope="col">Language</th><th scope="col">Original + Mayura Spoken</th><th scope="col">Saaras Raw + Text-LID</th><th scope="col">Dictate Vocab + Text-LID</th><th scope="col">Sarvam Prism</th><th scope="col">Embed Sim</th></tr></thead>
    <tbody>${rowsHtml}</tbody>`

  const dub = diagnostics.contentStudioDub
  $('contentStudioCard').innerHTML = `<div><strong>Content Studio Dubbing Pipeline (/dubbing/jobs)</strong><p class="section-sub">Verified voice-cloned job: <code>${dub?.sourceLang || 'hi-IN'}</code> → <code>${(dub?.targetLangs || ['ta-IN']).join(', ')}</code> on “${dub?.samplePrompt || 'बताइए, क्या लेंगे?'}” · Status: <strong>${dub?.status || 'started'}</strong> (voice cloning preserved).</p></div>
    <button type="button" id="triggerDubBtn" class="secondary-btn">Test live dub job</button>`
  $('triggerDubBtn').onclick = async () => {
    if (!api.isLive()) { set('labDelta', 'Live Content Studio dubbing requires the Live Sarvam API.'); return }
    try {
      const { data: r } = await api.postJson('dub', { source: 'hi', targets: ['ta'] })
      set('labDelta', `Content Studio job created: ${r.jobId} (${r.status})`)
    } catch (err) { set('labDelta', err.status === 429 ? 'Daily Content Studio dub demo quota reached.' : 'Could not create dub job right now.') }
  }

  $('productGrid').replaceChildren(...PRODUCTS.map((p, i) => {
    const card = document.createElement('div')
    card.className = 'prod-item'
    card.innerHTML = `<b>${i + 1}. ${p.name}</b><code>${p.ep}</code><span>${p.desc}</span>`
    return card
  }))
}

// === STANDARD CONTROLS ===
$('livePill').onclick = async () => {
  if (api.isLive()) {
    selectView('lab')
    return
  }
  set('livePillText', 'Reconnecting…')
  await api.probe()
  updateLiveBadge()
}

function markMode() {
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)))
}
for (const button of document.querySelectorAll('[data-mode]')) {
  button.onclick = () => { if (busy) return; mode = button.dataset.mode; markMode(); play('line') }
}
$('speed').onclick = () => {
  if (busy) return
  speed = speed === 1 ? 0.85 : speed === 0.85 ? 1.15 : 1
  stop()
  set('speed', speed + '×')
  $('speed').setAttribute('aria-label', 'Change voice speed, currently ' + speed + ' times')
  play('line')
}
$('play').onclick = () => play('line')
$('sound').onclick = () => { muted = !muted; sound(); stop(); if (!busy) status('') }
$('mic').onclick = speak
$('dictateToggle').onclick = () => {
  useDictate = !useDictate
  $('dictateToggle').setAttribute('aria-pressed', String(useDictate))
  set('dictateToggle', 'Clean dictation: ' + (useDictate ? 'On (Dictate)' : 'Off (Saaras)'))
  micLabel(false)
}
$('replayMe').onclick = () => play('mine')
$('type').onclick = () => {
  if ($('answer').hidden) {
    showInput()
    $('mirror').hidden = true
    if (guided) set('type', 'Pick a phrase')
  } else {
    $('answer').hidden = true
    $('options').hidden = !guided
    set('type', 'Type a reply')
  }
}
$('hearBack').onclick = () => play('mine')
$('hearModel').onclick = () => play('model', step, 'clear', 1)
$('suggest').onclick = () => {
  $('answer').hidden = true
  $('options').hidden = !$('options').hidden
  if (!$('options').hidden) $('options').scrollIntoView({ block: 'nearest' })
}
$('answer').onsubmit = e => { e.preventDefault(); submit($('input').value) }
$('shadow').onclick = () => play('mine', step, mode, speed, false, () => play('model', step, 'clear', 1))
$('example').onclick = () => play('model', step, 'clear', 1)
$('retry').onclick = () => { paint(); $('mic').focus() }
$('next').onclick = () => {
  if (step === 2) { finish(); return }
  step++
  paint()
  $('title').focus()
  if (ready !== false || api.isLive()) play('line', step, mode, speed, true)
}
$('nextScene').onclick = () => {
  const nextIdx = (SCENE_IDS.indexOf(sceneId) + 1) % SCENE_IDS.length
  selectView(SCENE_IDS[nextIdx])
}
$('restart').onclick = () => {
  step = 0
  $('review').setAttribute('aria-expanded', 'false')
  $('reviewLab').hidden = true
  paint()
  $('title').focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
$('review').onclick = () => {
  stop()
  $('reviewLab').hidden = !$('reviewLab').hidden
  $('review').setAttribute('aria-expanded', String(!$('reviewLab').hidden))
  status('')
  if (!$('reviewLab').hidden) { updateReview(); $('reviewLab').scrollIntoView({ block: 'nearest' }) }
}
$('openFullLab').onclick = $('footerLabBtn').onclick = () => selectView('lab')
$('comparePhrase').onchange = () => { stop(); comparison = Number($('comparePhrase').value); status(''); updateReview() }
for (const button of document.querySelectorAll('[data-compare]')) {
  button.onclick = () => play('line', comparison, button.dataset.compare, 1)
}
for (const button of document.querySelectorAll('[data-vote]')) {
  button.onclick = () => {
    votes.set(comparison, button.dataset.vote)
    if (button.dataset.vote !== 'same') { mode = button.dataset.vote; markMode() }
    updateReview()
    status('Saved in this tab. Choose another phrase to compare.')
  }
}
$('notes').onclick = async () => {
  const result = Array.from(votes, ([i, choice]) => `${lesson[i].latin} | Textbook ${durations.get(`${sceneId}/${lang}/${i}/clear`)} ms | Street ${durations.get(`${sceneId}/${lang}/${i}/street`)} ms | Verdict: ${choice}`).join('\n')
  try {
    await navigator.clipboard.writeText(`GullyLingo · ${SCENES[sceneId].name} (${languages[lang][0]}) · 1× playback\n` + result)
    status('Copied comparison notes.')
  } catch { status(result) }
}
$('copy').onclick = async () => {
  const result = `I finished ${SCENES[sceneId].name} in ${languages[lang][0]}! 3/3 in GullyLingo by Ibrahim Sultan. https://xibbax.github.io/GullyLingo/?scene=${sceneId}&speak=${lang}`
  try { await navigator.clipboard.writeText(result); status('Copied your result.') } catch { status(result) }
}
$('help').onclick = () => { stopMic(true); stop(); $('dialog').showModal() }
$('close').onclick = $('gotit').onclick = () => $('dialog').close()
document.addEventListener('visibilitychange', () => { if (document.hidden) { stop(); stopMic(true) } })

// Shareable 1200x630 Result Card
$('card').onclick = () => {
  stop()
  const a = document.createElement('a')
  a.download = `GullyLingo-${sceneId}-${languages[lang][0]}.png`
  const badge = diagnostics.languages?.[lang]?.prism ? `Sarvam Prism Calibrated · ${Math.round(diagnostics.languages[lang].prism.confidence * 100)}% intent · 10 Sarvam AI products` : ''
  const card = makeCard(sceneCtrl, lesson, languages[lang][0], sceneId, badge)
  card.toBlob(blob => {
    if (!blob) { status('Couldn’t create the card. Try again.'); return }
    const blobUrl = URL.createObjectURL(blob)
    a.href = blobUrl
    a.click()
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000)
    status('Your three-phrase card is ready to keep.')
  }, 'image/png')
}

// Initial boot
const pocketCtrl = initPocketView($('pocketView'), {
  guided,
  onPracticeScene: (targetScene, targetLang) => {
    lang = targetLang
    url.searchParams.set('speak', lang)
    history.replaceState(null, '', url)
    selectView(targetScene)
  }
})
registerPwaLifecycle(available => {
  if ($('installPwaBtn')) $('installPwaBtn').textContent = available ? 'Install GullyLingo App' : 'Install to Home Screen'
})

$('pin').append(icon('pin'))
micLabel(false)
sound()
selectView(activeView)
api.probe().then(res => {
  if (!guided) ready = res.ready
  updateLiveBadge()
  if ((ready || api.isLive()) && !busy) status('')
  if (activeView === 'agent') renderAgentPanel()
})
