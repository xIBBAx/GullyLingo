import { Hear } from './Hear'
import { Shelf } from './Shelf'
import { VoiceLine, type VoiceLineHandle } from './VoiceLine'
import { fareVoice } from '../voice-line.js'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from '../stage/CinematicStage'
import { fareLines, fareQuestions } from '../fare-round.js'
import { fareClips } from '../internal-pause.js'
import { practiceExchange } from '../study-audio.js'
import { languages } from '../languages.js'
import { pocketCityForLanguage } from '../pocket-packs.js'
import { readLessonClip } from './pocketOffline'
import { useStudyPlayback, type StopWatch } from './useStudyPlayback'
import { revealAnswers, revealDetails } from './revealDetails'
import type { HintLangCode, LangCode } from '../types/gullylingo'

interface Props {
  lang: LangCode
  hints: HintLangCode
  watch: StopWatch
}
type Track = 'opening' | 'full' | 'clause' | 'reply' | 'exchange'
type Cue = 'driver' | 'turn' | 'example'
const tag = (lang: string) => lang === 'od' ? 'or' : lang
const label: Record<Track, string> = {
  opening: 'the opening', full: 'the full line', clause: 'the last part',
  reply: 'the example reply', exchange: 'the exchange'
}
const meaning = {
  opening: 'Traffic is heavy.',
  full: 'Traffic is heavy. Pay ₹20 extra on the meter.',
  reply: 'I’ll pay just the meter fare, or I’ll find another auto.'
}

export function FarePractice({ lang, hints, watch }: Props) {
  const lines = useMemo(() => fareLines(lang), [lang])
  const familiar = useMemo(() => hints !== 'en' && hints !== lang ? fareLines(hints) : null, [hints, lang])
  const [step, setStep] = useState(0)
  const [hint, setHint] = useState('')
  const [showMeaning, setShowMeaning] = useState(false)
  const [cue, setCue] = useState<Cue>('driver')
  const [rehearsed, setRehearsed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const prevStep = useRef(0)
  const feedback = useRef<HTMLParagraphElement>(null)
  const meaningToggle = useRef<HTMLButtonElement>(null)
  const practiceCue = useRef<HTMLParagraphElement>(null)
  const playbackError = useRef<HTMLParagraphElement>(null)
  const audio = useStudyPlayback<Track>(watch, 'Audio unavailable. Reconnect or continue with the written lines.')
  const voice = useRef<VoiceLineHandle>(null)
  const question = fareQuestions[step]
  const prompt = step === 0 ? 'opening' : 'full'
  const complete = step === 2
  const dialogue = audio.active === 'exchange'
  const line = lines[prompt]
  const driverSpeaking = audio.active && audio.active !== 'reply' && (!dialogue || cue === 'driver')
  const title = question?.title ?? '₹20 above the meter.'

  function say(kind: Track) {
    const after = kind === prompt && !complete
      ? revealAnswers(document.querySelector('#farePractice .order-caption button')) : undefined
    if (kind === 'exchange') setCue('driver')
    void audio.play(kind, label[kind], async signal => {
      if (kind === 'reply') return { bytes: await readLessonClip(lines.learner, signal) }
      const driver = await readLessonClip(lines.driver, signal)
      const { from, to, seconds } = fareVoice(lang)
      // Excerpts start partway through the line. Map their clock back onto it.
      const follow = (offset = 0) => (time: number) => voice.current?.at(offset + time)
      const onStop = () => voice.current?.at(null)
      if (kind === 'full') return { bytes: driver, onEnd: after, onTime: follow(), onStop }
      if (kind === 'exchange') {
        const reply = await readLessonClip(lines.learner, signal)
        const take = practiceExchange(driver, reply, 2000)
        let previous: Cue = 'driver'
        return {
          bytes: take.audio,
          onStop,
          onTime: time => {
            voice.current?.at(time < seconds ? time : null)
            const next = time >= take.replyAt ? 'example' : time >= take.questionEnd ? 'turn' : 'driver'
            if (previous !== next) setCue(next)
            previous = next
          },
          onEnd: () => setRehearsed(true)
        }
      }
      const parts = fareClips(driver, lang)
      return kind === 'clause' ? { bytes: parts.clause, onEnd: after, onStop, onTime: follow(Math.max(from, to - .1 / seconds) * seconds) }
        : { bytes: parts.preview, onEnd: after, onStop, onTime: follow() }
    })
  }

  function change(next: number) {
    audio.stop()
    setStep(next)
    setShowMeaning(false)
    setRehearsed(false)
    setHint('')
  }

  useLayoutEffect(() => {
    if (prevStep.current === step) return
    prevStep.current = step
    heading.current?.focus({ preventScroll: true })
    const caption = document.querySelector('#farePractice .order-caption')
    if (caption && caption.getBoundingClientRect().top < 0) caption.scrollIntoView({ block: 'start' })
  }, [step])

  useLayoutEffect(() => {
    if (hint) feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [hint])

  useLayoutEffect(() => {
    const toggle = meaningToggle.current
    if (toggle?.matches(':focus')) toggle.scrollIntoView({ block: 'nearest' })
  }, [showMeaning])

  useLayoutEffect(() => {
    if (dialogue) practiceCue.current?.scrollIntoView({ block: 'nearest' })
    if (audio.failed) playbackError.current?.scrollIntoView({ block: 'nearest' })
  }, [dialogue, audio.failed])

  function control(kind: Track, text: string, primary = false) {
    return <button type="button" className={primary ? 'btn-primary-arch' : 'order-text-button'}
      onClick={() => say(kind)}>{audio.active === kind ? 'Stop audio' : text}</button>
  }
  const langTag = tag(lang)
  return (
    <section className="street-round" id="farePractice" aria-labelledby="fareTitle" data-step={step}>
      <CinematicStage sceneId="auto" view="ride"
        showSubtitle={false} isPlayingAudio={Boolean(audio.active)}
        animState={driverSpeaking ? 'speaking' : 'idle'}
        headerOverlay={
          <div className="order-caption" data-clear="14">
            <button type="button" aria-label={audio.active ? 'Stop ' + label[audio.active] : 'Hear ' + label[prompt]}
              onClick={() => audio.active ? audio.stop() : say(prompt)}>
              <Hear on={Boolean(audio.active)} />
            </button>
            <div>
              <p lang={langTag + '-Latn'}>{line.roman}</p>
              <p lang={langTag}>{line.text}</p>
              <p id="fareMeaning" aria-live="polite"><strong>Ravi</strong>{showMeaning || complete
                ? <span lang={familiar ? tag(hints) : 'en'}>{familiar ? familiar[prompt].text : meaning[prompt]}</span>
                : step === 0 ? 'Before the pause' : 'The full request'}</p>
              {audio.failed === prompt && <p ref={playbackError} role="alert">{audio.message}</p>}
            </div>
          </div>
        } />
      <div className="order-sheet" data-clear="14" data-step={step}>
        <div className="order-brief">
          <p className="order-source">{languages[lang][0]} at the auto stand</p>
          <h1 id="fareTitle" ref={heading} tabIndex={-1}>{title}</h1>
          {step === 0 ? <p>You asked to go by meter. Listen until the first pause.</p>
            : step === 1 ? <p>So far he’s only mentioned traffic. Listen to the whole line.</p>
              : <p><strong lang={langTag}>{lines.native}</strong> (<span lang={langTag + '-Latn'}>{lines.twenty}</span>) means twenty.
                {' '}Listen for <strong lang={langTag + '-Latn'}>{lines.extra}</strong>, the clue that it’s extra.</p>}
        </div>
        <VoiceLine ref={voice} lang={lang} heard={step > 0} named={complete} />
        <div className="order-work">
          {!complete ? <>
            <div className="order-choices" role="group" aria-labelledby="fareTitle" key={step}>
              {question.choices.map(option => (
                <button className="btn-secondary-arch" type="button" key={option.label}
                  onClick={() => option.hint ? setHint(option.hint) : change(step + 1)}>{option.label}</button>
              ))}
            </div>
            <p ref={feedback} className="fare-hint" role="status">{hint}</p>
            <div className="order-actions">
              <button ref={meaningToggle} type="button" className="order-text-button" aria-controls="fareMeaning" aria-pressed={showMeaning}
                onClick={() => setShowMeaning(!showMeaning)}>{showMeaning ? 'Hide meaning' : 'Show meaning'}</button>
              {step === 1 && control('clause', 'Replay the last part')}
            </div>
          </> : <>
            <div className="fare-reply" data-cue={dialogue ? cue : undefined}>
              <h2>Ask for the meter fare</h2>
              <p lang={langTag + '-Latn'}>{lines.reply.roman}</p>
              <p lang={langTag}>{lines.reply.text}</p>
              <p lang={familiar ? tag(hints) : 'en'}>{familiar ? familiar.reply.text : meaning.reply}</p>
            </div>
            {control('exchange', rehearsed ? 'Practise again' : 'Practise with Ravi', true)}
            <p ref={practiceCue} className="fare-cue" role="status">{dialogue ? cue === 'turn' ? 'Your turn. Say the line.' : cue === 'example'
              ? 'Listen to one way to reply.' : 'Listen until Ravi finishes.'
              : rehearsed ? 'Did you start after the price?' : 'Start speaking in the two-second pause.'}</p>
            <div className="order-actions">{control('clause', 'Replay the last part')}{control('reply', 'Hear the reply')}</div>
          </>}
          {audio.failed && audio.failed !== prompt && <p ref={playbackError} role="alert">{audio.message}</p>}
          {!audio.failed && !dialogue && <span role="status" className="visually-hidden">{audio.message}</span>}
        </div>
        <div className="order-more">
          <div className="order-actions">
            {step > 0 && <button type="button" className="order-text-button" onClick={() => change(0)}>Start again</button>}
            {step !== 1 && <a className="text-tool" href={'./?scene=turn&speak=' + lang + '&hints=' + hints}>Choose when to reply</a>}
            {complete && <a className="text-tool" href={'./?scene=turn&check=offers&speak=' + lang + '&hints=' + hints}>Compare two fares</a>}
            {step > 0 && <a className="text-tool" href={'./?scene=auto&speak=' + lang + '&hints=' + hints}>Try the full ride</a>}
            {step === 0 && <a className="text-tool" href="./watch/fare/">Watch the Marathi film</a>}
            <a className="text-tool" href={'./?scene=pocket&city=' + pocketCityForLanguage(lang) + '&hints=' + hints}>Get the offline pack</a>
          </div>
          {complete && <details className="repair-details" onToggle={revealDetails}>
            <summary>How long was the pause?</summary>
            <p>The {languages[lang][0]} recording has <strong>{lines.pauseMs} ms</strong> of digital silence after “{lines.opening.roman.slice(0, -1)}”.</p>
            <p>{lines.reaches350
              ? 'The opening clip stops after 350 ms of that silence. A listener who took that as the end of the sentence would miss the price.'
              : 'The opening clip stops at the end of this short pause. Ravi resumes before a 350 ms timer would expire.'}</p>
            <p>Five of the ten recordings of this line have a pause of at least 350 ms. The practice cue waits for the full request.</p>
            <a href="https://github.com/xIBBAx/GullyLingo/blob/main/docs/INTERNAL_PAUSES.md">Check all ten recordings</a>
          </details>}
        </div>
        <Shelf object="meter" title={complete ? 'The meter, and ₹20 on top' : 'You asked to go by the meter'} />
      </div>
    </section>
  )
}
