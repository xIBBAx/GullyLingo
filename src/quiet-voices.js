import { fareLines } from './fare-round.js'
import { fareVoice } from './voice-line.js'

const RATE = 22050

// Mohan's saved Hindi question from the field study. He has finished, but the
// file keeps going. Quiet starts after the last window above −40 dBFS.
export const MOHAN = {
  id: 'hi-p100-t65', frames: 52431, quiet: 22321,
  bars: [20, 47, 47, 46, 22, 36, 8, 65, 92, 80, 54, 23, 11, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]
}

// Five of Ravi's ten recordings leave a pause long enough to be mistaken for an
// ending. In the other languages this listening question uses his Hindi line.
export const quietLanguage = lang => fareLines(lang).reaches350 ? lang : 'hi'

/** Two voices on one time scale. One is done. The other has a price to add. */
export function quietPair(lang) {
  const spoken = quietLanguage(lang)
  const ravi = fareVoice(spoken)
  const from = MOHAN.quiet / MOHAN.frames
  return {
    lang: spoken,
    seconds: ravi.seconds,
    ravi,
    mohan: {
      from, to: 1,
      seconds: MOHAN.frames / RATE,
      pauseMs: Math.round((MOHAN.frames - MOHAN.quiet) * 1000 / RATE),
      bars: MOHAN.bars.map((height, i) => {
        const at = (i + .5) / MOHAN.bars.length
        return { at, height, part: at < from ? 'before' : 'pause' }
      })
    }
  }
}
