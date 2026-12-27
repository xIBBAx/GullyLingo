import { useEffect, useRef } from 'react'
import { Pen } from './Pen'
import { microphoneLevel } from '../voice-level.js'

/** The voice mark. While you speak, its five strokes move with your own voice. */
export function LiveVoice({ on }: { on: boolean }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const strokes = [...box.current?.querySelectorAll('path') ?? []]
    if (!on || !strokes.length) return
    // Each stroke remembers a slightly older moment, so a word travels across.
    const past = new Array(strokes.length * 3).fill(0)
    let frame = requestAnimationFrame(function move() {
      past.unshift(microphoneLevel())
      past.pop()
      strokes.forEach((stroke, i) => { stroke.style.scale = '1 ' + (.45 + 1.15 * past[Math.abs(i - 2) * 3]).toFixed(3) })
      frame = requestAnimationFrame(move)
    })
    return () => {
      cancelAnimationFrame(frame)
      for (const stroke of strokes) stroke.style.removeProperty('scale')
    }
  }, [on])
  return <span className="live-voice" ref={box}><Pen mark="voice" /></span>
}
