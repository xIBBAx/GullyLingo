// One continuous mono PCM16 stream at 22,050 Hz. Sample positions count consumed
// frames, with zero at playback start. No file length or future audio is needed.
export const RATE = 22050
export const BLOCK = 221

export function activityMeter(onBlock, db = -40) {
  if (!Number.isFinite(db) || db >= 0 || db < -120) throw Error('Invalid RMS threshold')
  const floor = BLOCK * 32768 ** 2 * 10 ** (db / 10)
  let size = 0, energy = 0
  return sample => {
    if (!Number.isInteger(sample) || sample < -32768 || sample > 32767) throw Error('Expected signed PCM16')
    energy += sample * sample
    if (++size !== BLOCK) return
    onBlock(energy >= floor)
    size = energy = 0
  }
}

// Run once on a DIFFERENT recording of the scripted line. Input excludes WAV headers.
// Exclude the partial final block, just as in a continuous audio stream.
export function referenceActivity(samples, db = -40) {
  let count = 0
  const input = activityMeter(active => { if (active) count++ }, db)
  for (const sample of samples) input(sample)
  if (!count) throw Error('No usable reference activity')
  return count
}

export function blockGate({ wait, minimum = 1, reference = 0, percent = 0 }) {
  if (![wait, minimum, reference, percent].every(Number.isSafeInteger) ||
      wait < 1 || minimum < 0 || reference < 0 || percent < 0 || percent > 100 ||
      (percent > 0 && !reference)) throw Error('Invalid cue configuration')
  const required = Math.max(1, minimum, Math.ceil(reference * percent / 100))
  let elapsed = 0, seen = 0, quiet = 0, first = null
  return active => {
    elapsed += BLOCK
    if (first !== null) return first
    if (active) { seen++; quiet = 0 }
    else if (seen >= required && ++quiet >= wait) first = elapsed
    return first
  }
}

// Feed the player's existing decoded, signed samples in order, one chunk at
// a time. A null result means wait. No padding, edits, replay or generated audio.
// Construct a new instance on cancellation or before a different utterance.
export function createCue(settings, db = -40) {
  const observe = blockGate(settings)
  let cue = null
  const input = activityMeter(active => { cue = observe(active) }, db)
  return samples => {
    if (cue !== null) return cue
    for (const sample of samples) {
      input(sample)
      if (cue !== null) break
    }
    return cue
  }
}
