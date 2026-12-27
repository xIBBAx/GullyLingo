// Local decoded samples only. The decoder owns the input channels. The caller
// drops its Blob and clears the returned WAV after playback or cancellation.
const RATE = 22050, BLOCK = 221, KEEP = 12 * BLOCK
const PEAK_LIMIT = 10 ** (0.5 / 20) // +0.5 dBFS, only for isolated decoder excursions

/** @typedef {'format'|'duration'|'quiet'|'edge'|'uncertain'|'clipped'|'cancellation'|'overload'} ReplyFailure */
/** @param {ReplyFailure} reason @returns {{ok:false, reason:ReplyFailure}} */
const fail = reason => ({ ok: false, reason })

// Only discard margins below both the peak and per-window RMS limits.
function quiet(pcm, from, until) {
  for (let i = from; i < until; i += BLOCK) {
    const stop = Math.min(i + BLOCK, until)
    let power = 0
    for (let j = i; j < stop; j++) {
      if (Math.abs(pcm[j]) > 32768 * 10 ** (-42 / 20)) return false
      power += pcm[j] ** 2
    }
    if (power > (stop - i) * 32768 ** 2 * 10 ** -5.5) return false
  }
  return true
}

function encode(pcm) {
  const bytes = new ArrayBuffer(44 + 2 * pcm.length)
  const view = new DataView(bytes)
  const word = (at, x) => view.setUint32(at, x, true)
  const short = (at, x) => view.setUint16(at, x, true)
  view.setUint32(0, 0x52494646) // RIFF
  word(4, bytes.byteLength - 8)
  view.setUint32(8, 0x57415645) // WAVE
  view.setUint32(12, 0x666d7420) // fmt
  word(16, 16); short(20, 1); short(22, 1)
  word(24, RATE); word(28, RATE * 2); short(32, 2); short(34, 16)
  view.setUint32(36, 0x64617461) // data
  word(40, bytes.byteLength - 44)
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + 2 * i, pcm[i], true)
  return bytes
}

function ready(bytes, onset, activeEnd, peaks, gain, removedStart, removedEnd) {
  let disposed = false
  return Object.freeze({ ok: true, bytes, onset, activeEnd, peaks, gain, removedStart, removedEnd,
    get disposed() { return disposed },
    dispose() { new Uint8Array(bytes).fill(0); disposed = true }
  })
}

/**
 * The onset is an energy measurement, not a claim that the sound is speech.
 * @param {Float32Array[]} channels
 * @param {number} rate
 * @returns {{ok:false, reason:ReplyFailure}|{ok:true, bytes:ArrayBuffer, onset:number, activeEnd:number, peaks:number, gain:number, removedStart:number, removedEnd:number, readonly disposed:boolean, dispose:()=>void}}
 */
export function prepareReply(channels, rate) {
  if (rate !== RATE || !Array.isArray(channels) || ![1, 2].includes(channels.length)) return fail('format')
  const n = channels[0]?.length
  for (const c of channels) if (!(c instanceof Float32Array) || c.length !== n) return fail('format')
  if (n < RATE / 4 || n > 8.25 * RATE) return fail('duration') // allow encoder padding
  const pcm = new Int16Array(n)
  try {
    let input = 0, output = 0, peaks = 0, peak = 0
    for (const channel of channels) {
      let rail = 0
      for (let i = 0; i < n; i++) {
        const sample = channel[i]
        if (!Number.isFinite(sample)) return fail('format')
        peak = Math.max(peak, Math.abs(sample))
        if (peak > PEAK_LIMIT) return fail('overload')
        if (Math.abs(sample) >= .999) {
          peaks++
          if (++rail >= 3) return fail('clipped')
        } else rail = 0
        input += sample * sample / channels.length
      }
    }
    if (peaks > Math.max(8, n * channels.length / 10000)) return fail('clipped')

    // A decoded float can overshoot full scale. Attenuate the entire take
    // once before quantisation, never boost or clip individual peaks.
    const gain = peak > 1 ? .999 / peak : 1
    for (let i = 0; i < n; i++) {
      const value = channels.length === 1 ? channels[0][i] : (channels[0][i] + channels[1][i]) / 2
      output += value * value
      pcm[i] = Math.min(32767, Math.round(value * gain * 32768))
    }
    if (output < input / 16) return fail('cancellation')

    // Match renderTurn's -40 dBFS windows. A highly level-dependent onset or
    // an isolated click is too ambiguous for automatic alignment.
    let soft = -1, strong = -1, first = -1, end = 0, count = 0, initial = 0
    for (let i = 0; i < n; i += BLOCK) {
      const stop = Math.min(i + BLOCK, n)
      let power = 0
      for (let j = i; j < stop; j++) power += pcm[j] ** 2
      const level = power / ((stop - i) * 32768 ** 2)
      if (soft < 0 && level >= 1e-5) soft = i // -50 dBFS
      if (strong < 0 && level >= 10 ** -3.4) strong = i // -34 dBFS
      if (level < 1e-4) continue
      if (first < 0) first = i
      end = stop
      count++
      if (i - first < 10 * BLOCK) initial++
    }
    if (count < 12 || strong < 0) return fail('quiet')
    if (first === 0 || end === n) return fail('edge')
    if (end - first > 8 * RATE) return fail('duration')
    if (strong - soft > 8 * BLOCK || initial < 3) return fail('uncertain')
    // Drop only whole leading blocks to preserve the mixer's analysis grid.
    const start = first >= RATE / 4 ? first - KEEP : 0
    if (!quiet(pcm, 0, start)) return fail('uncertain')
    const until = n - end >= RATE / 4 && quiet(pcm, end + KEEP, n) ? end + KEEP : n
    return ready(encode(pcm.subarray(start, until)), first - start, end - start, peaks, gain, start, n - until)
  } finally {
    pcm.fill(0)
  }
}
