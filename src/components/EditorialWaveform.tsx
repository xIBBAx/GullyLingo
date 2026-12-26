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
  onTogglePlay: () => void
  playLabel: string
}

export const EditorialWaveform: React.FC<EditorialWaveformProps> = ({
  sceneId,
  lang,
  step,
  mode,
  progress,
  isPlaying,
  onTogglePlay,
  playLabel
}) => {
  const key = `${sceneId}/${lang}/${step}/${mode}`
  const entry = WAVEFORMS[key] || WAVEFORMS['chai/hi/0/street']
  const peaks = entry.p
  const barCount = peaks.length

  // Fine-line vertical hairlines matching the authoritative editorial mockup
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
              stroke={active ? 'var(--forest)' : 'var(--ink-muted)'}
              strokeOpacity={active ? 1 : 0.78}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          )
        })}
      </svg>

      <button
        type="button"
        id="play"
        className={`wave-play-btn ${isPlaying ? 'is-playing' : ''}`}
        onClick={onTogglePlay}
        aria-label={isPlaying ? 'Stop listening' : playLabel}
      >
        {isPlaying ? (
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
            <rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
            <path d="M8 5.2L19 12 8 18.8z" fill="currentColor" />
          </svg>
        )}
      </button>
    </div>
  )
}
