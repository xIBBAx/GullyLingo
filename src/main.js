import './style.css'
import { makeCard } from './card.js'
import { getLesson, sampleAnswer } from './lesson.js'
import { languages } from './languages.js'
import { SCENES, SCENE_IDS, getScene } from './scenes.js'
import { createEditorialScene } from './scenes-art.js'
import { analyzeWavBuffer, drawWaveform } from './waveform.js'
import guides from './guides.json'
import checks from './examples.json'
import diagnostics from './diagnostics.json'
import scannedCards from './scanned-cards.json'

const $ = id => document.getElementById(id)
const set = (id, value) => { $(id).textContent = value }
const tag = code => (code === 'od' ? 'or' : code)
const guided = import.meta.env.MODE === 'pages'
const url = new URL(location.href)
const knownLang = key => (Object.hasOwn(languages, url.searchParams.get(key)) ? url.searchParams.get(key) : null)
const knownView = v => (['chai', 'auto', 'pharmacy', 'scanner', 'agent', 'lab'].includes(v) ? v : null)

let activeView = knownView(url.searchParams.get('scene')) || 'chai'
let sceneId = SCENE_IDS.includes(activeView) ? activeView : 'chai'
let lang = knownLang('speak') || SCENES[sceneId].defaultLang
let hints = knownLang('hints') || 'en'
let lesson = getLesson(lang, sceneId)
let step = 0, mode = 'street', speed = 1, muted = false, busy = false, useDictate = false
let recording, localReply, sceneCtrl, street3dMod, ready

const clips = new Map()
const rawBuffers = new Map()
const durations = new Map()
const votes = new Map()
const labAnalyses = new Map()
const labVotes = new Map()
const player = new Audio()
let sequence = 0, active = null, comparison = 0, chaiToastTimer = null

const PRODUCTS = [
  { name: 'Bulbul (Sarvam TTS)', ep: '/text-to-speech', desc: 'Textbook vs. Street prosody synthesis across 10 languages & 3 scenes.' },
  { name: 'Saaras', ep: '/speech-to-text', desc: 'Raw multilingual ASR & transcript-vs-intent diagnostic bench.' },
  { name: 'Sarvam 105B', ep: '/v2/chat/completions', desc: 'Pragmatic street coach that scores meaning without accent penalties.' },
  { name: 'Mayura / Sarvam Translate', ep: '/translate · /transliterate · /text-lid', desc: 'Cross-language hints, spoken Romanization, and script-mismatch LID.' },
  { name: 'Sarvam Prism', ep: '/v2/systemone', desc: 'Calibrated intent probabilities, 5-level politeness score & repair trigger.' },
  { name: 'Dictate', ep: '/v2/dictate', desc: 'Vocabulary-assisted street dictation rescuing Gujarati script errors.' },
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
  for (const sel of ['practiceLang', 'hintLang', 'labLang']) $(sel).add(new Option(name + ' · ' + native, key))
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
  if (activeView === 'lab') updateLabHeader()
}

if (guided) {
  document.body.classList.add('guided')
  $('action').prepend($('mirror'), $('options'))
  set('howTo', 'Pick any of three Indian street scenes—Mumbai Chai Stall, Bengaluru Auto Stand, or Neighborhood Medicals—and reply by tapping, typing, or practising out loud.')
  set('privacy', 'This free site uses verified recorded Sarvam voices across 10 Indian languages and 3 scenes. Microphone practice stays in your browser tab. Run the local server for live Saaras, Dictate, Prism, Document AI, and Voice Agents APIs.')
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
  if (guided) {
    const file = voiceFilename(sId, lCode, idx, part, style)
    const response = await fetch('./voices/' + file)
    if (!response.ok) throw new Error('Clip missing')
    return response.blob()
  }
  const res = await fetch('/api/say', {
    method: 'POST',
    headers: { 'x-gullylingo': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ step: idx, part, mode: style, speed: 1, lang: lCode, scene: sId }),
    signal: AbortSignal.timeout(90000)
  })
  if (!res.ok) throw new Error(String(res.status))
  return res.blob()
}

async function post(route, data, qs = '') {
  if (guided) {
    if (route === 'grade') return sampleAnswer(data.step, data.text, lang, sceneId)
    throw new Error('Local server required')
  }
  const isBlob = data instanceof Blob
  const res = await fetch('/api/' + route + qs, {
    method: 'POST',
    headers: { 'x-gullylingo': '1', 'Content-Type': isBlob ? data.type : 'application/json' },
    body: isBlob ? data : JSON.stringify({ ...data, lang, scene: data.scene || sceneId }),
    signal: AbortSignal.timeout(route === 'scan-menu' ? 90000 : 25000)
  })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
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

function showStageWrong(msg) {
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

function micLabel(live) {
  $('mic').dataset.live = String(live)
  $('mic').replaceChildren(icon(live ? 'stop' : 'mic'), live ? 'Stop recording' : guided ? 'Practise out loud' : useDictate ? 'Dictate reply (clean vocab)' : 'Speak your reply')
}

function stopMic(cancel = false) {
  if (recording && cancel) recording.cancelled = true
  if (recording?.state === 'recording') recording.stop()
}

async function speak() {
  if (recording) { stopMic(); return }
  if (busy) return
  stop()
  if (ready === false || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    status('Microphone unavailable. Try a phrase or type instead.')
    return
  }
  let stream, timeout
  try {
    lock(true)
    status(guided ? 'Allow your microphone for local replay.' : useDictate ? 'Listening via Sarvam Dictate with street vocabulary…' : 'Allow the microphone. Sarvam Saaras transcribes up to 10 seconds.')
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
      if (rec.cancelled) { lock(false); status('Recording cancelled.'); return }
      lock(true)
      try {
        const audio = new Blob(parts, { type: mimeType.split(';')[0] })
        if (!audio.size) throw new Error()
        forgetRecording()
        localReply = URL.createObjectURL(audio)
        $('replayMe').hidden = false
        if (guided) {
          lock(false)
          $('answer').hidden = true
          $('mirror').hidden = false
          $('options').hidden = false
          set('mirrorLine', lesson[step].model + '  ' + lesson[step].phonetic)
          $('mirror').scrollIntoView({ block: 'nearest' })
          status('')
          play('mine', step, mode, speed, false, () => play('model', step, 'clear', 1))
          return
        }
        status(useDictate ? 'Cleaning speech with Sarvam Dictate…' : 'Listening via Sarvam Saaras…')
        const resp = useDictate
          ? await post('dictate', audio, `?lang=${encodeURIComponent(lang)}&scene=${encodeURIComponent(sceneId)}&mode=transcribe`)
          : await post('listen', audio)
        lock(false)
        showInput(resp.text)
        status('Check the words, then tap Send.')
      } catch {
        status('Couldn’t hear that clearly. Try again or type your reply.')
      } finally { lock(false) }
    }
    if (document.hidden || $('dialog').open) throw new Error()
    rec.start()
    micLabel(true)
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
  status(ready === false ? 'Practice mode. Pick a phrase to play without audio.' : '')
  sceneCtrl?.setStep?.(step)
}

function renderPrismAndDiagnostics(pass, text, livePrism) {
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
    const strong1 = document.createElement('strong'); strong1.textContent = 'Sarvam Prism calibrated check: '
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

  // Token Factory cultural tip
  const tipText = sceneId === 'chai' ? diagRow?.culturalNote : diagnostics.sceneNotes?.[sceneId]?.[step]
  if (tipText) {
    $('cultureNote').textContent = 'Street etiquette (Token Factory · gemma4): ' + tipText
    $('cultureNote').hidden = false
  } else {
    $('cultureNote').hidden = true
  }

  // Expandable Transcript vs Intent diagnostic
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
    set('exampleNote', `Scene vocabulary (${getScene(sceneId).vocabulary.map(v => v.word).join(', ')}) is pre-configured for live Sarvam Dictate and Prism calibration.`)
  }
}

async function submit(value) {
  if (busy) return
  const text = value.trim()
  if (!text) { status('Add a reply first.'); return }
  stop()
  lock(true)
  status('Checking your reply…')
  let verdict, livePrism = null
  try {
    if (!guided && ready) {
      const [g, p] = await Promise.all([
        post('grade', { step, text }),
        post('decide', { step, text }).catch(() => null)
      ])
      verdict = g
      livePrism = p
    } else {
      verdict = await post('grade', { step, text })
    }
  } catch {
    verdict = sampleAnswer(step, text, lang, sceneId)
  } finally {
    lock(false)
  }

  if (!verdict) {
    $('options').hidden = false
    $('answer').hidden = true
    status(guided ? 'Try one of these phrases.' : 'The coach is offline. Pick a phrase to finish this turn.')
    return
  }

  status('')
  const row = lesson[step]
  const meta = getScene(sceneId)
  const { pass, feedback } = verdict
  $('action').hidden = true
  $('result').hidden = false
  set('outcome', pass ? row.english : 'Try it another way')
  const cue = sceneId === 'chai' && verdict.style === 'example' && pass ? checks[lang][step].cue : feedback
  set('feedback', cue)
  set('coach', row.model + '  ·  ' + row.phonetic)
  renderPrismAndDiagnostics(pass, text, livePrism)
  $('shadow').hidden = !localReply
  $('next').hidden = !pass
  set('next', step === 2 ? meta.finishAction : 'Next step')
  $('outcome').focus({ preventScroll: true })
  $('result').scrollIntoView({ block: 'nearest' })

  if (pass) {
    sceneCtrl?.setStep?.(step + 1)
    if (ready !== false) play('response', step, 'street', 1, true)
  } else {
    showStageWrong(sceneId === 'chai' ? 'Not quite—Mohan paused the kettle! Try the local chai phrase.' : sceneId === 'auto' ? 'Hold on—Ravi raised the quote! Stay firm on the meter.' : 'Wait—double-check the medicine and dosage first!')
  }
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
  $('scannerView').hidden = viewName !== 'scanner'
  $('agentView').hidden = viewName !== 'agent'
  $('labView').hidden = viewName !== 'lab'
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
  } else if (viewName === 'scanner') {
    renderScannerCards()
  } else if (viewName === 'agent') {
    renderAgentPanel()
  } else if (viewName === 'lab') {
    $('labScene').value = sceneId
    $('labLang').value = lang
    renderLabStaticTables()
    updateLabHeader()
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
    const pill = document.createElement('span'); pill.className = 'tag-pill'; pill.textContent = card.city || 'Uploaded'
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
      const priceStrong = document.createElement('strong'); priceStrong.textContent = `₹${item.price} · Practice →`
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
  let translatedLine = ''
  if (!guided && ready) {
    try {
      const tr = await post('translate', { text: basePrompt, target: lang, source: 'en' })
      translatedLine = tr.translated
    } catch {}
  }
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
  const targetLine = translatedLine || templates[lang] || templates.hi
  stage.replaceChildren()
  const eye = document.createElement('p'); eye.className = 'eyebrow'; eye.textContent = 'Playable Round Generated from Document AI Extraction'
  const h3 = document.createElement('h3'); h3.textContent = `Order “${item.name}” (₹${item.price}) in ${langName}`
  const pSrc = document.createElement('p')
  const bSrc = document.createElement('strong'); bSrc.textContent = 'Scanned source: '
  pSrc.append(bSrc, card.title)
  const pSay = document.createElement('p')
  const bSay = document.createElement('strong'); bSay.textContent = `Say at the counter (${langName}): `
  const lineSpan = document.createElement('span'); lineSpan.style.fontSize = '1.2rem'; lineSpan.style.fontWeight = '700'; lineSpan.textContent = targetLine
  pSay.append(bSay, lineSpan)
  const pEng = document.createElement('p')
  const bEng = document.createElement('strong'); bEng.textContent = 'English meaning: '
  pEng.append(bEng, basePrompt)
  const alts = document.createElement('div'); alts.className = 'alternatives'
  const jump = document.createElement('button'); jump.type = 'button'; jump.id = 'jumpFromScan'; jump.className = 'secondary-btn'
  jump.textContent = `Practise full ${SCENES[card.sceneId || 'chai'].name} scene →`
  jump.onclick = () => selectView(card.sceneId || 'chai')
  alts.append(jump)
  stage.append(eye, h3, pSrc, pSay, pEng, alts)
  stage.scrollIntoView({ block: 'nearest' })
}

$('menuFile').onchange = async e => {
  const file = e.target.files?.[0]
  if (!file) return
  if (guided || !ready) {
    set('scanStatus', 'Live photo upload runs on the local configured server (npm start). Tap any pre-scanned Document AI board below right now!')
    return
  }
  set('scanStatus', 'Uploading to Sarvam Document AI (/doc-ai/v1/job/parse)…')
  try {
    const res = await post('scan-menu', file, `?name=${encodeURIComponent(file.name)}&lang=en-IN`)
    extraScannedCards.unshift({
      id: res.jobId,
      sceneId: 'chai',
      city: 'Your Scan',
      label: res.title || file.name,
      title: res.title || file.name,
      items: res.items?.length ? res.items : [{ name: 'Extracted item', price: 20 }],
      blockCount: res.blockCount,
      pipeline: 'Live Sarvam Document AI'
    })
    set('scanStatus', `Document AI parsed ${res.items?.length || 0} priced items cleanly!`)
    renderScannerCards()
  } catch {
    set('scanStatus', 'Could not parse that file right now. Check image format (PNG/JPG/PDF) and server credentials.')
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
  set('agentStatus', guided ? 'Showing verified sarvam-105b-conversations turns. Run local server (npm start) for live open-ended dialogue.' : 'Live Sarvam Voice Agent ready.')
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
  if (guided || !ready) {
    const meta = SCENES[sId]
    const row = getLesson(lang, sId)[0]
    appendBubble(`${meta.vendor} (offline preview)`, row.response, `${row.english} — Run local server for live sarvam-105b-conversations replies.`, 'vendor')
    return
  }
  set('agentStatus', 'Vendor replying via sarvam-105b-conversations…')
  try {
    const res = await post('agent-turn', { scene: sId, lang, history: agentHistory, utterance: text })
    appendBubble(`${res.vendor} (${res.model})`, res.reply, res.gloss, 'vendor')
    agentHistory.push({ role: 'user', content: text }, { role: 'assistant', content: res.reply })
    set('agentStatus', '')
  } catch {
    set('agentStatus', 'Agent reply unavailable right now. Check server configuration.')
  }
}

// === BETA TESTERS VOICE EXPERIMENT LAB ===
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

  // 1. Controlled Pitch-Fixed Table
  const runs = diagnostics.paceExperiment?.runs || []
  $('paceTable').innerHTML = `<caption>Pitch held fixed at 0 on Hindi prompt “${diagnostics.paceExperiment?.prompt || ''}”</caption>
    <thead><tr><th scope="col">Pace</th><th scope="col">Pitch</th><th scope="col">Total WAV (ms)</th><th scope="col">Active Speech (−40 dBFS)</th><th scope="col">Silence Padding</th><th scope="col">Padding Share</th></tr></thead>
    <tbody>${runs.map(r => `<tr><td><strong>${r.pace}×</strong></td><td>${r.pitch}</td><td>${r.clipMs} ms</td><td>${r.spanMs} ms</td><td>${r.paddingMs} ms</td><td>${Math.round((r.paddingMs / r.clipMs) * 100)}%</td></tr>`).join('')}</tbody>`

  // 2. 10-Language Diagnostic Matrix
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

  // 3. Content Studio Card + 10-Product Grid
  const dub = diagnostics.contentStudioDub
  $('contentStudioCard').innerHTML = `<div><strong>Content Studio Dubbing Pipeline (/dubbing/jobs)</strong><p class="section-sub">Verified voice-cloned job: <code>${dub?.sourceLang || 'hi-IN'}</code> → <code>${(dub?.targetLangs || ['ta-IN']).join(', ')}</code> on “${dub?.samplePrompt || 'बताइए, क्या लेंगे?'}” · Status: <strong>${dub?.status || 'started'}</strong> (voice cloning preserved).</p></div>
    <button type="button" id="triggerDubBtn" class="secondary-btn">Test live dub job (server)</button>`
  $('triggerDubBtn').onclick = async () => {
    if (guided || !ready) { set('labDelta', 'Live Content Studio dubbing job creation runs on the local configured server (npm start).'); return }
    try {
      const r = await post('dub', { source: 'hi', targets: ['ta'] })
      set('labDelta', `Content Studio job created: ${r.jobId} (${r.status})`)
    } catch { set('labDelta', 'Could not create dub job right now.') }
  }

  $('productGrid').replaceChildren(...PRODUCTS.map((p, i) => {
    const card = document.createElement('div')
    card.className = 'prod-item'
    card.innerHTML = `<b>${i + 1}. ${p.name}</b><code>${p.ep}</code><span>${p.desc}</span>`
    return card
  }))
}

// === STANDARD CONTROLS ===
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
  if (ready !== false) play('line', step, mode, speed, true)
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
$('pin').append(icon('pin'))
micLabel(false)
sound()
if (guided) {
  ready = true
} else {
  fetch('/api/status').then(r => r.json()).then(data => {
    ready = data.ready
    if (ready) $('dictateToggle').hidden = false
    else if (!busy) status('Practice mode. Pick a phrase to play without audio.')
  }).catch(() => { ready = false; if (!busy) status('Practice mode. Pick a phrase to play without audio.') })
}
selectView(activeView)
