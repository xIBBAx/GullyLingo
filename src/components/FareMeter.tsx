import small from '../media/meter-96.webp'
import medium from '../media/meter-192.webp'
import large from '../media/meter-420.webp'

// Ravi's own meter, lifted out of the painting. The drums are drawn live, so it
// can show any fare. Each digit is one pen stroke in a 30 by 56 box.
const DIGITS = ['M15 3C5 3 3 14 3 28s2 25 12 25 12-11 12-25S25 3 15 3Z', 'M6 12 16 4v49M6 53h20', 'M4 15C5 6 10 3 15 3c7 0 11 5 11 12 0 11-13 18-22 37h23',
  'M4 9c3-4 7-6 11-6 7 0 11 5 11 11 0 7-5 12-13 12 9 0 14 5 14 13 0 9-6 14-13 14-5 0-9-2-12-6', 'M20 53V4L3 38h24', 'M25 4H7L5 26c3-3 6-4 10-4 8 0 12 6 12 15s-5 16-13 16c-5 0-8-2-11-6',
  'M24 7c-2-3-5-4-8-4C7 3 3 16 3 32c0 14 4 21 12 21s12-6 12-16-5-15-12-15c-6 0-10 4-12 10', 'M3 4h24L11 53', 'M15 26c-7 0-10-5-10-11S9 3 15 3s10 5 10 12-3 11-10 11Zm0 0C7 26 3 31 3 39s5 14 12 14 12-6 12-14-4-13-12-13Z',
  'M6 49c2 3 5 4 8 4 9 0 13-13 13-29 0-14-4-21-12-21S3 9 3 19s5 15 12 15c6 0 10-4 12-10']
const RUPEE = 'M4 5h22M4 17h22M4 5h7c15 0 15 21 0 21H4l17 27'

export function FareMeter({ fare = 0 }: { fare?: number }) {
  const digits = fare ? String(Math.round(fare)).padStart(3, '0') : '0000'
  return (
    <span className="fare-meter" aria-hidden="true">
      <img src={medium} srcSet={`${small} 96w, ${medium} 192w, ${large} 420w`} sizes="5rem" width={420} height={526}
        alt="" loading="lazy" fetchPriority="low" decoding="async" />
      <svg viewBox="0 0 522 654">
        <g transform="matrix(1 .052 0 1 222 212)">
          <path d={RUPEE} />
          {[...digits].map((digit, i) => <path key={i} d={DIGITS[Number(digit)]} transform={`translate(${49 + i * 49 + (fare ? 12 : 0)} 0)`} />)}
          {!fare && <circle cx="140" cy="51" r="3" />}
        </g>
      </svg>
    </span>
  )
}
