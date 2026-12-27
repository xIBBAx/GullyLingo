import waveforms from './media/waveforms.json' with { type: 'json' }
import { fareBreaks } from './internal-pause.js'

const RATE = 22050

/** Ravi's recorded line as bars, with the measured silence inside it. Fractions run from 0 to 1. */
export function fareVoice(lang) {
  if (typeof lang !== 'string' || !Object.hasOwn(fareBreaks, lang)) throw Error('Unknown fare language')
  const { frames, start, end } = fareBreaks[lang]
  const { p: peaks } = waveforms[`auto/${lang}/1/street`]
  const from = start / frames
  const to = end / frames
  return {
    from, to,
    seconds: frames / RATE,
    pauseMs: Math.round((end - start) * 1000 / RATE),
    // A bar belongs to the pause when its middle falls inside the silence.
    bars: peaks.map((height, i) => {
      const at = (i + .5) / peaks.length
      return { at, height, part: at < from ? 'before' : at < to ? 'pause' : 'after' }
    })
  }
}
