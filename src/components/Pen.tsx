import { useId } from 'react'
import marks from '../pen-marks.json'

export type PenMark = keyof typeof marks

/**
 * One pen draws every mark in Gully Lingo. The strokes come from
 * scripts/draw-pen.py. With `draw`, a mark is written on as you watch. With
 * `stretch`, it is as wide as whatever it crosses out.
 */
export function Pen({ mark, draw = false, stretch = false }: { mark: PenMark; draw?: boolean; stretch?: boolean }) {
  const id = 'pen' + useId().replace(/\W/g, '')
  const { ink, way, width } = marks[mark]
  const strokes = ink.map((d, i) => <path key={i} d={d} />)
  return (
    <svg className="pen" data-mark={mark} viewBox="0 0 100 100" preserveAspectRatio={stretch ? 'none' : undefined} aria-hidden="true" fill="currentColor">
      {draw ? <>
        <mask id={id} maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120">
          {way.map((d, i) => <path key={i} className="pen-way" d={d} pathLength={1} fill="none" stroke="white"
            strokeWidth={width * 1.7} strokeLinecap="round" strokeLinejoin="round" />)}
        </mask>
        <g mask={`url(#${id})`}>{strokes}</g>
      </> : strokes}
    </svg>
  )
}
