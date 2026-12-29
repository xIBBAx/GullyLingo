import marks from '../media/marks.svg?no-inline'

/**
 * Mohan's kettle. "word" spells GULLY LINGO and the Y pours. "gl" is the short
 * form for small places, where the L becomes the spout.
 */
export function Mark({ kind }: { kind: 'word' | 'gl' }) {
  const [width, height] = kind === 'word' ? [681, 748] : [691, 732]
  return <svg className={'mark mark-' + kind} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" fill="currentColor">
    <use href={marks + '#' + kind} width={width} height={height} />
  </svg>
}
