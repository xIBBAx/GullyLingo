import { measureStudyClip } from './study-audio.js'

const RATE = 22050
const BLOCK = 221
const HEADER = 44
const CUT = Math.round(350 * RATE / 1000)

// Longest uninterrupted digital zero run, with whole active windows on each
// side. Count cumulative activity, never part of a run or a partial last block.
export function measureInternalPause(buffer, guard = 20) {
  if (!Number.isSafeInteger(guard) || guard < 1) throw Error('Invalid activity guard')
  const { frames } = measureStudyClip(buffer) // Validates mono 22,050 Hz PCM16.
  const data = new DataView(buffer, HEADER)
  const sample = i => data.getInt16(i * 2, true)
  const active = []
  for (let i = 0; i + BLOCK <= frames; i += BLOCK) {
    let energy = 0
    for (let j = i; j < i + BLOCK; j++) energy += sample(j) ** 2
    if (energy >= BLOCK * 327.68 ** 2) active.push(i) // −40 dBFS RMS
  }
  if (active.length < 2 * guard) return null

  const first = active[guard - 1] + BLOCK
  const last = active.at(-guard)
  let best = null
  for (let i = first; i < last; i++) {
    if (sample(i) !== 0 || sample(i - 1) === 0) continue
    const start = i
    while (i < frames && sample(i) === 0) i++
    if (i > last || i - start <= (best?.frames ?? 0)) continue
    best = { start, end: i, frames: i - start, ms: Math.round((i - start) * 1e6 / RATE) / 1000 }
  }
  return best
}

function excerpt(source, from, until) {
  const size = (until - from) * 2
  const bytes = new Uint8Array(HEADER + size)
  bytes.set(new Uint8Array(source, 0, HEADER))
  bytes.set(new Uint8Array(source, HEADER + from * 2, size), HEADER)
  const view = new DataView(bytes.buffer)
  view.setUint32(4, bytes.length - 8, true)
  view.setUint32(40, size, true)
  return bytes.buffer
}

// End the excerpt on a zero. Keep 100 ms of original silence before the clause.
function excerpts(buffer, run) {
  const cutFrame = Math.min(run.start + CUT, run.end)
  const clauseStart = run.end - RATE / 10
  return {
    run, cutFrame, clauseStart,
    preview: excerpt(buffer, 0, cutFrame),
    clause: excerpt(buffer, clauseStart, (buffer.byteLength - HEADER) / 2)
  }
}

// A hypothetical silence stop is only possible after the full 350 ms.
export function previewInternalPause(buffer) {
  const run = measureInternalPause(buffer)
  return run && run.frames >= CUT ? excerpts(buffer, run) : null
}

// auto-<lang>-1-line-street.wav. Whole source length and zero run [start, end).
export const fareBreaks = {
  hi: { frames: 69383, start: 19997, end: 31274 },
  mr: { frames: 72470, start: 24398, end: 34515 },
  ta: { frames: 71109, start: 28642, end: 34433 },
  kn: { frames: 65957, start: 24132, end: 28001 },
  te: { frames: 74164, start: 24863, end: 28054 },
  ml: { frames: 79257, start: 24460, end: 34071 },
  bn: { frames: 64030, start: 22180, end: 30654 },
  gu: { frames: 65690, start: 23029, end: 28076 },
  pa: { frames: 60132, start: 19027, end: 24603 },
  od: { frames: 80951, start: 22813, end: 30669 }
}

// Verify the file digest with matchesLessonClip before calling. These shape
// checks guard against a stale split or language mix-up, not sample changes.
export function fareClips(buffer, lang) {
  if (typeof lang !== 'string' || !Object.hasOwn(fareBreaks, lang)) throw Error('Unknown fare language')
  const { frames, start, end } = fareBreaks[lang]
  const run = measureInternalPause(buffer)
  if (buffer.byteLength !== HEADER + 2 * frames || run?.start !== start || run.end !== end || run.frames < RATE / 10) {
    throw Error('Fare recording does not match the measured pause')
  }
  return excerpts(buffer, run)
}
