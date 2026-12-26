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
    skippedMs: ms(start + n - end), start, end, frames: n,
    activeStart: first, activeEnd: last
  }
}

// The two speakers share one audio timeline. No network wait, decoding delay
// or JavaScript timer sits between them. ArrayBuffer initialises the gap to zero.
function join(prompt, reply, from, until, replyFrom, silence) {
  const keepBytes = (until - from) * 2
  const offset = HEADER + keepBytes + silence * 2
  const tail = new Uint8Array(reply, HEADER + replyFrom * 2)
  const output = new Uint8Array(offset + tail.byteLength)
  output.set(new Uint8Array(prompt, 0, HEADER))
  output.set(new Uint8Array(prompt, HEADER + from * 2, keepBytes), HEADER)
  output.set(tail, offset)
  const view = new DataView(output.buffer)
  view.setUint32(4, output.byteLength - 8, true)
  view.setUint32(40, output.byteLength - HEADER, true)
  return output.buffer
}

// The field report deliberately leaves the learner's original response untouched.
export function withReply(prompt, reply, shorten = false) {
  const t = measureStudyClip(prompt)
  pcm(reply)
  return join(prompt, reply, shorten ? t.start : 0, shorten ? t.end : t.frames, 0, 0)
}

// For a Pocket exercise the learner chooses time between the two active spans.
// Keep the outer edges. Remove only as much of the two verified quiet inner
// edges as necessary. If the safe minimum exceeds the request, keep it intact.
// The cue times describe this actual buffer, even when a cut was refused.
export function practiceExchange(prompt, reply, pauseMs) {
  if (![350, 2000, 5000].includes(pauseMs)) throw Error('Unknown practice pause')
  const q = measureStudyClip(prompt)
  const a = measureStudyClip(reply)
  const recorded = q.frames - q.activeEnd + a.activeStart
  const requested = Math.round(RATE * pauseMs / 1000)
  const extra = Math.max(0, recorded - requested)
  const trimEnd = Math.min(q.frames - q.end, extra)
  const trimStart = Math.min(a.start, extra - trimEnd)
  const insert = Math.max(0, requested - recorded)
  const gap = recorded - trimEnd - trimStart + insert
  return {
    audio: join(prompt, reply, 0, q.frames - trimEnd, trimStart, insert),
    recordedMs: ms(recorded), gapMs: ms(gap),
    questionEnd: q.activeEnd / RATE, replyAt: (q.activeEnd + gap) / RATE,
    trimEnd, trimStart, insert
  }
}
