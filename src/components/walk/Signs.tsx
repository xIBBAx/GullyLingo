import { useEffect, useRef, useState } from 'react'
import { Hear } from '../Hear'
import { Steady } from '../Steady'
import { Stop } from './Stop'
import { useHold } from './useHold'
import { readLessonClip } from '../pocketOffline'
import { useStudyPlayback, type StopWatch } from '../useStudyPlayback'
import { getLesson } from '../../lesson.js'
import { languages } from '../../languages.js'
import { teaSigns } from '../../tea-signs.js'
import type { LangCode } from '../../types/gullylingo'

const codes = Object.keys(teaSigns) as LangCode[]
const tag = (lang: string) => lang === 'od' ? 'or' : lang
const lines = codes.map(code => getLesson(code, 'chai')[0] as { model: string; phonetic: string })

/**
 * Tea in ten languages. As you scroll, each word is written across the street
 * and taken away again. Tap a language to have its word written and hear
 * somebody order there.
 */
export function Signs({ lang, watch, onOrder, colour }: { lang: LangCode; watch: StopWatch; onOrder: (lang: LangCode) => void; colour: number }) {
  const inside = useRef<HTMLDivElement>(null)
  const step = useHold(inside, codes.length)
  // Your own language is written first. A tap lasts until you walk on.
  const [tapped, setTapped] = useState<{ code: LangCode; step: number } | null>(null)
  const route = [lang, ...codes.filter(code => code !== lang)]
  const pick = tapped?.step === step ? tapped.code : route[Math.max(0, Math.min(codes.length, step) - 1)]
  const audio = useStudyPlayback<LangCode>(watch, 'This recording is unavailable. Reconnect and try again.')
  const at = codes.indexOf(pick)
  useEffect(() => { setTapped(null) }, [lang])

  function hear(code: LangCode) {
    setTapped({ code, step })
    void audio.play(code, 'the order in ' + languages[code][0], async signal => ({
      bytes: await readLessonClip(`./voices/${code}-0-model-clear.wav`, signal)
    }))
  }

  return (
    <Stop id="signs" scene="chai" title="Every street has a word for it" word={teaSigns[pick]} colour={colour}>
      <p className="sign-word tea-sign" lang={tag(pick)}>{teaSigns[pick]}</p>
      <div className="sign-order" ref={inside}>
        <div data-clear="16">
          <Steady as="div" show={at} of={lines.map((line, i) => <>
            <p className="spoken-line" lang={tag(codes[i]) + '-Latn'}>{line.phonetic}</p>
            <p>One small tea, please.</p>
          </>)} />
          <div className="stop-actions">
            <button type="button" className="btn-primary-arch" onClick={() => onOrder(pick)}>
              <Steady show={at} of={codes.map(code => 'Order in ' + languages[code][0])} />
            </button>
            <button type="button" className="plain-word" onClick={() => hear(pick)}><Hear on={audio.active !== null} play="Hear it" /></button>
          </div>
        </div>
        <div className="sign-names" role="group" aria-label="Hear someone order tea" data-clear="12">
          {route.map(code => <button key={code} type="button" data-lang={code} aria-pressed={code === pick} onClick={() => hear(code)}>{languages[code][0]}</button>)}
        </div>
        <p role="status" className={audio.failed ? '' : 'visually-hidden'}>{audio.message}</p>
      </div>
    </Stop>
  )
}
