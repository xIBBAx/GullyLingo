import { fareBreaks, measureInternalPause } from './internal-pause.js'
import { measureStudyClip } from './study-audio.js'

const RATE = 22050
const HEADER = 44
const afterFare = Math.round(350 * RATE / 1000)

// These helpers only accept the same plain mono PCM as the Pocket mixer.
// The caller also verifies each file against the published lesson digest.
function emptyTrack(source, frames) {
  const bytes = new ArrayBuffer(HEADER + frames * 2)
  new Uint8Array(bytes, 0, HEADER).set(new Uint8Array(source, 0, HEADER))
  const view = new DataView(bytes)
  view.setUint32(4, bytes.byteLength - 8, true)
  view.setUint32(40, frames * 2, true)
  return bytes
}

function boundaries(driver, lang) {
  const clip = measureStudyClip(driver)
  const pause = measureInternalPause(driver)
  const expected = Object.hasOwn(fareBreaks, lang) && fareBreaks[lang]
  if (!expected || !pause || clip.frames !== expected.frames || pause.start !== expected.start ||
      pause.end !== expected.end || clip.activeEnd <= pause.end) {
    throw Error('The recording does not match this fare')
  }
  return {
    pauseStart: pause.start, resume: pause.end, end: clip.activeEnd,
    sourceFrames: clip.frames,
    length: Math.max(clip.frames, clip.activeEnd + 2 * RATE)
  }
}

// Preserve the full recording, then leave room to mark a natural response.
// Once this buffer ends, learners can still choose the untimed second turn.
export function listeningTurn(driver, lang) {
  const timing = boundaries(driver, lang)
  const bytes = emptyTrack(driver, timing.length)
  new Uint8Array(bytes, HEADER).set(new Uint8Array(driver, HEADER))
  return { bytes, timing }
}

export function markTurn(timing, seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) throw Error('Invalid playback position')
  const frame = Math.round(seconds * RATE)
  if (frame > timing.length) throw Error('Position outside the recording')
  const delta = frame - timing.end
  const phase = frame < timing.resume ? 'opening'
    : Math.abs(delta) <= Math.round(.12 * RATE) ? 'edge'
      : delta < 0 ? 'price' : 'after'
  return { frame, phase, offsetMs: Math.round(delta * 1000 / RATE) || 0 }
}

// Align the example's first measured active frame to the learner's mark.
// Keep the leading samples even on a very early tap by shifting both tracks
// forward. Each input is at half gain throughout, including solo passages.
export function renderTurn(driver, reply, lang, mark) {
  const timing = boundaries(driver, lang)
  const answer = measureStudyClip(reply)
  const target = mark === 'pause' ? Math.round((timing.pauseStart + timing.resume) / 2)
    : mark === 'after' ? timing.end + afterFare : mark
  if (!Number.isSafeInteger(target) || target < 0 || target > timing.length) {
    throw Error('Invalid turn position')
  }
  const driverStart = Math.max(0, answer.activeStart - target)
  const replyStart = driverStart + target - answer.activeStart
  const original = new DataView(driver, HEADER)
  const response = new DataView(reply, HEADER)
  const frames = Math.max(driverStart + original.byteLength / 2, replyStart + answer.frames)
  const bytes = emptyTrack(driver, frames)
  const mix = new DataView(bytes, HEADER)
  const sample = (pcm, index) => index >= 0 && index * 2 < pcm.byteLength ? pcm.getInt16(index * 2, true) : 0
  for (let i = 0; i < frames; i++) {
    const sum = sample(original, i - driverStart) + sample(response, i - replyStart)
    mix.setInt16(i * 2, Math.trunc(sum / 2), true)
  }
  return { bytes, driverStart, replyStart, questionEnd: driverStart + timing.end, replyAt: driverStart + target }
}

export const turnSeconds = frames => frames / RATE

// A quiet tail can outlast the measured voice. A mark can end the padded
// response window, but must never discard the last samples of the original.
export const heardFullTurn = (timing, seconds) => seconds >= turnSeconds(timing.sourceFrames)

// A single play gesture works even when the browser blocks a second
// programmatic play. Use the same samples and the same gain in both takes.
export function compareTurns(driver, reply, lang) {
  const first = renderTurn(driver, reply, lang, 'pause')
  const second = renderTurn(driver, reply, lang, 'after')
  const firstFrames = (first.bytes.byteLength - HEADER) / 2
  const secondFrames = (second.bytes.byteLength - HEADER) / 2
  const next = firstFrames + RATE
  const bytes = emptyTrack(driver, next + secondFrames)
  new Uint8Array(bytes, HEADER).set(new Uint8Array(first.bytes, HEADER))
  new Uint8Array(bytes, HEADER + next * 2).set(new Uint8Array(second.bytes, HEADER))
  return {
    bytes,
    firstEnd: turnSeconds(first.questionEnd),
    next: turnSeconds(next),
    secondEnd: turnSeconds(next + second.questionEnd)
  }
}
