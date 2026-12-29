import type { ReactNode } from 'react'
import small from '../media/strip-150.webp'
import medium from '../media/strip-300.webp'
import large from '../media/strip-547.webp'
import { FareMeter } from './FareMeter'
import { TeaPairSmall } from './TeaPair'

export type ShelfObject = 'pair' | 'glass' | 'meter' | 'strip'

function Thing({ object, sugar, fare }: { object: ShelfObject; sugar?: number; fare?: number }) {
  if (object === 'pair') return <TeaPairSmall />
  if (object === 'glass') return <TeaPairSmall sugar={[sugar ?? 0]} />
  if (object === 'meter') return <FareMeter fare={fare} />
  return <img className="tablet-strip" src={medium} srcSet={`${small} 150w, ${medium} 300w, ${large} 547w`} sizes="8rem"
    width={547} height={232} alt="" loading="lazy" fetchPriority="low" decoding="async" />
}

/**
 * The edge of the counter, at the foot of every page. Whatever the learner has
 * asked for stands on it in colour. It keeps its place in every state, so an
 * arriving object never moves the lesson above it.
 */
export function Shelf({ object, sugar, fare, title, children, href, id }: {
  object?: ShelfObject; sugar?: number; fare?: number; title?: ReactNode; children?: ReactNode; href?: string; id?: string
}) {
  const inside = <>
    {object && <span className="shelf-thing" key={object}><Thing object={object} sugar={sugar} fare={fare} /></span>}
    <span className="shelf-words">{title && <strong>{title}</strong>}{children && <span>{children}</span>}</span>
  </>
  return href ? <a className="shelf" id={id} href={href} data-clear="14">{inside}</a> : <div className="shelf" id={id} data-clear="14">{inside}</div>
}
