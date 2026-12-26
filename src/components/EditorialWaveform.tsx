import React from 'react'
import waveformsData from '../media/waveforms.json'
import type { DeliveryMode, LangCode, SceneId } from '../types/gullylingo'

interface WaveformEntry {
  c: number // total clip ms
  s: number // active speech span ms
  p: number[] // 36 real measured PCM peak amplitudes [4..99]
}

const WAVEFORMS = waveformsData as Record<string, WaveformEntry>

interface EditorialWaveformProps {
  sceneId: SceneId
  lang: LangCode
  step: number
  mode: DeliveryMode
  progress: number // 0..1 while playing, 0 when idle
  isPlaying: boolean
}

export const EditorialWaveform: React.FC<EditorialWaveformProps> = ({
  sceneId,
  lang,
  step,
  mode,
  progress,
  isPlaying
}) => {
  const key = `${sceneId}/${lang}/${step}/${mode}`
  const entry = WAVEFORMS[key] || WAVEFORMS['chai/hi/0/street']
  const peaks = entry.p
  const barCount = peaks.length

  const svgW = 148
  const svgH = 26
  const gap = svgW / barCount

  return (
    <div className="audio-wave-wrap">
      <svg
        className="editorial-waveform"
        viewBox={`0 0 ${svgW} ${svgH}`}
        width={svgW}
        height={svgH}
        role="img"
        aria-label={`Measured audio waveform (${entry.c} milliseconds total, ${entry.s} milliseconds speech)`}
      >
        {peaks.map((amp, idx) => {
          const frac = idx / barCount
          const active = isPlaying && frac <= progress
          const h = Math.max(2.5, (amp / 100) * (svgH - 3))
          const y = (svgH - h) / 2
          const x = idx * gap + gap * 0.5
          return (
            <line
              key={idx}
              x1={x}
              x2={x}
              y1={y}
              y2={y + h}
              stroke="currentColor"
              strokeOpacity={active ? 1 : 0.62}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          )
        })}
      </svg>
    </div>
  )
}
