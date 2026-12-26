import { useEffect, useRef, useState } from 'react'
import readings from '../reversed-pair.json'
import { getSceneRows } from '../scenes.js'
import { reverseVoices } from '../reverse-voices.js'
import { readRecording, useStudyPlayback, type StopWatch } from './useStudyPlayback'

const { rateHz, sources, directions } = readings
const files = ['pa', 'od'] as const
const roman = { pa: getSceneRows('chai', 'pa')[0].phonetic, od: getSceneRows('chai', 'od')[0].phonetic }
const ms = (n: number) => Math.round(n).toLocaleString('en-IN') + ' ms'
const length = (n: number) => (n / rateHz).toFixed(2) + ' s'
const total = Math.max(directions['od-pa'].aligned.frames, directions['pa-od'].raw.frames)
const percent = (frames: number) => (frames * 100 / total) + '%'
type PairSet = Awaited<ReturnType<typeof reverseVoices>>
type Version = 'raw' | 'aligned'

export function ReverseVoices({ watch }: { watch: StopWatch }) {
  const [reversed, setReversed] = useState(() => new URLSearchParams(location.search).get('order') === 'od-pa')
  const audio = useStudyPlayback<Version>(watch)
  const problem = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (audio.failed && problem.current?.closest('.exchange-cut')?.contains(document.activeElement)) {
      problem.current.scrollIntoView({ block: 'nearest' })
    }
  }, [audio.failed])
  const cached = useRef<PairSet | null>(null)
  const id = reversed ? 'od-pa' : 'pa-od'
  const first = reversed ? 'od' : 'pa'
  const second = reversed ? 'pa' : 'od'
  const measured = directions[id]
  const before = sources[first]
  const after = sources[second]
  const secondLength = after.activeEndFrame - after.activeStartFrame
  const city = reversed ? 'amritsar' : 'bhubaneswar'

  function play(version: Version) {
    return audio.play(version, version === 'raw' ? 'the original gap' : 'the practice gap', async signal => {
      if (!cached.current) {
        const [pa, od] = await Promise.all(files.map(code => readRecording('./' + sources[code].file, signal)))
        signal.throwIfAborted()
        const verified = await reverseVoices(pa, od)
        signal.throwIfAborted()
        cached.current = verified
      }
      return { bytes: cached.current[id][version] }
    })
  }

  return <section className="exchange-note" aria-labelledby="languageOrder">
    <div>
      <div className="exchange-heading">
        <h2 id="languageOrder" aria-live="polite">{before.language} to {after.language}</h2>
        <button type="button" className="text-tool" onClick={() => {
          audio.stop()
          const url = new URL(location.href)
          if (reversed) url.searchParams.delete('order')
          else url.searchParams.set('order', 'od-pa')
          history.replaceState(history.state, '', url)
          setReversed(!reversed)
        }}>Swap order</button>
      </div>
      <p>Play the original, then swap the voices. The break between the green bars is the wait.</p>
      {(['raw', 'aligned'] as const).map(version => {
        const m = measured[version]
        const original = version === 'raw'
        return <div className="exchange-cut" key={version}>
          <div className="exchange-take">
            <button type="button" className={original ? 'btn-primary-arch' : 'btn-secondary-arch'} onClick={() => play(version)}>
              {audio.active === version ? 'Stop' : 'Play'} {original ? 'original' : 'practice'}
            </button>
            <span><strong>{ms(m.gapMs)}</strong> gap · {length(m.frames)} total</span>
          </div>
          {audio.failed === version && <p ref={problem} role="alert">{audio.message}</p>}
          <div className="exchange-bar" aria-hidden="true">
            <i style={{ left: percent(before.activeStartFrame), width: percent(m.firstEndFrame - before.activeStartFrame) }} />
            <i style={{ left: percent(m.secondStartFrame), width: percent(secondLength) }} />
          </div>
        </div>
      })}
      <p className="visually-hidden" role="status">{!audio.failed && audio.message}</p>
    </div>
    <div>
      <h2 className="exchange-size" aria-live="polite">{ms(measured.raw.gapMs)} between voices</h2>
      <ol className="exchange-voices">
        {([first, second] as const).map(code => {
          const tag = code === 'od' ? 'or' : 'pa'
          return <li key={code}>
            <strong>{sources[code].language}</strong>
            <div>
              <p lang={tag}>{sources[code].text}</p>
              <p lang={tag + '-Latn'}>{roman[code]}</p>
            </div>
          </li>
        })}
      </ol>
      <p>The two original gaps are {ms(directions['pa-od'].raw.gapMs)} and {ms(directions['od-pa'].raw.gapMs)}.
        Pocket leaves {readings.requestedMs} ms either way for this pair.</p>
      <a className="text-tool" href={'?scene=pocket&city=' + city + '&practice=reply&hints=' + first + '&gap=350'}>Try {before.language} to {after.language} in Pocket</a>
    </div>
    <details>
      <summary>Where does the extra time come from?</summary>
      <p>In a straight join, the quiet end of the first file meets the quiet start of the next.
        The first contributes {ms((before.frames - before.activeEndFrame) * 1000 / rateHz)} here.
        The next contributes {ms(after.activeStartFrame * 1000 / rateHz)}. We add the samples before rounding.</p>
      <p>To reach the practice gap, the mixer {measured.removedZeroFrames
        ? 'removes ' + measured.removedZeroFrames.toLocaleString('en-IN') + ' zero samples'
        : 'adds ' + measured.insertedZeroFrames.toLocaleString('en-IN') + ' zero samples'} at this join.
        Speech stays at its recorded speed.</p>
      <p>The timing check uses 221-sample blocks at 22,050 Hz and a −40 dBFS threshold. The speech boundaries are estimates.
        These two lesson recordings are separate from the 44 study clips. They show why playback order matters for this request. They cannot tell us which timing people prefer.</p>
      <p>Of 540 bilingual pairs, 18 had a gap longer than 350 ms. Nine started with this Punjabi request.
        The other nine ended with a single Telugu recording asking for less sugar.</p>
      <div className="exchange-links">
        {files.map(code => <a key={code} href={'./' + sources[code].file} download>{sources[code].language} WAV</a>)}
        <a href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/VOICE_ORDER.md">Reproduce the check</a>
      </div>
    </details>
  </section>
}
