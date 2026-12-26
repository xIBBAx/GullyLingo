import { useEffect, useRef } from 'react'
import fieldStudy from '../field-study.json'
import { formatPoints, pairedStudy } from '../paired-study.js'
import '../styles/pairs.css'

const samples = {
  saaras: pairedStudy(fieldStudy, 'saaras'),
  dictate: pairedStudy(fieldStudy, 'dictate')
}
export type Selection = { code: string; recognizer: keyof typeof samples }
const label = { saaras: 'Saaras', dictate: 'Dictate' }
export function requestedPair(): Selection | null {
  const params = new URLSearchParams(location.search)
  const [code, recognizer, extra] = params.get('compare')?.split('-') ?? []
  if (extra !== undefined || (recognizer !== 'saaras' && recognizer !== 'dictate')) return null
  // A shared clip takes priority over an unrelated or stale comparison.
  const clip = params.get('listen')
  if (clip && clip !== code + '-native' && clip !== code + '-codemix') return null
  return samples[recognizer]?.rows.some(row => row.code === code) ? { code, recognizer } : null
}

// Both recognisers share one zero and one scale. Allow for future larger gaps.
const extent = Math.max(5, ...Object.values(samples).map(s =>
  s ? Math.ceil(Math.max(Math.abs(s.mean), Math.abs(s.high.without), Math.abs(s.low.without))) : 0))
function GapBar({ name, value }: { name: string; value: number }) {
  const width = Math.abs(value) * 50 / extent
  return (
    <div className="pair-row">
      <div className="pair-readout">
        <span>{name}</span>
        <strong>{formatPoints(value)} points</strong>
      </div>
      <div className="pair-track" aria-hidden="true">
        <span style={{ left: (value < 0 ? 50 - width : 50) + '%', width: width + '%' }} />
      </div>
    </div>
  )
}

interface Props {
  selection: Selection
  onChange: (next: Selection) => void
  onOpen: (take: string) => void
}

export function PairComparison({ selection, onChange, onOpen }: Props) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!requestedPair() || new URLSearchParams(location.search).has('listen')) return
    const frame = requestAnimationFrame(() => {
      title.current?.focus({ preventScroll: true })
      title.current?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  const { recognizer, code } = selection
  const sample = samples[recognizer]
  const row = sample?.rows.find(item => item.code === code)
  if (!sample || !row) return null
  const reversed = Math.sign(sample.mean) * Math.sign(row.without) < 0

  return (
    <figure className="report-chart-col pair-figure" data-picture="" aria-labelledby="codemixChartTitle">
      <h2 id="codemixChartTitle" className="chart-heading" ref={title} tabIndex={-1}>
        <em>{reversed ? 'One pair flips the average' : 'How much does one pair matter?'}</em>
      </h2>
      <p>Each language has two synthetic clips. Prism estimated whether a vendor would understand each transcript on the first try.</p>
      <div className="pair-controls">
        <label>Transcripts
          <select className="pocket-select" value={recognizer}
            onChange={e => onChange({ code, recognizer: e.target.value as Selection['recognizer'] })}>
            <option value="saaras">Saaras</option>
            <option value="dictate">Dictate</option>
          </select>
        </label>
        <label>Leave out
          <select className="pocket-select" value={code}
            onChange={e => onChange({ code: e.target.value, recognizer })}>
            {sample.rows.map(item => <option key={item.code} value={item.code}>{item.language}</option>)}
          </select>
        </label>
      </div>
      <div className="pair-chart" role="status" aria-atomic="true">
        <strong>Mean score gap · mixed minus native</strong>
        <GapBar name={`All ${sample.n} pairs`} value={sample.mean} />
        <GapBar name={`Without ${row.language}`} value={row.without} />
        <div className="pair-axis" aria-hidden="true"><span>−{extent}</span><span>0</span><span>+{extent}</span></div>
        <p>On the {label[recognizer]} transcripts for {row.language}, Prism gave the mixed line {row.mixed.toFixed(1)} and the native-script line {row.native.toFixed(1)}. The gap for this pair was {formatPoints(row.gap)} points.</p>
      </div>
      <div className="pair-links" role="group" aria-label={`Listen to both ${row.language} recordings`}>
        <button type="button" className="btn-ghost-link" onClick={() => onOpen(code + '-native')}>Open native clip</button>
        <button type="button" className="btn-ghost-link" onClick={() => onOpen(code + '-codemix')}>Open mixed clip</button>
      </div>
      <figcaption>Scores run from 0 to 100. No human listeners were tested.</figcaption>
    </figure>
  )
}
