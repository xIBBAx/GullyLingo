// Decodes real WAV ArrayBuffer audio samples to measure clip duration, −40 dBFS active speech span,
// trailing silence padding, and draws a clean tactile editorial amplitude waveform on <canvas>.

export function analyzeWavBuffer(arrayBuffer) {
  const view = new DataView(arrayBuffer)
  const str = (off, len) => String.fromCharCode(...new Uint8Array(arrayBuffer, off, len))
  if (arrayBuffer.byteLength < 44 || str(0, 4) !== 'RIFF' || str(8, 4) !== 'WAVE') {
    throw new Error('Expected RIFF/WAVE audio')
  }
  let rate = 22050, dataOffset = 44, dataSize = 0
  for (let i = 12; i + 8 <= arrayBuffer.byteLength;) {
    const tag = str(i, 4)
    const size = view.getUint32(i + 4, true)
    i += 8
    if (tag === 'fmt ' && size >= 16) rate = view.getUint32(i + 4, true)
    if (tag === 'data') { dataOffset = i; dataSize = Math.min(size, arrayBuffer.byteLength - i); break }
    i += size + (size % 2)
  }
  const sampleCount = Math.floor(dataSize / 2)
  const block = Math.max(1, Math.round(rate / 100)) // ~10 ms windows
  const bars = 64
  const step = Math.max(1, Math.floor(sampleCount / bars))
  const peaks = []
  let first = sampleCount, last = 0
  for (let i = 0; i < sampleCount; i += block) {
    const end = Math.min(i + block, sampleCount)
    let sum = 0
    for (let j = i; j < end; j++) {
      const s = view.getInt16(dataOffset + j * 2, true)
      sum += s * s
    }
    if (Math.sqrt(sum / (end - i)) >= 327.68) {
      first = Math.min(first, i)
      last = end
    }
  }
  for (let b = 0; b < bars; b++) {
    const start = b * step
    const end = Math.min(start + step, sampleCount)
    let maxAmp = 0
    for (let j = start; j < end; j++) {
      const a = Math.abs(view.getInt16(dataOffset + j * 2, true)) / 32768
      if (a > maxAmp) maxAmp = a
    }
    peaks.push(maxAmp)
  }
  const ms = n => Math.round((n * 1000) / rate)
  const clipMs = ms(sampleCount)
  const spanMs = ms(Math.max(0, last - first))
  return {
    rateHz: rate,
    clipMs,
    spanMs,
    paddingMs: Math.max(0, clipMs - spanMs),
    startFrac: sampleCount ? first / sampleCount : 0,
    endFrac: sampleCount ? last / sampleCount : 0,
    peaks
  }
}
