import type { CSSProperties, ReactNode } from 'react'
import { Steady } from './Steady'

/**
 * Words that light up as they are said. The light runs through the line in
 * reading order, across line breaks, for as long as the recording lasts.
 */
export function Spoken({ on, ms, children }: { on: boolean; ms?: number; children: ReactNode }) {
  return <span className="spoken" data-on={(on && Boolean(ms)) || undefined}
    style={ms ? { '--ms': Math.round(ms) + 'ms' } as CSSProperties : undefined}>{children}</span>
}

/**
 * The inside of every button that makes a sound. Gully Lingo has no speaker, play
 * or pause icons. The words are the control.
 */
export function Hear({ on, play = 'Hear', stop = 'Stop' }: { on: boolean; play?: string; stop?: string }) {
  return <Steady className="hear" show={on ? 1 : 0} of={[play, stop]} />
}
