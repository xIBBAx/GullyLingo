// How loud the voice is right now, from 0 to 1. The recording is measured once
// and then read by the audio clock. The sound itself is never rerouted, so this
// can never be the reason somebody hears nothing.
const STEP = 1 / 60
const envelopes = new Map()
let playing = null
let microphone = null

/** Loudness of a plain PCM16 WAV in sixtieths of a second. Null for anything else. */
export function envelopeOf(buffer) {
  const view = new DataView(buffer)
  if (buffer.byteLength < 46 || view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57415645) return null
  let at = 12, rate = 0, channels = 0, bits = 0, format = 0, data = 0, length = 0
  while (at + 8 <= buffer.byteLength) {
    const id = view.getUint32(at)
    const bytes = view.getUint32(at + 4, true)
    if (id === 0x666d7420) { format = view.getUint16(at + 8, true); channels = view.getUint16(at + 10, true); rate = view.getUint32(at + 12, true); bits = view.getUint16(at + 22, true) }
    if (id === 0x64617461) { data = at + 8; length = Math.min(bytes, buffer.byteLength - data); break }
    at += 8 + bytes + bytes % 2
  }
  if (!data || format !== 1 || bits !== 16 || !channels || !rate) return null
  const block = Math.max(1, Math.round(rate * STEP)) * channels
  const count = Math.ceil(length / 2 / block)
  const levels = new Float32Array(count)
  let peak = 0
  for (let i = 0; i < count; i++) {
    let sum = 0, n = 0
    for (let j = i * block; j < Math.min((i + 1) * block, length >> 1); j += 2) { const s = view.getInt16(data + j * 2, true) / 32768; sum += s * s; n++ }
    levels[i] = Math.sqrt(sum / Math.max(1, n))
    if (levels[i] > peak) peak = levels[i]
  }
  // Speech is judged against its own loudest moment, so a quiet clip still lives.
  if (peak > 0) for (let i = 0; i < count; i++) levels[i] = Math.min(1, levels[i] / peak * 1.15)
  return levels
}

async function measure(src) {
  if (!envelopes.has(src)) {
    if (envelopes.size > 40) envelopes.delete(envelopes.keys().next().value)
    envelopes.set(src, fetch(src).then(r => r.arrayBuffer()).then(envelopeOf).catch(() => null))
  }
  return envelopes.get(src)
}

/**
 * Let the stage follow an audio element, whatever it plays next.
 * @param {HTMLAudioElement} audio
 * @returns {HTMLAudioElement}
 */
export function followVoice(audio) {
  audio.addEventListener('playing', async () => {
    const src = audio.currentSrc || audio.src
    if (!src) return
    const levels = await measure(src)
    if (levels && !audio.paused && (audio.currentSrc || audio.src) === src) playing = { audio, levels }
  })
  const done = () => { if (playing?.audio === audio) playing = null }
  audio.addEventListener('pause', done)
  audio.addEventListener('ended', done)
  audio.addEventListener('emptied', done)
  return audio
}

/** Let the stage follow the learner's own voice while they record. */
export function followMicrophone(stream) {
  try {
    const context = new AudioContext()
    const meter = context.createAnalyser()
    meter.fftSize = 512
    context.createMediaStreamSource(stream).connect(meter)
    const samples = new Float32Array(meter.fftSize)
    const mine = { read() { meter.getFloatTimeDomainData(samples); let sum = 0; for (const s of samples) sum += s * s; return Math.min(1, Math.sqrt(sum / samples.length) * 7) } }
    microphone = mine
    const stop = () => { if (microphone === mine) microphone = null; void context.close().catch(() => {}) }
    for (const track of stream.getTracks()) track.addEventListener('ended', stop)
    return stop
  } catch { return () => {} }
}

export function voiceLevel() {
  if (microphone) return microphone.read()
  if (!playing) return 0
  const { audio, levels } = playing
  const at = audio.currentTime / STEP
  const i = Math.floor(at)
  if (i < 0 || i >= levels.length) return 0
  const next = levels[Math.min(levels.length - 1, i + 1)]
  return levels[i] + (next - levels[i]) * (at - i)
}
export const microphoneLevel = () => microphone ? microphone.read() : 0
