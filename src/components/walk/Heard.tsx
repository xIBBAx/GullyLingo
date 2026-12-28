import { useState, type CSSProperties } from 'react'
import { Hear } from '../Hear'
import { Pen } from '../Pen'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { readRecording, useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import study from '../../one-or-twenty-one.json'
import glass from '../../media/chai-glass.webp'

const takes = (line: string) => study.takes.filter(take => take.line === line)
const wrong = (line: string) => takes(line).filter(take => take.saaras.includes('21')).length
// The first glass stands in the middle of the front row. The rest crowd in around it.
const PLACES = [17, 16, 18, 15, 19, 10, 14, 20, 9, 11, 8, 12, 3, 7, 13, 2, 4, 1, 5, 0, 6]
export const teaCount = { asked: wrong('just'), of: takes('just').length, fixed: wrong('only') }

type Clip = 'one' | 'bas'
type Moment = 'ask' | 'wrong' | 'right'

/** We asked for one tea in Punjabi. This is what turned up, and you can send it back. */
export function Heard({ watch }: { watch: StopWatch }) {
  const [moment, setMoment] = useState<Moment>('ask')
  const [back, setBack] = useState<readonly number[]>([])
  const audio = useStudyPlayback<Clip>(watch, 'This recording is unavailable. Reconnect and try again.')
  const say = (clip: Clip, then: Moment) => void audio.play(clip, clip === 'one' ? 'the order' : 'the safer order', async signal => ({
    bytes: await readRecording(`./practice/heard-${clip}.wav`, signal), onEnd() { setMoment(then); setBack([]) }
  }))
  const at = moment === 'ask' ? 0 : moment === 'wrong' ? 1 : 2
  const came = moment === 'wrong' ? 21 : 1
  const left = came - back.length
  const here = (i: number) => i < came && !back.includes(i)
  const sendBack = (i: number) => { if (left > 1 && here(i)) setBack(old => [...old, i]) }

  return (
    <Stop id="heard" scene="lab" title="We asked for one tea">
      <div className="heard" data-moment={moment}>
        <div className="slip heard-words">
          <Steady as="div" show={at} of={[
            <p key="a" className="spoken-line" lang="pa-Latn">Ikk hi deo ji</p>,
            <p key="b" className="spoken-line" lang="pa-Latn">Ikk hi, <span>ikki</span></p>,
            <p key="c" className="spoken-line" lang="pa-Latn">Bas ikk deo ji</p>
          ]} />
          <Steady as="div" show={at} of={[
            <p key="a">“Just one, please,” in Punjabi. Two of Sarvam’s listening models wrote down what they heard.</p>,
            <p key="b">Both wrote <strong>21</strong>. <em lang="pa-Latn">Ikk hi</em> means just one. <em lang="pa-Latn">Ikki</em> means twenty-one. Said quickly, they are the same sound. It happened in {teaCount.asked} of our {teaCount.of} takes.</p>,
            <p key="c">“Only one, please.” It has no twin, so all {teaCount.of} takes came back as one. This is how you will learn it here.</p>
          ]} />
          <div className="stop-actions">
            <Steady as="div" show={moment === 'ask' ? 0 : 1} of={[
              <button key="a" type="button" className="btn-primary-arch" onClick={() => say('one', 'wrong')}><Hear on={audio.active === 'one'} play="Hear the order" /></button>,
              <button key="b" type="button" className="btn-primary-arch" onClick={() => say('bas', 'right')}><Hear on={audio.active === 'bas'} play="Hear the safer way" /></button>
            ]} />
            {moment !== 'ask' && <button type="button" className="plain-word" onClick={() => say('one', 'wrong')}><Hear on={audio.active === 'one'} play="Hear the mix-up" /></button>}
          </div>
          <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
        </div>
        <div className="slip tab" data-hang>
          <ol aria-hidden="true">
            {PLACES.map((_, i) => (
              <li key={i} data-here={i < came || undefined} style={{ '--i': i } as CSSProperties}>
                <span>Tea</span><span>₹10</span>{back.includes(i) && <Pen mark="strike" draw stretch />}
              </li>
            ))}
          </ol>
          <p className="counter-bill">₹{left * 10}</p>
          <Steady as="div" show={moment !== 'wrong' ? 0 : left > 1 ? 1 : 2} of={[
            <p key="a">One tea</p>,
            <button key="b" type="button" className="plain-word" onClick={() => sendBack(Math.max(...PLACES.map((_, i) => here(i) ? i : 0)))}>Send one back</button>,
            <p key="c">One tea, at last</p>
          ]} />
        </div>
        <div className="counter" role="img" aria-label={left === 1 ? 'One glass of tea on the counter' : left + ' glasses of tea on the counter'}>
          {PLACES.map((place, i) => (
            <img key={i} src={glass} alt="" width="372" height="520" loading="lazy" draggable={false}
              data-here={here(i) || undefined} data-back={back.includes(i) || undefined} onClick={() => sendBack(i)}
              style={{ '--i': i, '--row': Math.floor(place / 7), '--col': place % 7 } as CSSProperties} />
          ))}
        </div>
      </div>
    </Stop>
  )
}
