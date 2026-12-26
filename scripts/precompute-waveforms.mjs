// Pre-computes compact, genuine PCM amplitude envelopes (36 bars) and measured
// -40 dBFS active-speech spans from the verified release WAV files in .private/release-audio/.
// Lets the editorial dock display real audio waveforms immediately with ZERO upfront WAV fetches.
import fs from 'node:fs'
import path from 'node:path'
import { languages } from '../src/languages.js'
import { SCENE_IDS } from '../src/scenes.js'
import { analyzeWavBuffer } from '../src/waveform.js'

const AUDIO_DIR = path.resolve('.private/release-audio')
const OUT_FILE = path.resolve('src/media/waveforms.json')

const BARS = 36
const out = {}
let count = 0

function downsamplePeaks(peaks, targetBars) {
  const res = []
  for (let i = 0; i < targetBars; i++) {
    const start = Math.floor((i * peaks.length) / targetBars)
    const end = Math.max(start + 1, Math.floor(((i + 1) * peaks.length) / targetBars))
    let maxVal = 0
    for (let j = start; j < end; j++) {
      if (peaks[j] > maxVal) maxVal = peaks[j]
    }
    res.push(Math.max(4, Math.min(99, Math.round(maxVal * 100))))
  }
  return res
}

for (const sceneId of SCENE_IDS) {
  for (const lang of Object.keys(languages)) {
    for (let step = 0; step < 3; step++) {
      for (const mode of ['clear', 'street']) {
        const filename = sceneId === 'chai'
          ? `${lang}-${step}-line-${mode}.wav`
          : `${sceneId}-${lang}-${step}-line-${mode}.wav`
        const fullPath = path.join(AUDIO_DIR, filename)
        if (!fs.existsSync(fullPath)) {
          throw new Error(`Missing verified audio clip: ${fullPath}`)
        }
        const buf = fs.readFileSync(fullPath)
        const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
        const analysis = analyzeWavBuffer(ab)
        const key = `${sceneId}/${lang}/${step}/${mode}`
        out[key] = {
          c: analysis.clipMs,
          s: analysis.spanMs,
          p: downsamplePeaks(analysis.peaks, BARS)
        }
        count++
      }
    }
  }
}

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
fs.writeFileSync(OUT_FILE, JSON.stringify(out))
const kb = (fs.statSync(OUT_FILE).size / 1024).toFixed(1)
console.log(`Precomputed genuine PCM waveforms for ${count} clips -> src/media/waveforms.json (${kb} KB)`)
