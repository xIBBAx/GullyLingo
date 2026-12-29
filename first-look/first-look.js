// Separate entry point. The lesson itself never requests display access.
// Require a handle unique to this page AND browser-enforced Region Capture.
// A video track from another tab, a window or a monitor must never be recorded.
const el = id => document.getElementById(id)
const devices = navigator.mediaDevices
const format = ['video/webm;codecs=vp8', 'video/webm']
  .find(type => globalThis.MediaRecorder?.isTypeSupported?.(type))
const supported = window.top === window && window.isSecureContext && format &&
  devices?.setCaptureHandleConfig && devices.getDisplayMedia && globalThis.CropTarget?.fromElement
const duration = 60000
const maxBytes = 16 * 1024 * 1024
const wrongSource = 'Choose this Gully Lingo tab only. No recording was kept.'
const noCrop = 'This browser couldn’t isolate the app. No recording was kept. You can use your own recorder.'
const interrupted = 'Recording stopped and the preview was removed to protect your privacy.'
let active = null
let preview = ''

el('setup').hidden = !supported
el('skip').hidden = Boolean(supported)
el('consent').checked = false
if (!supported) {
  el('manual').open = true
  el('feedback').textContent = 'This browser can’t record just the app. You can use your own screen recorder.'
}

function release(stream) {
  for (const track of stream?.getTracks() ?? []) track.stop()
}

function revoke() {
  if (preview) URL.revokeObjectURL(preview)
  preview = ''
  el('preview').removeAttribute('src')
  el('preview').load()
  el('download').removeAttribute('href')
  el('copyState').textContent = ''
}

function display(id) {
  for (const panel of ['intro', 'session', 'review']) el(panel).hidden = panel !== id
}

function reset(message) {
  display('intro')
  el('consent').checked = false
  el('start').disabled = false
  el('start').textContent = 'Choose this tab'
  el('feedback').textContent = message
  el('feedback').focus()
}

function endAccess(s) {
  clearTimeout(s.expiry)
  clearInterval(s.ticker)
  s.events.abort()
  release(s.stream)
  el('surface').replaceChildren()
  try { devices.setCaptureHandleConfig({}) } catch { /* No further access is requested. */ }
}

function cancel(s, message) {
  if (active !== s) return
  active = null
  s.chunks.length = 0
  if (s.recorder?.state === 'recording') {
    try { s.recorder.stop() } catch { /* Releasing the tracks stops the recorder too. */ }
  }
  endAccess(s)
  reset(message)
}

function finish(s) {
  if (active !== s || s.finishing) return
  if (s.recorder?.state !== 'recording') {
    cancel(s, 'Tab selection cancelled. No clip was kept.')
    return
  }
  s.finishing = true
  el('remaining').textContent = 'Stopping'
  el('stop').disabled = true
  try {
    s.recorder.stop()
    endAccess(s)
    s.expiry = setTimeout(() => cancel(s, 'The recording could not be saved.'), 5000)
  } catch { cancel(s, interrupted) }
}

function review(s) {
  if (active !== s) return
  if (!s.finishing || !s.bytes || s.bytes > maxBytes) {
    cancel(s, 'There wasn’t a usable clip to review. Nothing was sent.')
    return
  }
  clearTimeout(s.expiry)
  active = null
  const file = new Blob(s.chunks, { type: format })
  s.chunks.length = 0
  preview = URL.createObjectURL(file)
  el('preview').src = preview
  el('download').href = preview
  el('copy').hidden = !navigator.clipboard?.writeText
  display('review')
  el('reviewHeading').focus()
}

function verified(s) {
  try {
    const current = s.track.getCaptureHandle()
    return s.track.readyState === 'live' && s.track.getSettings().displaySurface === 'browser' &&
      current?.handle === s.handle && current.origin === location.origin
  } catch { return false }
}

async function start(event) {
  event.preventDefault()
  if (!supported || active || preview || document.hidden || !el('consent').checked) return
  const s = {
    handle: crypto.randomUUID(), events: new AbortController(), finishing: false,
    chunks: [], bytes: 0, stream: null, recorder: null
  }
  active = s
  el('feedback').textContent = ''
  el('start').disabled = true
  el('start').textContent = 'Choosing a tab…'
  try {
    devices.setCaptureHandleConfig({
      exposeOrigin: true, handle: s.handle, permittedOrigins: [location.origin]
    })
    const stream = await devices.getDisplayMedia({
      video: { displaySurface: 'browser', frameRate: { ideal: 15, max: 24 }, width: { ideal: 1280 } },
      audio: false, preferCurrentTab: true, selfBrowserSurface: 'include',
      monitorTypeSurfaces: 'exclude', surfaceSwitching: 'exclude', systemAudio: 'exclude'
    })
    if (active !== s) { release(stream); return }
    s.stream = stream
    s.track = stream.getVideoTracks()[0]
    if (document.hidden || stream.getTracks().length !== 1 || !verified(s)) {
      cancel(s, wrongSource)
      return
    }
    const watch = { signal: s.events.signal }
    s.track.addEventListener('capturehandlechange', () => cancel(s, interrupted), watch)
    s.track.addEventListener('ended', () => finish(s), watch)
    el('stop').disabled = false
    el('remaining').textContent = 'Preparing'
    display('session')
    el('stop').focus()
    s.expiry = setTimeout(() => cancel(s, noCrop), 10000)
    const target = await CropTarget.fromElement(el('surface'))
    if (active !== s) return
    await s.track.cropTo(target)
    if (active !== s) return
    if (!verified(s) || document.hidden) { cancel(s, wrongSource); return }
    clearTimeout(s.expiry)
    const recorder = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: 1000000 })
    s.recorder = recorder
    recorder.ondataavailable = event => {
      if (active !== s || !event.data.size) return
      s.bytes += event.data.size
      if (s.bytes > maxBytes) { cancel(s, 'Clip too large to keep safely on this device.'); return }
      s.chunks.push(event.data)
    }
    recorder.onerror = () => cancel(s, 'The recording stopped unexpectedly. No clip was kept.')
    recorder.onstop = () => review(s)
    const frame = document.createElement('iframe')
    frame.title = 'Gully Lingo'
    frame.allow = "camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'"
    frame.referrerPolicy = 'no-referrer'
    frame.src = '../'
    recorder.start(1000)
    const startTime = performance.now()
    function showTime() {
      const seconds = Math.max(0, Math.ceil((startTime + duration - performance.now()) / 1000))
      el('remaining').textContent = 'Recording · ' + seconds + 's'
    }
    showTime()
    s.ticker = setInterval(showTime, 500)
    s.expiry = setTimeout(() => finish(s), duration)
    el('surface').append(frame)
  } catch (e) {
    cancel(s, e.name === 'NotAllowedError' || e.name === 'AbortError'
      ? 'Tab selection cancelled. No clip was kept.' : noCrop)
  }
}

el('setup').addEventListener('submit', start)
el('stop').addEventListener('click', () => { if (active) finish(active) })
el('discard').addEventListener('click', () => {
  revoke()
  reset('Preview removed. Any file you saved is still on your device.')
})
el('copy').addEventListener('click', async () => {
  const current = preview
  if (!current) return
  let text
  try {
    await navigator.clipboard.writeText(el('permission').textContent)
    text = 'Permission text copied. Nothing has been sent.'
  } catch { text = 'Select the permission text above to copy it.' }
  if (preview === current) el('copyState').textContent = text
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && active) cancel(active, interrupted)
})
window.addEventListener('pagehide', () => {
  if (active) cancel(active, interrupted)
  if (preview) {
    revoke()
    reset('The local preview was cleared when you left the page.')
  }
})
