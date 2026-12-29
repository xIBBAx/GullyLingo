import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import type { SceneAnimState, StageWorldId } from '../types/gullylingo'
import { SCENE_NAMES } from '../media/scene-names.js'
import type { Lens } from './lens'
import { whenLens } from './lens-door.js'
import { LENS_SCENES, step } from './lens-scenes.js'
import { formNow } from './frames.js'
import { frameAmong } from './gap'
import { StillToggle } from './Paper'
import { Still } from './Still'
import { Spoken } from '../components/Hear'
import { Steady } from '../components/Steady'

interface CinematicStageProps {
  sceneId: StageWorldId
  animState: SceneAnimState
  subtitleSpeaker?: string
  subtitleText?: string
  subtitleLang?: string
  subtitleNative?: string
  nativeLang?: string
  voiceLabel?: string
  subtitleMeaning?: string
  meaningLang?: string
  subtitleControls?: ReactNode
  voiceDisabled?: boolean
  showSubtitle?: boolean
  isPlayingAudio: boolean
  loadingVoice?: boolean
  voiceMs?: number
  onToggleAudio?: () => void
  headerOverlay?: ReactNode
  /** How the drawing lies on this page, by its name in frames.js. */
  view?: string
  /** A word that stands in the street, as tall as the people in it. */
  word?: string
  /** On a page to read, the drawing leaves the paper as you read on. */
  leaves?: boolean
}

/** The street of one page: where the lens looks, what is being said there, and by whom. */
export function CinematicStage({
  sceneId, animState, subtitleSpeaker = '', subtitleText = '', subtitleLang = 'hi', subtitleNative, nativeLang, voiceLabel = 'Play voice',
  subtitleMeaning, meaningLang = 'en', subtitleControls, voiceDisabled, showSubtitle = true, isPlayingAudio, loadingVoice = false, voiceMs,
  onToggleAudio, headerOverlay, view = sceneId, word, leaves = false
}: CinematicStageProps) {
  const lens = useRef<Lens | null>(null), stage = useRef<HTMLElement>(null)
  const [resized, setResized] = useState(0)

  useEffect(() => {
    let live = true
    const measure = () => { if (live) setResized(n => n + 1) }
    void document.fonts.ready.then(measure)
    window.addEventListener('resize', measure)
    return () => { live = false; window.removeEventListener('resize', measure) }
  }, [])
  useEffect(() => whenLens((found: Lens) => {
    lens.current = found
    const words = stage.current!.parentElement!.querySelectorAll<HTMLElement>('[data-clear]')
    found.show({ scene: sceneId, ...frameAmong(view, sceneId, words, -scrollY), word })
  }), [sceneId, view, word, resized])
  useEffect(() => {
    if (!leaves) return
    const read = () => lens.current?.fade(step(.12, .72, scrollY / innerHeight))
    const cancel = whenLens(() => read())
    window.addEventListener('scroll', read, { passive: true })
    return () => { cancel(); window.removeEventListener('scroll', read); lens.current?.fade(0) }
  }, [leaves])
  useEffect(() => () => { lens.current?.show(null) }, [])
  useEffect(() => whenLens((found: Lens) => found.feel(sceneId, animState)), [sceneId, animState])

  // Tap the person in the painting and they say their line, as the button does.
  const onThePerson = ({ target, clientX, clientY }: { target: EventTarget; clientX: number; clientY: number }) => {
    if (!onToggleAudio || voiceDisabled || !lens.current) return false
    if (!(target instanceof Element) || target.closest('button, a, .caption-track, .order-caption, .desktop-header-wrap')) return false
    const at = lens.current.under(clientX, clientY)
    const [x, y] = LENS_SCENES[sceneId][formNow()].face
    return at !== null && Math.hypot(at[0] - x, (at[1] - y) * .5) < .12
  }

  return (
    <section
      ref={stage}
      className={'cinema-stage stage-' + sceneId}
      aria-label={SCENE_NAMES[sceneId]}
      onClick={(event: MouseEvent<HTMLElement>) => { if (event.detail && onThePerson(event)) onToggleAudio?.() }}
      onPointerMove={(event: PointerEvent<HTMLElement>) => { event.currentTarget.style.cursor = onThePerson(event) ? 'pointer' : '' }}
    >
      <Still scene={sceneId} className="stage-still" />

      {headerOverlay}

      {showSubtitle && subtitleText && (
        <div className="caption-track" data-clear="14">
          <button
            type="button" id="play" disabled={voiceDisabled}
            className={`cinema-subtitle ${isPlayingAudio ? 'is-speaking' : ''}`}
            onClick={onToggleAudio}
          >
            <span className="subtitle-text">
              <span className="subtitle-quote" lang={subtitleLang}><Spoken key={subtitleText} on={isPlayingAudio} ms={voiceMs}>{subtitleText}</Spoken></span>
              {subtitleNative && <span className="subtitle-native" lang={nativeLang}>{subtitleNative}</span>}
              <span className="subtitle-credit">
                <strong>{subtitleSpeaker}</strong>
                {subtitleMeaning && <span lang={meaningLang}>{subtitleMeaning}</span>}
                <span className="hear-word" aria-hidden="true"><Steady show={isPlayingAudio || loadingVoice ? 1 : 0} of={['Hear', 'Stop']} /></span>
              </span>
            </span>
            <span className="visually-hidden">{loadingVoice ? 'Cancel loading voice' : isPlayingAudio ? 'Stop voice' : voiceLabel}</span>
          </button>
          {subtitleControls}
        </div>
      )}
      <StillToggle className="stage-motion-toggle" />
    </section>
  )
}
