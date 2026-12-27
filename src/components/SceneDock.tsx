import { replyLanguage } from '../lesson.js'
import React, { useLayoutEffect, useRef, useState } from 'react'
import { SCENES, SCENE_IDS } from '../scenes.js'
import { languages } from '../languages.js'
import diagnostics from '../diagnostics.json'
import type {
  DeliveryMode,
  DialogueOption,
  HintLangCode,
  LangCode,
  LessonPlayback,
  LessonRow,
  LiveTurnResponse,
  PrismSummary,
  SceneId,
  VerdictResult
} from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)

const TURN_HEADINGS: Record<SceneId, string[]> = {
  chai: ['Order a cutting chai.', 'Ask for less sugar.', 'Ask for the price.'],
  auto: ['Ask to go by meter.', 'Decline the extra fare.', 'Stop near the metro.'],
  pharmacy: ['Ask for medicine.', 'Check what you heard.', 'Ask for a bill.']
}

interface SceneDockProps {
  sceneId: SceneId
  lang: LangCode
  hints: HintLangCode
  lesson: LessonRow[]
  step: number
  hintGoal: string
  busy: boolean
  isRecording: boolean
  micPending: boolean
  isComparing: boolean
  playing: LessonPlayback | null
  loading: LessonPlayback | null
  isLiveApi: boolean
  onOpenSaved: () => void
  notice: string
  options: DialogueOption[]
  selectedOptIdx: number
  outcome: {
    verdict: VerdictResult
    text: string
    livePrism?: PrismSummary | null
    liveData?: LiveTurnResponse | null
    simpleLatencyMs?: number | null
  } | null
  finished: boolean
  hasLocalRecording: boolean
  packSaving: boolean
  packSavedLabel: string
  durationsMap: Map<string, number>
  onOpenPractice: () => void
  onSelectOption: (idx: number) => void
  onUseExample: () => void
  onSubmitPhrase: (text: string) => void
  onMicPointerDown: () => void
  onMicPointerUp: (cancel: boolean) => void
  onMicClickFallback: () => void
  onSaveOfflinePack: () => void
  onRetryTurn: () => void
  onNextTurn: () => void
  onPlayExample: (idx?: number) => void
  onShadowCompare: () => void
  onNextScene: () => void
  onRestartScene: () => void
  onDownloadCard: () => void
  onCopyResult: () => void
  onPlayCompare: (idx: number, mode: DeliveryMode) => void
  onOpenLab: () => void
  onOpenHelp: () => void
  onOpenScanner: () => void
}

export const SceneDock: React.FC<SceneDockProps> = ({
  sceneId,
  lang,
  hints,
  lesson,
  step,
  hintGoal,
  busy,
  isRecording,
  micPending,
  isComparing,
  playing,
  loading,
  isLiveApi,
  onOpenSaved,
  notice,
  options,
  selectedOptIdx,
  outcome,
  finished,
  hasLocalRecording,
  packSaving,
  packSavedLabel,
  durationsMap,
  onOpenPractice,
  onSelectOption,
  onUseExample,
  onSubmitPhrase,
  onMicPointerDown,
  onMicPointerUp,
  onMicClickFallback,
  onSaveOfflinePack,
  onRetryTurn,
  onNextTurn,
  onPlayExample,
  onShadowCompare,
  onNextScene,
  onRestartScene,
  onDownloadCard,
  onCopyResult,
  onPlayCompare,
  onOpenLab,
  onOpenHelp,
  onOpenScanner
}) => {
  const [showChoices, setShowChoices] = useState(false)
  const [typingOpen, setTypingOpen] = useState(false)
  const [typedReply, setTypedReply] = useState('')
  const [abOpen, setAbOpen] = useState(false)
  const [abStep, setAbStep] = useState(0)
  const [abVote, setAbVote] = useState<string | null>(null)
  const focusChoice = useRef(false)
  const pickerScroll = useRef<{ initial: number; adjusted: number } | null>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const holdTimerRef = useRef<number | null>(null)
  const heldLongRef = useRef(false)
  const suppressNextClickRef = useRef(false)

  const meta = SCENES[sceneId]
  const row = lesson[step] || lesson[0]
  const selected = options[selectedOptIdx] ?? options[0]
  const inTurn = selected.index === step
  const practiceTag = tag(lang) + '-Latn'
  const questionTitle = TURN_HEADINGS[sceneId][step] ?? row.title
  const replyLocked = busy || isRecording || micPending

  const focusNext = useRef(false)
  const wasShowingResult = useRef(false)
  const previousStep = useRef(step)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const outcomeRef = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    setShowChoices(false)
    setAbOpen(false)
    setAbVote(null)
    setAbStep(0)
    setTypingOpen(false)
    setTypedReply('')
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current)
      heldLongRef.current = false
      suppressNextClickRef.current = false
    }
  }, [sceneId, step, lang])

  useLayoutEffect(() => {
    const advancing = step > previousStep.current
    previousStep.current = step
    if (focusNext.current) {
      focusNext.current = false
      const title = titleRef.current
      title?.focus()
      // On a short phone the prior answer can leave the new speaker offscreen.
      // Reveal their words without losing the focused heading or moving on retry.
      const prompt = advancing && !finished ? document.getElementById('play') : null
      if (prompt && title && document.activeElement === title) {
        const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
        const room = innerHeight - title.getBoundingClientRect().bottom - 8
        const delta = Math.min(inset - prompt.getBoundingClientRect().top, room)
        if (delta > 0) window.scrollBy({ top: -delta, behavior: 'instant' })
      }
    } else if (outcome && !wasShowingResult.current && !document.querySelector('dialog[open]')) {
      outcomeRef.current?.focus()
      const next = document.getElementById(outcome.verdict.pass ? 'next' : 'retry')?.getBoundingClientRect()
      const title = outcomeRef.current?.getBoundingClientRect()
      const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
      if (next && title && next.bottom > innerHeight && next.bottom - title.top + inset + 12 <= innerHeight) {
        window.scrollBy({ top: next.bottom - innerHeight + 8, behavior: 'instant' })
      }
    }
    wasShowingResult.current = Boolean(outcome)
  }, [outcome, finished, step])

  useLayoutEffect(() => {
    if (notice && (notice.startsWith('Reconnect to save') || notice.startsWith('Voice unavailable') || isRecording || micPending || hasLocalRecording || document.activeElement?.matches('#mic, #shadow'))) {
      document.getElementById('notice')?.scrollIntoView({ block: 'nearest' })
    }
  }, [notice, hasLocalRecording, isRecording, micPending])

  // The previous selection may disappear when the list closes. Wait for the
  // current option to be mounted and visible before returning keyboard focus.
  useLayoutEffect(() => {
    if (!focusChoice.current) return
    focusChoice.current = false
    const option = optionRefs.current[selectedOptIdx]
    option?.focus({ preventScroll: true })
    // A translated option can be several lines tall on a phone. Keep both
    // its label and its focus outline clear of the sticky navigation.
    option?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (!showChoices && option) {
      const button = document.getElementById('reply')?.getBoundingClientRect()
      const top = option.getBoundingClientRect().top
      const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
      if (button && button.bottom > innerHeight && button.bottom - top + inset + 12 <= innerHeight) {
        window.scrollBy({ top: button.bottom - innerHeight + 8, behavior: 'instant' })
      }
    }
  }, [selectedOptIdx, showChoices, typingOpen])

  // Make room for all the options and their toggle in one gesture.
  useLayoutEffect(() => {
    if (!showChoices || typingOpen || outcome || finished) {
      const saved = pickerScroll.current
      pickerScroll.current = null
      const focused = document.activeElement === optionRefs.current[selectedOptIdx]
      if (saved && !focused && !typingOpen && !outcome && !finished && Math.abs(saved.adjusted - scrollY) <= 1) {
        window.scrollTo({ top: saved.initial, behavior: 'instant' })
      }
      return
    }
    const picker = optionRefs.current[selectedOptIdx]?.closest('.response-picker')
    if (!picker) return
    const frame = picker.getBoundingClientRect()
    const reply = document.getElementById('reply')?.getBoundingClientRect()
    const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
    const bottom = reply && reply.bottom - frame.top + top + 12 <= innerHeight ? reply.bottom : frame.bottom
    if (bottom > innerHeight) {
      const delta = Math.min(bottom - innerHeight + 8, frame.top - top - 4)
      if (delta > 0) {
        const initial = scrollY
        window.scrollBy({ top: delta, behavior: 'instant' })
        pickerScroll.current = { initial, adjusted: scrollY }
      }
    }
  }, [showChoices, typingOpen, outcome, finished, selectedOptIdx])

  // A longer caption changes the height of the stage. Hold the playback
  // button under the finger while it turns into Stop. Let manual scroll win.
  const voiceAnchor = useRef<{ button: HTMLButtonElement; top: number; scroll: number } | null>(null)
  function playFrom(button: HTMLButtonElement, start: () => void) {
    const box = button.getBoundingClientRect()
    voiceAnchor.current = box.top >= 0 && box.bottom <= innerHeight + 1
      ? { button, top: box.top, scroll: scrollY } : null
    start()
  }
  useLayoutEffect(() => {
    const anchor = voiceAnchor.current
    if (!anchor) return
    if (!anchor.button.isConnected || Math.abs(anchor.scroll - scrollY) > 1) {
      voiceAnchor.current = null
      return
    }
    const box = anchor.button.getBoundingClientRect()
    const delta = box.top - Math.min(anchor.top, innerHeight - box.height)
    if (Math.abs(delta) > .5) window.scrollBy({ top: delta, behavior: 'instant' })
    anchor.scroll = scrollY
    if (!playing && !loading) voiceAnchor.current = null
  }, [playing, loading])

  const pick = (idx: number) => {
    if (idx === selectedOptIdx) return
    focusChoice.current = true
    onSelectOption(idx)
  }

  const handleOptionKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (busy || isRecording || micPending) return
    if (e.key === 'Escape' && showChoices) {
      e.preventDefault()
      focusChoice.current = true
      setShowChoices(false)
      return
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : options.length - 1
      pick(next)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      const next = (idx + 1) % options.length
      pick(next)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = (idx - 1 + options.length) % options.length
      pick(prev)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) handleOptionClick(idx)
    }
  }

  const handleOptionClick = (idx: number) => {
    if (busy || isRecording || micPending) return
    // The list is a rehearsal aid. Only the explicit action takes a turn.
    focusChoice.current = true
    pick(idx)
    setShowChoices(!showChoices)
  }

  const handleMicDown = (e: React.PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    heldLongRef.current = false
    suppressNextClickRef.current = false
    if (isRecording || micPending || busy) return
    holdTimerRef.current = window.setTimeout(() => {
      heldLongRef.current = true
      onMicPointerDown()
    }, 260)
  }

  const handleMicUp = (e: React.PointerEvent) => {
    if (!e.isPrimary) return
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
    if (heldLongRef.current) {
      heldLongRef.current = false
      suppressNextClickRef.current = true
      window.setTimeout(() => { suppressNextClickRef.current = false }, 350)
      onMicPointerUp(e.type === 'pointercancel')
    }
  }

  const handleMicClick = () => {
    // Prevent synthetic click right after long-press release from restarting recording
    if (heldLongRef.current || suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      return
    }
    onMicClickFallback()
  }

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!typedReply.trim()) return
    onSubmitPhrase(typedReply.trim())
  }

  const diagLang = (diagnostics.languages as Record<string, Record<string, unknown>>)?.[lang]
  const prismData = outcome?.livePrism
  const intent = (prismData?.topIntent || prismData?.intent)?.replaceAll('_', ' ')
  const recognise = outcome?.liveData
  const canEdit = Boolean(recognise && outcome?.text)
  const meaningOnly = outcome?.verdict.style === 'meaning'
  const savedExample = outcome?.verdict.pass && !recognise && outcome.verdict.style === 'example'
    && !row.questionOnly && outcome.text === row.phonetic
  const matchedHint = outcome?.verdict.matchedHint
  const editTranscript = (text: string) => {
    onRetryTurn()
    setTypedReply(text)
    setTypingOpen(true)
  }

  const modelPlaying = playing?.part === 'model' ? playing.index : -1
  const modelLoading = loading?.part === 'model' ? loading.index : -1
  const pendingChoice = modelLoading === selected.index
  const activeChoice = modelPlaying === selected.index
  const comparePlaying = playing?.part === 'line' && playing.index === abStep ? playing.mode : null
  const compareLoading = loading?.part === 'line' && loading.index === abStep ? loading.mode : null
  const hasHint = hints !== 'en' && hints !== lang
  const replayActions = (
    <>
      <button type="button" id="example" className="btn-ghost-link" disabled={replyLocked} onClick={e => playFrom(e.currentTarget, () => onPlayExample(step))}>
        {modelLoading === step ? 'Cancel load' : modelPlaying === step ? 'Stop phrase' : 'Hear phrase'}
      </button>
      {hasLocalRecording && (
        <button type="button" id="shadow" className="btn-ghost-link" disabled={replyLocked} onClick={onShadowCompare}>
          {isComparing ? 'Stop comparison' : 'Compare my voice'}
        </button>
      )}
    </>
  )

  const cultureTip = sceneId === 'pharmacy'
    ? [
        'Listen for the shopkeeper’s question, then name what you need.',
        '',
        'Try asking the price and requesting a receipt in the same breath.'
      ][step]
    : sceneId === 'chai'
      ? (diagLang?.culturalNote as string | undefined)
      : (diagnostics.sceneNotes as unknown as Record<string, Record<string, string>>)?.[sceneId]?.[String(step)]

  const nextSceneIdx = (SCENE_IDS.indexOf(sceneId) + 1) % SCENE_IDS.length
  const nextSceneMeta = SCENES[SCENE_IDS[nextSceneIdx] as SceneId]

  const clearMs = durationsMap.get(`${sceneId}/${lang}/${abStep}/clear`)
  const streetMs = durationsMap.get(`${sceneId}/${lang}/${abStep}/street`)

  return (
    <>
    <section className="lesson-console" aria-label="Lesson console">
      <div className="lesson-instruction">
        <h1 ref={titleRef} id="title" className="lesson-title" tabIndex={-1}>
          {finished ? meta.finishTitle : questionTitle}
        </h1>
        {hints !== 'en' && !finished && !outcome?.verdict.pass && !(typingOpen && hasHint) && <p className="hint-goal" lang={tag(hints)}>{hintGoal}</p>}
        <p className="lesson-place">
          <span>{meta.city}</span>
          <span className="lesson-progress">{finished ? '3 of 3 complete' : `Turn ${step + 1} of 3`}</span>
        </p>
        {sceneId === 'auto' && (
          <p className="fare-readback">
            {finished || step === 2 || (step === 1 && outcome?.verdict.pass)
              ? 'Meter agreed. No extra fare.'
              : step === 1 ? 'Ravi asks for ₹20 above the meter.'
                : outcome?.verdict.pass ? 'Flat fare declined.'
                  : 'Ravi’s offer · ₹150 flat'}
          </p>
        )}
        {sceneId === 'pharmacy' && <p>For language practice only. Ask a pharmacist about real medicines.</p>}
      </div>

      <div className={`lesson-response${finished ? ' is-finished' : ''}`}>
        {!outcome && !finished && (
          <>
            {!typingOpen && (
              <div className="response-picker">
                <div className={`dialogue-columns${showChoices ? ' with-choices' : ''}`}
                  id="replyOptions" role="listbox" aria-label={`Practise a line. The conversation is at turn ${step + 1}.`}>
                  {options.map((opt, idx) => {
                    const isSelected = idx === selectedOptIdx
                    return (
                      <button
                        key={`${sceneId}-${lang}-${step}-${idx}`}
                        ref={el => { optionRefs.current[idx] = el }}
                        type="button" role="option"
                        aria-selected={isSelected}
                        className={`dialogue-col${isSelected ? ' is-selected' : ''}`}
                        title={showChoices ? 'Select this example' : 'Show all three lines'}
                        onClick={() => handleOptionClick(idx)}
                        onKeyDown={e => handleOptionKeyDown(e, idx)}
                        tabIndex={isSelected ? 0 : -1}
                        disabled={replyLocked}
                      >
                        {(showChoices || !inTurn) && <span className="phrase-turn">
                          {opt.index === step ? <strong>Turn {step + 1} · Now</strong>
                            : <>Turn {opt.index + 1} · {TURN_HEADINGS[sceneId][opt.index]}</>}
                        </span>}
                        <span className="col-phrase" lang={practiceTag}>{opt.phrase}</span>
                        <span className="col-native" lang={tag(lang)}>{opt.nativeText}</span>
                        <span className="col-meaning" lang={hints === lang ? 'en' : tag(hints)}>{opt.meaning}</span>
                      </button>
                    )
                  })}
                </div>
                <div className="response-tools">
                  <button type="button" className="text-tool" id="hearChoice"
                    onClick={e => playFrom(e.currentTarget, () => onPlayExample(selected.index))} disabled={replyLocked}>
                    <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="currentColor">
                      {pendingChoice || activeChoice
                        ? <rect x="4" y="4" width="12" height="12" />
                        : <path d="M5 3.4 16.5 10 5 16.6Z" />}
                    </svg>
                    <span className="reply-toggle-label">
                      <span aria-hidden="true">Play example</span>
                      <span>{pendingChoice ? <>Cancel<span className="visually-hidden"> loading example</span></> : activeChoice ? 'Stop example' : 'Play example'}</span>
                    </span>
                  </button>
                  <button id="reply" type="button" className="btn-primary-arch"
                    disabled={replyLocked} onClick={() => {
                      setShowChoices(false)
                      if (inTurn) onUseExample()
                      else pick(step)
                    }}>
                    {inTurn ? 'Use this reply' : 'Back to turn ' + (step + 1)}
                    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={inTurn ? 'M5 12h14m-6-6 6 6-6 6' : 'M19 12H5m6-6-6 6 6 6'} />
                    </svg>
                  </button>
                </div>
              </div>
            )}

            {hasLocalRecording && !replyLocked && (
              <div className="outcome-actions">{replayActions}</div>
            )}
            {typingOpen && (
              <form id="answer" className="inline-type-form" onSubmit={handleFormSubmit}>
                <label htmlFor="input">
                  {hasHint ? <>
                    Type in {languages[lang][0]} or use this {languages[hints][0]} reply. Roman script works too.
                    <strong className="typed-cue" lang={tag(hints)}>{options.find(option => option.index === step)?.meaning}</strong>
                  </> : 'Type in ' + languages[lang][0] + ' or Roman script'}
                </label>
                <input
                  id="input"
                  type="text"
                  maxLength={200}
                  dir="auto"
                  autoComplete="off"
                  placeholder="Your reply"
                  aria-describedby={isLiveApi ? 'reply-disclosure' : undefined}
                  value={typedReply}
                  onChange={e => setTypedReply(e.target.value)}
                  disabled={replyLocked}
                  autoFocus
                />
                <button type="submit" id="send" className="btn-primary-arch btn-compact" disabled={replyLocked}>
                  {isLiveApi ? 'Send' : 'Check'}
                </button>
                <button type="button" className="btn-ghost-link" disabled={replyLocked} onClick={() => {
                  focusChoice.current = true
                  setTypingOpen(false)
                  setShowChoices(true)
                  onOpenSaved()
                }}>
                  Use a saved reply
                </button>
              </form>
            )}
          </>
        )}

        {outcome && !finished && (
          <div id="result" className="outcome-panel" aria-live="polite">
            <div className="outcome-header">
              <h2 ref={outcomeRef} id="outcome" className="outcome-title" tabIndex={-1}
                lang={savedExample ? practiceTag : 'en'}>
                {savedExample ? row.phonetic : outcome.verdict.pass ? row.english : 'Try it another way'}
              </h2>
              <span className="outcome-model" lang={tag(lang)}>
                {row.questionOnly && <strong lang="en">Your question · </strong>}{row.model}{!savedExample && <> · <em lang={practiceTag}>{row.phonetic}</em></>}
              </span>
            </div>

            <p id="feedback" className="outcome-feedback">{outcome.verdict.feedback}</p>

            {savedExample ? <details className="diag-details">
              <summary>Checked against saved phrases</summary>
              <p>{row.english}</p>
              {cultureTip && <p className="culture-inline">{cultureTip}</p>}
            </details> : <p className="reply-source">
              <strong>{recognise ? 'Heard' : 'Your reply'}</strong>{' '}
              <bdi lang={replyLanguage(outcome.text, matchedHint || lang, meaningOnly && !matchedHint)}>{outcome.text}</bdi>
              {meaningOnly ? ' · Meaning matched' : outcome.verdict.style === 'example' && ' · Checked against saved phrases'}
            </p>}
            {recognise?.transcriptsDiffer && (
              <p className="outcome-feedback">The two transcripts differ. Check the words above or edit them before trying again.</p>
            )}
            {prismData && intent && (
              <p className="prism-inline">
                Prism read this as <strong>{intent}</strong>
                {typeof prismData.confidence === 'number' && <> · {Math.round(prismData.confidence * 100)}% confidence</>}
                {typeof prismData.politenessScore === 'number' && <> · Politeness {prismData.politenessScore}/5</>}
              </p>
            )}
            {!savedExample && cultureTip && <p className="culture-inline">{cultureTip}</p>}

            {recognise && (
              <details className="diag-details">
                <summary>Compare transcripts and timings</summary>
                <div className="diag-content">
                  {([['Saaras', recognise.saaras], ['Dictate', recognise.dictate]] as const).map(([name, item]) => {
                    if (!item?.text) return null
                    return (
                      <div key={name}>
                        <strong>{name}</strong>{' '}
                        <bdi lang={item.languageCode || tag(lang)}>{item.text}</bdi>
                        {item.scriptCode && <> · {item.scriptCode}</>}
                        {typeof item.latencyMs === 'number' && <> · {item.latencyMs} ms</>}
                        {item.text !== outcome.text && (
                          <button type="button" className="btn-ghost-link" onClick={() => editTranscript(item.text)}>
                            Use this transcript
                          </button>
                        )}
                      </div>
                    )
                  })}
                  {recognise.timingsMs?.total != null && (
                    <p className="telemetry-ms">
                      Server time {recognise.timingsMs.total} ms
                      {recognise.timingsMs.coach ? ` · Coach ${recognise.timingsMs.coach} ms` : ''}
                      {recognise.timingsMs.prism ? ` · Prism ${recognise.timingsMs.prism} ms` : ''}
                      {recognise.timingsMs.tts ? ` · Voice ${recognise.timingsMs.tts} ms` : ''}
                    </p>
                  )}
                </div>
              </details>
            )}
            {!recognise && outcome.simpleLatencyMs != null && (
              <span className="telemetry-ms">Live check in {outcome.simpleLatencyMs} ms</span>
            )}

            <div className="outcome-actions">
              {outcome.verdict.pass && (
                <button type="button" id="next" className="btn-primary-arch btn-compact" onClick={() => {
                  focusNext.current = true
                  setTypingOpen(false)
                  setTypedReply('')
                  onNextTurn()
                }}>
                  {step === 2 ? meta.finishAction : 'Continue to turn ' + (step + 2)}
                </button>
              )}
              {canEdit && (
                <button type="button" id="editTranscript" className="btn-secondary-arch btn-compact" onClick={() => editTranscript(outcome.text)}>
                  Edit transcript
                </button>
              )}
              <button type="button" id="retry" className="btn-secondary-arch btn-compact" onClick={() => {
                focusNext.current = true
                setTypingOpen(false)
                setTypedReply('')
                onRetryTurn()
              }}>
                {meaningOnly ? 'Try in ' + languages[lang][0] : 'Try again'}
              </button>
              {replayActions}
            </div>
          </div>
        )}

        {finished && (
          <div id="finish" className="finish-panel">
            <p className="finish-summary">
              {meta.finishSummary}
              {sceneId === 'chai' && <> <a href="./?scene=agent&amp;tea=both">Can you check Mohan’s bill for two teas in Hindi?</a></>}
            </p>
            <div className="finish-phrases">
              {lesson.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  className="finish-phrase-row"
                  onClick={e => playFrom(e.currentTarget, () => onPlayExample(i))}
                >
                  <span className="col-num">{i + 1}</span>
                  <span>
                    <strong lang={practiceTag}>{r.phonetic}</strong>
                    <span className="finish-native" lang={tag(lang)}>{r.model}</span>
                  </span>
                  <span className="finish-play-cue">{modelLoading === i ? 'Cancel' : modelPlaying === i ? 'Stop' : 'Listen'}</span>
                </button>
              ))}
            </div>

            <div className="outcome-actions">
              <button type="button" id="card" className="btn-primary-arch btn-compact" onClick={onDownloadCard}>
                Save phrase card
              </button>
              <button type="button" id="nextScene" className="btn-secondary-arch btn-compact" onClick={onNextScene}>
                Next · {nextSceneMeta.shortName}
              </button>
              <button type="button" id="restart" className="btn-ghost-link" onClick={() => {
                focusNext.current = true
                onRestartScene()
              }}>
                Play again
              </button>
              <button type="button" id="copy" className="btn-ghost-link" onClick={onCopyResult}>
                Copy result
              </button>
              <button
                type="button"
                id="review"
                className="btn-ghost-link"
                aria-expanded={abOpen}
                onClick={() => setAbOpen(v => !v)}
              >
                Quick A/B
              </button>
              <button type="button" id="openFullLab" className="btn-ghost-link" onClick={onOpenLab}>
                Voice Lab
              </button>
            </div>

            {abOpen && (
              <div className="inline-ab-box">
                <select value={abStep} onChange={e => setAbStep(Number(e.target.value))} aria-label="Choose line to compare">
                  {lesson.map((r, i) => <option key={i} value={i}>{i + 1}. {r.title}</option>)}
                </select>
                <div className="outcome-actions">
                  <button type="button" className="btn-secondary-arch btn-compact" onClick={e => playFrom(e.currentTarget, () => onPlayCompare(abStep, 'clear'))}>{compareLoading === 'clear' ? 'Cancel' : comparePlaying === 'clear' ? 'Stop' : 'Play'} Textbook</button>
                  <button type="button" className="btn-secondary-arch btn-compact" onClick={e => playFrom(e.currentTarget, () => onPlayCompare(abStep, 'street'))}>{compareLoading === 'street' ? 'Cancel' : comparePlaying === 'street' ? 'Stop' : 'Play'} Street</button>
                  {clearMs && streetMs && (
                    <span className="ab-delta">
                      Textbook {clearMs} ms · Street {streetMs} ms (Δ {streetMs - clearMs >= 0 ? '+' : ''}{streetMs - clearMs} ms)
                    </span>
                  )}
                </div>
                {clearMs && streetMs && (
                  <div className="outcome-actions">
                    {(['clear', 'street', 'same'] as const).map(v => (
                      <button
                        key={v}
                        type="button"
                        className="btn-ghost-link"
                        aria-pressed={abVote === v}
                        onClick={() => setAbVote(v)}
                      >
                        {v === 'clear' ? 'Textbook clearer' : v === 'street' ? 'Street clearer' : 'No difference'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

      </div>

      {!finished && (
        <div className="reply-controls">
          <div className="record-or-type">
            {!outcome && !typingOpen && <button type="button" className="text-tool choice-toggle" id="chooseReply"
              aria-controls="replyOptions" aria-expanded={showChoices} disabled={replyLocked}
              onClick={event => {
                if (!showChoices || event.detail === 0) focusChoice.current = true
                setShowChoices(v => !v)
              }}>
              {showChoices ? 'Hide lines' : 'All 3 lines'}
              <svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="m3 6 5 5 5-5" />
              </svg>
            </button>}
            <button
                type="button"
                id="mic"
                className={`text-tool ${isRecording ? 'is-recording' : ''}`}
                data-live={String(isRecording)}
                onPointerDown={handleMicDown}
                onPointerUp={handleMicUp}
                onPointerCancel={handleMicUp}
                onClick={handleMicClick}
                disabled={busy && !isRecording}
                aria-label={isRecording ? 'Stop listening' : micPending ? 'Cancel microphone'
                  : isLiveApi ? 'Hold to speak or tap to record. Sends your reply to Sarvam.'
                    : 'Hold to speak or tap to practise on this device.'}
              >
                {isRecording ? (
                  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                    <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5 11a7 7 0 0 0 14 0" />
                    <line x1="12" y1="18" x2="12" y2="21.5" />
                    <line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
                  </svg>
                )}
                <span>{isRecording ? 'Stop listening' : micPending ? 'Cancel microphone' : 'Hold to speak'}</span>
            </button>
            <button type="button" id="type" className="text-tool" disabled={replyLocked}
              aria-expanded={!outcome && typingOpen}
              onClick={() => outcome ? editTranscript(outcome.text) : setTypingOpen(v => !v)}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8" />
              </svg>
              Type
            </button>
          </div>
          {isLiveApi && <p id="reply-disclosure">{typingOpen && hasHint
            ? 'The exact hint stays here. Other typed replies go to Sarvam.'
            : 'Sarvam checks your voice and typed replies.'}</p>}
        </div>
      )}

      <span className="visually-hidden" role="status">{loading ? 'Loading voice…' : ''}</span>
      {notice && <p id="notice" className="lesson-notice" role="status">{notice}</p>}
      {step === 0 && !outcome && !finished && !replyLocked && !typingOpen && !packSaving && (
        sceneId === 'chai' ? (
          <a className="text-tool scene-challenge" id="billChallenge" href={'./?scene=agent&tea=both&hints=' + hints}>
            Check Mohan’s bill for two teas{lang !== 'hi' && ' in Hindi'}
          </a>
        ) : sceneId === 'auto' ? (
          <a className="text-tool scene-challenge" id="fareChallenge" href={'./?scene=fare&speak=' + lang + '&hints=' + hints}>
            Catch the fare after Ravi’s pause
          </a>
        ) : null
      )}
    </section>
      <div className="lesson-utilities" role="group" aria-label="Practice tools">
            <button
              type="button"
              id="saveOfflineAction"
              disabled={packSaving}
              className="text-tool"
              onClick={onSaveOfflinePack}
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 4v11" />
                <path d="M7.5 11.5L12 16l4.5-4.5" />
                <path d="M5 19.5h14" />
              </svg>
              <span>{packSavedLabel}</span>
            </button>
        <button type="button" id="openScannerBtn" className="text-tool" onClick={onOpenScanner}>Scan menu</button>
        <button type="button" id="openPractice" className="text-tool" onClick={onOpenPractice}>Street practice</button>
        {sceneId === 'auto'
          ? <a href="./watch/fare/" className="text-tool" target="_blank" rel="noopener">Watch The Fare</a>
          : sceneId === 'chai'
            ? <a href="./watch/bill/" className="text-tool" target="_blank" rel="noopener">Watch Check the Bill</a>
            : <a href="./watch/" className="text-tool" target="_blank" rel="noopener">Watch the film</a>}
        <button type="button" id="help" className="text-tool" onClick={onOpenHelp}>Help</button>
        <span className="author-line">By <a href="https://ibrahimsultan.com/" target="_blank" rel="noopener">Ibrahim Sultan</a></span>
      </div>
    </>
  )
}
