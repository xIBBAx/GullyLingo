import cues from './fare-price-cues.json' with { type: 'json' }
import { measureStudyClip } from './study-audio.js'

const RATE = 22050
const HEADER = 44
const frame = ms => Math.round(ms * RATE / 1000)

// A and B are shuffled. The lesson step always identifies the same recording.
export function farePrice(lang, step) {
  if (typeof lang !== 'string' || !Object.hasOwn(cues, lang) || (step !== 0 && step !== 1)) {
    throw new RangeError('Unknown fare recording')
  }
  return cues[lang][step]
}

// Cut only a verified Street line from readLessonClip. Keep the full WAV intact
// so a replay of the complete offer still includes both sides of the phrase.
export function priceClip(buffer, { from, to }) {
  const { frames } = measureStudyClip(buffer)
  const fadeIn = frame(14), fadeOut = frame(22)
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 ||
      frame(to) > frames || frame(to) - frame(from) < fadeIn + fadeOut) {
    throw new RangeError('Price phrase falls outside the recording or is too short')
  }
  const first = frame(from)
  const count = frame(to) - first
  const bytes = new Uint8Array(HEADER + 2 * count)
  bytes.set(new Uint8Array(buffer, 0, HEADER))
  bytes.set(new Uint8Array(buffer, HEADER + 2 * first, 2 * count), HEADER)
  const view = new DataView(bytes.buffer)
  view.setUint32(4, bytes.length - 8, true)
  view.setUint32(40, 2 * count, true)
  const fade = (index, gain) => {
    const offset = HEADER + 2 * index
    view.setInt16(offset, Math.round(view.getInt16(offset, true) * gain), true)
  }
  for (let i = 0; i < fadeIn; i++) fade(i, i / fadeIn)
  for (let i = 0; i < fadeOut; i++) fade(count - 1 - i, i / fadeOut)
  return bytes.buffer
}
