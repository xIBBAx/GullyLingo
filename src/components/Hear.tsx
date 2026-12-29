import { Children, cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { Steady } from './Steady'

type Part = ReactElement<{ children?: ReactNode }>
const lengthOf = (node: ReactNode): number => Children.toArray(node).reduce<number>((all, part) =>
  all + (isValidElement(part) ? lengthOf((part as Part).props.children) : String(part).length), 0)

/** Every word by itself, with its place in the line as a share of the line. */
function byWord(node: ReactNode, all: number, said = { at: 0 }): ReactNode {
  return Children.map(node, part => {
    if (isValidElement(part)) return cloneElement(part as Part, undefined, byWord((part as Part).props.children, all, said))
    return typeof part !== 'string' ? part : part.split(/(\s+)/).map((word, i) => {
      const at = said.at / all
      said.at += word.length
      return word.trim() ? <span key={i} style={{ '--at': at.toFixed(3) } as CSSProperties}>{word}</span> : word
    })
  })
}

/**
 * Words that light up as they are said, in reading order, for as long as the
 * recording lasts. Every word can be read before, during and after its turn.
 */
export function Spoken({ on, ms, children }: { on: boolean; ms?: number; children: ReactNode }) {
  if (!on || !ms) return <span className="spoken">{children}</span>
  return <span className="spoken" data-on style={{ '--ms': Math.round(ms) + 'ms' } as CSSProperties}>{byWord(children, lengthOf(children))}</span>
}

/**
 * The inside of every button that makes a sound. Gully Lingo has no speaker, play
 * or pause icons. The words are the control.
 */
export function Hear({ on, play = 'Hear', stop = 'Stop' }: { on: boolean; play?: string; stop?: string }) {
  return <Steady className="hear" show={on ? 1 : 0} of={[play, stop]} />
}
