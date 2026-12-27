import { useEffect, useRef, useState } from 'react'
import { Hear } from '../Hear'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { readLessonClip } from '../pocketOffline'
import { useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { getLesson } from '../../lesson.js'
import { languages } from '../../languages.js'
import { teaSigns } from '../../tea-signs.js'
import { voiceLevel } from '../../voice-level.js'
import type { LangCode } from '../../types/gullylingo'

const codes = Object.keys(teaSigns) as LangCode[]
const tag = (lang: string) => lang === 'od' ? 'or' : lang
const lines = codes.map(code => getLesson(code, 'chai')[0] as { model: string; phonetic: string })

/** Ten streets, one tea. Tap a sign and hear somebody order from it. */
export function Signs({ lang, watch, onOrder }: { lang: LangCode; watch: StopWatch; onOrder: (lang: LangCode) => void }) {
  const [pick, setPick] = useState<LangCode>(lang)
  const wall = useRef<HTMLDivElement>(null)
  const audio = useStudyPlayback<LangCode>(watch, 'This recording is unavailable. Reconnect and try again.')
  const at = codes.indexOf(pick)

  // A sign swells with the voice that is ordering from it.
  useEffect(() => {
    const sign = wall.current?.querySelector<HTMLElement>(`[data-lang="${audio.active}"]`)
    if (!sign) return
    let level = 0
    let frame = requestAnimationFrame(function move() {
      level += (voiceLevel() - level) * .3
      sign.style.setProperty('--voice', level.toFixed(3))
      frame = requestAnimationFrame(move)
    })
    return () => { cancelAnimationFrame(frame); sign.style.removeProperty('--voice') }
  }, [audio.active])

  function hear(code: LangCode) {
    setPick(code)
    void audio.play(code, 'the order in ' + languages[code][0], async signal => ({
      bytes: await readLessonClip(`./voices/${code}-0-model-clear.wav`, signal)
    }))
  }

  return (
    <Stop id="signs" scene="chai" dark={.62} shade={.5} title="Every street has a word for it">
      <div className="sign-wall" ref={wall} role="group" aria-label="Hear someone order tea">
        {codes.map(code => (
          <button key={code} type="button" data-lang={code} aria-pressed={code === pick} onClick={() => hear(code)}>
            <span className="tea-sign" lang={tag(code)} aria-hidden="true">{teaSigns[code]}</span>
            <span>{languages[code][0]}</span>
          </button>
        ))}
      </div>
      <div className="sign-order">
        <Steady as="div" show={at} of={lines.map((line, i) => <>
          <p className="spoken-line" lang={tag(codes[i]) + '-Latn'}>{line.phonetic}</p>
          <p lang={tag(codes[i])}>{line.model}</p>
        </>)} />
        <p>One small tea, please.</p>
        <div className="stop-actions">
          <button type="button" className="btn-on-street" onClick={() => onOrder(pick)}>
            <Steady show={at} of={codes.map(code => 'Order in ' + languages[code][0])} />
          </button>
          <button type="button" className="word-on-street" onClick={() => hear(pick)}><Hear on={audio.active !== null} play="Hear it" /></button>
        </div>
        <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
      </div>
    </Stop>
  )
}
