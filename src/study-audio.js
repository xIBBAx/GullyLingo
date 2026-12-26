// The study uses standard, uncompressed mono WAVs. Refuse other containers rather
// than guessing offsets, cropping a word or copying a provider's metadata.
import { analyzeWavBuffer } from './waveform.js'

export const studyPath = id => './practice/study/' + id + '.wav'
export const questionId = (code, run) =>
  code + '-p' + Math.round(run.pace * 100) + '-t' + Math.round(run.pitch * 1000)

const HEADER = 44
const RATE = 22050
const ms = frames => Math.round(frames * 1000 / RATE)
const tag = (view, offset) => view.getUint32(offset, false)

function pcm(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength <= HEADER ||
      buffer.byteLength % 2 || buffer.byteLength > RATE * 2 * 15 + HEADER) {
    throw Error('Invalid study clip size')
  }
  const v = new DataView(buffer)
  if (tag(v, 0) !== 0x52494646 || tag(v, 8) !== 0x57415645 || tag(v, 12) !== 0x666d7420 ||
      v.getUint32(4, true) !== buffer.byteLength - 8 || v.getUint32(16, true) !== 16 ||
      v.getUint16(20, true) !== 1 || v.getUint16(22, true) !== 1 ||
      v.getUint32(24, true) !== RATE || v.getUint32(28, true) !== RATE * 2 ||
      v.getUint16(32, true) !== 2 || v.getUint16(34, true) !== 16 ||
      tag(v, 36) !== 0x64617461 || v.getUint32(40, true) !== buffer.byteLength - HEADER) {
    throw Error('Expected a plain 22,050 Hz mono PCM16 study clip')
  }
  return new DataView(buffer, HEADER)
}

// The −40 dBFS RMS measurement includes internal pauses. For the listening
// comparison, keep 120 ms on both sides of that span. Leave an edge entirely
// alone if it is shorter than 250 ms or has even one peak above −48 dBFS
// in the proposed cut. This is a conservative preview for these synthetic clips.
export function measureStudyClip(buffer) {
  const samples = pcm(buffer)
  const n = samples.byteLength / 2
  const stats = analyzeWavBuffer(buffer)
  const first = Math.round(stats.startFrac * n)
  const last = Math.round(stats.endFrac * n)
  if (last <= first) throw Error('No measurable speech in this clip')
  const hold = Math.round(RATE * 0.12)
  const peak = 32768 * 10 ** (-48 / 20)
  const quiet = (from, to) => {
    for (let i = from; i < to; i++) {
      if (Math.abs(samples.getInt16(i * 2, true)) > peak) return false
    }
    return true
  }
  const start = first >= RATE / 4 && quiet(0, first - hold) ? first - hold : 0
  const end = n - last >= RATE / 4 && quiet(last + hold, n) ? last + hold : n
  return {
    clipMs: stats.clipMs, spanMs: stats.spanMs, paddingMs: stats.paddingMs,
    leadingMs: ms(first), trailingMs: ms(n - last),
    skippedMs: ms(start + n - end), start, end, frames: n
  }
}

// Place the identical, unedited learner response after either version of the
// question. One in-memory file fixes the gap independently of network timing,
// autoplay policy and timer resolution. The two source buffers never change.
export function withReply(prompt, reply, shorten = false) {
  const timing = measureStudyClip(prompt)
  const answer = pcm(reply)
  const start = shorten ? timing.start : 0
  const end = shorten ? timing.end : timing.frames
  const keepBytes = (end - start) * 2
  const output = new Uint8Array(HEADER + keepBytes + answer.byteLength)
  output.set(new Uint8Array(prompt, 0, HEADER))
  output.set(new Uint8Array(prompt, HEADER + start * 2, keepBytes), HEADER)
  output.set(new Uint8Array(reply, HEADER), HEADER + keepBytes)
  const view = new DataView(output.buffer)
  view.setUint32(4, output.byteLength - 8, true)
  view.setUint32(40, output.byteLength - HEADER, true)
  return output.buffer
}
