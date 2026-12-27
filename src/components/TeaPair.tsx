import glass from '../media/chai-glass.webp'
import medium from '../media/chai-glass-248.webp'
import small from '../media/chai-glass-132.webp'
import cube from '../media/sugar.webp'

const GLASS_SIZES = '(min-width: 821px) 7vw, 16vw'

/** Small glasses for the shelf. They wait for the street picture and the lesson. */
export function TeaPairSmall({ sugar = [0, 0] }: { sugar?: readonly number[] }) {
  return (
    <span className="tea-pair" aria-hidden="true">
      {sugar.map((cubes, cup) => (
        <span key={cup} className="tea-cup">
          <img src={small} srcSet={small + ' 132w, ' + medium + ' 248w'} sizes="2.7rem"
            width={132} height={192} alt="" loading="lazy" fetchPriority="low" decoding="async" />
          {[0, 1].map(i => i < cubes && <img key={i} className="tea-sugar" src={cube} width={160} height={160} alt="" decoding="async" />)}
        </span>
      ))}
    </span>
  )
}

// Two cutting chais on the learner's side of the counter. A glass leaves when
// the count changes. A sugar cube leaves when the sweetness changes.
export function TeaPair({ sugar, label }: { sugar: readonly number[]; label: string }) {
  return (
    <div className="tea-pair" role="img" aria-label={label}>
      {[0, 1].map(cup => {
        const cubes = sugar[cup]
        return (
          <span key={cup} className="tea-cup" data-gone={cubes === undefined || undefined}>
            <img src={glass} srcSet={medium + ' 248w, ' + glass + ' 496w'} sizes={GLASS_SIZES}
              width={496} height={720} alt="" decoding="async" draggable={false} />
            {[0, 1].map(i => (
              <img key={i} className="tea-sugar" src={cube} width={160} height={160} alt="" decoding="async" draggable={false}
                data-gone={(cubes !== undefined && i >= cubes) || undefined} />
            ))}
          </span>
        )
      })}
    </div>
  )
}
