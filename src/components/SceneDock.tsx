import React, { useLayoutEffect, useRef, useState } from 'react'
import { EditorialWaveform } from './EditorialWaveform'
import { SCENES, SCENE_IDS } from '../scenes.js'
import { languages } from '../languages.js'
import diagnostics from '../diagnostics.json'
import guides from '../guides.json'
import type {
  DeliveryMode,
  DialogueOption,
  HintLangCode,
  LangCode,
  LessonRow,
  LiveTurnResponse,
  PrismSummary,
  SceneId,
  VerdictResult
} from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)

const EDITORIAL_HEADINGS: Record<SceneId, Array<[string, string]>> = {
  chai: [
    ['Order one cutting chai,', 'less sugar.'],
    ['Go easy on the sugar,', 'polite and local.'],
    ['Ask for the total,', 'wrap up warmly.']
  ],
  auto: [
    ['Ask the driver to go', 'by the meter.'],
    ['Hold firm on the meter,', 'politely and calmly.'],
    ['Confirm your drop', 'near the metro.']
  ],
  pharmacy: [
    ['Ask for the medicine', 'and fever relief.'],
    ['Check what you heard', 'about food.'],
    ['Ask for the total', 'and printed bill.']
  ]
}

interface SceneDockProps {
  sceneId: SceneId
  lang: LangCode
  hints: HintLangCode
  lesson: LessonRow[]
  step: number
  mode: DeliveryMode
  speed: number
  busy: boolean
  isRecording: boolean
  micPending: boolean
  isPlayingAudio: boolean
  audioProgress: number
  isLiveApi: boolean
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
  packSavedLabel: string
  durationsMap: Map<string, number>
  onSelectMode: (mode: DeliveryMode) => void
  onTogglePlayLine: () => void
  onSelectOption: (idx: number) => void
  onSubmitPhrase: (text: string, optionMeta?: DialogueOption) => void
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
  mode,
  busy,
  isRecording,
  micPending,
  isPlayingAudio,
  audioProgress,
  isLiveApi,
  notice,
  options,
  selectedOptIdx,
  outcome,
  finished,
  hasLocalRecording,
  packSavedLabel,
  durationsMap,
  onSelectMode,
  onTogglePlayLine,
  onSelectOption,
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
  const [typingOpen, setTypingOpen] = useState(false)
  const [typedReply, setTypedReply] = useState('')
  const [abOpen, setAbOpen] = useState(false)
  const [abStep, setAbStep] = useState(0)
  const [abVote, setAbVote] = useState<string | null>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const holdTimerRef = useRef<number | null>(null)
  const heldLongRef = useRef(false)
  const suppressNextClickRef = useRef(false)

  const meta = SCENES[sceneId]
  const row = lesson[step] || lesson[0]
  const [headMain, headEm] = EDITORIAL_HEADINGS[sceneId][step] || [row.title, '']
  const kickerMap: Record<SceneId, string> = {
    chai: 'MUMBAI · SCENE 01',
    auto: 'BENGALURU · SCENE 02',
    pharmacy: 'PHARMACY · SCENE 03'
  }
  const activeBarIdx = sceneId === 'chai' ? 0 : sceneId === 'auto' ? 1 : 2

  const focusNext = useRef(false)
  const wasShowingResult = useRef(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const outcomeRef = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    setTypingOpen(false)
    setTypedReply('')
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current)
      heldLongRef.current = false
      suppressNextClickRef.current = false
    }
  }, [sceneId, step, lang])

  useLayoutEffect(() => {
    if (focusNext.current) {
      focusNext.current = false
      titleRef.current?.focus()
    } else if (outcome && !wasShowingResult.current && !document.querySelector('dialog[open]')) {
      outcomeRef.current?.focus()
    }
    wasShowingResult.current = Boolean(outcome)
  }, [outcome, finished, step])

  const handleOptionKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (busy || isRecording || micPending) return
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : options.length - 1
      onSelectOption(next)
      optionRefs.current[next]?.focus()
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      const next = (idx + 1) % options.length
      onSelectOption(next)
      optionRefs.current[next]?.focus()
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = (idx - 1 + options.length) % options.length
      onSelectOption(prev)
      optionRefs.current[prev]?.focus()
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (idx === selectedOptIdx) {
        onSubmitPhrase(options[idx].phrase, options[idx])
      } else {
        onSelectOption(idx)
      }
    }
  }

  const handleOptionClick = (idx: number) => {
    if (busy || isRecording || micPending) return
    if (idx === selectedOptIdx) {
      onSubmitPhrase(options[idx].phrase, options[idx])
    } else {
      onSelectOption(idx)
    }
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
  const editTranscript = (text: string) => {
    onRetryTurn()
    setTypedReply(text)
    setTypingOpen(true)
  }

  const cultureTip = sceneId === 'chai'
    ? (diagLang?.culturalNote as string | undefined)
    : (diagnostics.sceneNotes as unknown as Record<string, Record<string, string>>)?.[sceneId]?.[String(step)]

  const nonEnglishGoal = sceneId === 'chai' && hints !== 'en'
    ? (guides as Record<string, string[]>)[hints]?.[step * 2]
    : null

  const nextSceneIdx = (SCENE_IDS.indexOf(sceneId) + 1) % SCENE_IDS.length
  const nextSceneMeta = SCENES[SCENE_IDS[nextSceneIdx] as SceneId]

  const stampLabel = (() => {
    if (!outcome) return ''
    const passMap: Record<SceneId, string[]> = {
      chai: ['CUTTING ORDERED', 'LESS SUGAR · ✓', 'SERVED · ₹10'],
      auto: ['METER ASKED', 'METER ON · ₹30', 'METRO DROP · ✓'],
      pharmacy: ['REQUEST HEARD', 'TIMING REPEATED', 'GST BILL · ₹32']
    }
    const wrongMap: Record<SceneId, string[]> = {
      chai: ['CHECK ORDER', 'LESS SUGAR?', 'ASK THE PRICE'],
      auto: ['HOLD FIRM · METER', 'METER ONLY', 'CONFIRM METRO'],
      pharmacy: ['ASK AGAIN', 'LISTEN AGAIN', 'ASK FOR BILL']
    }
    return (outcome.verdict.pass ? passMap : wrongMap)[sceneId]?.[step] || (outcome.verdict.pass ? 'VERIFIED' : 'TRY AGAIN')
  })()

  const clearMs = durationsMap.get(`${sceneId}/${lang}/${abStep}/clear`)
  const streetMs = durationsMap.get(`${sceneId}/${lang}/${abStep}/street`)

  return (
    <section className="editorial-dock" aria-label="Lesson console">
      {/* LEFT SECTION (~32%): Scene Kicker, Progress, Editorial Heading, Delivery & Real PCM Waveform */}
      <div className="dock-left">
        <div className="dock-kicker-row">
          <span className="dock-kicker">{kickerMap[sceneId]}</span>
          <div className="scene-progress" role="img" aria-label={`Scene ${activeBarIdx + 1} of 3, turn ${step + 1} of 3`}>
            {[0, 1, 2].map(i => (
              <span
                key={i}
                className={`progress-bar ${i === activeBarIdx ? 'is-scene' : ''} ${i <= step && finished ? 'is-done' : ''}`}
                data-active={String(step > 0 ? i <= step : i === activeBarIdx)}
              />
            ))}
          </div>
        </div>

        <h1 ref={titleRef} id="title" className="dock-heading" tabIndex={-1}>
          {finished ? (
            <>
              {meta.finishTitle}
              <em> {languages[lang][0]} · 3/3</em>
            </>
          ) : (
            <>
              <span className="heading-line">{headMain}</span>{' '}
              <em className="heading-italic">{headEm}</em>
            </>
          )}
        </h1>

        {sceneId === 'pharmacy' && (
          <p className="dock-hint-sub">Language practice only. Ask a pharmacist about your medicine.</p>
        )}
        {nonEnglishGoal && !finished && (
          <p className="dock-hint-sub" lang={tag(hints)}>{nonEnglishGoal}</p>
        )}

        <div className="dock-audio-strip">
          <div className="delivery-toggle" role="group" aria-label="Voice delivery style">
            <button
              type="button"
              data-mode="clear"
              aria-pressed={mode === 'clear'}
              className={`delivery-btn ${mode === 'clear' ? 'is-active' : ''}`}
              onClick={() => onSelectMode('clear')}
              disabled={busy}
            >
              Textbook
            </button>
            <span className="hairline-v-mini" aria-hidden="true" />
            <button
              type="button"
              data-mode="street"
              aria-pressed={mode === 'street'}
              className={`delivery-btn ${mode === 'street' ? 'is-active' : ''}`}
              onClick={() => onSelectMode('street')}
              disabled={busy}
            >
              Street
            </button>
          </div>

          <EditorialWaveform
            sceneId={sceneId}
            lang={lang}
            step={step}
            mode={mode}
            progress={audioProgress}
            isPlaying={isPlayingAudio}
            onTogglePlay={onTogglePlayLine}
            playLabel={`Hear ${meta.vendor} in ${mode === 'street' ? 'Street' : 'Textbook'} delivery`}
          />
        </div>

        {notice && (
          <p
            id="notice"
            className={`dock-notice ${/^(Loading|Saving|Saved|Listening|Checking|Copied|Ordering|Running)/i.test(notice) ? 'is-calm' : ''}`}
            role="status"
          >
            {notice}
          </p>
        )}
      </div>

      {/* CENTER-RIGHT SECTION (~68%): 3 Equal-Width Editorial Columns (or Turn Outcome / Finish) + Action Bar */}
      <div className="dock-right">
        {!outcome && !finished && (
          <>
            <div
              className="dialogue-columns"
              role="listbox"
              aria-label="Choose a phrase to practise or press Enter to reply"
            >
              {options.map((opt, idx) => {
                const isSelected = idx === selectedOptIdx
                return (
                  <button
                    key={`${sceneId}-${lang}-${step}-${idx}`}
                    ref={el => { optionRefs.current[idx] = el }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`dialogue-col ${isSelected ? 'is-selected' : ''}`}
                    title={isSelected ? 'Tap again or press Enter to send this reply' : 'Select this phrase'}
                    onClick={() => handleOptionClick(idx)}
                    onKeyDown={e => handleOptionKeyDown(e, idx)}
                    tabIndex={isSelected ? 0 : -1}
                    disabled={busy}
                  >
                    <span className="col-num">{opt.numberLabel}</span>
                    <span className="col-content">
                      <span className="col-phrase">{opt.phrase}</span>
                      <span className="col-meaning">{opt.meaning}</span>
                    </span>
                  </button>
                )
              })}
            </div>

            {typingOpen && (
              <form id="answer" className="inline-type-form" onSubmit={handleFormSubmit}>
                <label htmlFor="input" className="visually-hidden">Type your reply</label>
                <input
                  id="input"
                  type="text"
                  maxLength={200}
                  dir="auto"
                  autoComplete="off"
                  placeholder={`Type in ${languages[lang][0]} or Romanized (e.g. ${row.phonetic})`}
                  value={typedReply}
                  onChange={e => setTypedReply(e.target.value)}
                  disabled={busy}
                  autoFocus
                />
                <button type="submit" id="send" className="btn-primary-arch btn-compact" disabled={busy}>
                  Send
                </button>
                <button type="button" className="btn-ghost-link" onClick={() => setTypingOpen(false)}>
                  Cancel
                </button>
              </form>
            )}
          </>
        )}

        {outcome && !finished && (
          <div id="result" className="outcome-panel" aria-live="polite">
            <div className="outcome-header">
              <span className={`editorial-stamp ${outcome.verdict.pass ? 'is-pass' : 'is-wrong'}`}>
                {stampLabel}
              </span>
              <h2 ref={outcomeRef} id="outcome" className="outcome-title" tabIndex={-1}>
                {outcome.verdict.pass ? row.english : 'Try it another way'}
              </h2>
              <span className="outcome-model" lang={tag(lang)}>
                {row.model} · <em>{row.phonetic}</em>
              </span>
            </div>

            <p id="feedback" className="outcome-feedback">{outcome.verdict.feedback}</p>

            <p className="reply-source">
              <strong>{recognise ? 'Heard' : 'Your reply'}</strong>{' '}
              <bdi lang={tag(lang)}>{outcome.text}</bdi>
              {outcome.verdict.style === 'example' && ' · Checked against saved phrases'}
            </p>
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
            {cultureTip && <p className="culture-inline">{cultureTip}</p>}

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
                  {step === 2 ? meta.finishAction : 'Next step →'}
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
                Try again
              </button>
              <button type="button" id="example" className="btn-ghost-link" onClick={() => onPlayExample(step)}>
                Hear phrase
              </button>
              {hasLocalRecording && (
                <button type="button" id="shadow" className="btn-ghost-link" onClick={onShadowCompare}>
                  Compare my voice
                </button>
              )}
            </div>
          </div>
        )}

        {finished && (
          <div id="finish" className="finish-panel">
            <p className="finish-summary">{meta.finishSummary}</p>
            <div className="finish-phrases">
              {lesson.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  className="finish-phrase-row"
                  onClick={() => onPlayExample(i)}
                >
                  <span className="col-num">0{i + 1}</span>
                  <span>
                    <strong>{r.phonetic}</strong>
                    <span className="finish-native" lang={tag(lang)}>{r.model}</span>
                  </span>
                  <span className="finish-play-cue">Listen</span>
                </button>
              ))}
            </div>

            <div className="outcome-actions">
              <button type="button" id="card" className="btn-primary-arch btn-compact" onClick={onDownloadCard}>
                Save phrase card
              </button>
              <button type="button" id="nextScene" className="btn-secondary-arch btn-compact" onClick={onNextScene}>
                Next: {nextSceneMeta.shortName} →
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
                  <button type="button" className="btn-secondary-arch btn-compact" onClick={() => onPlayCompare(abStep, 'clear')}>Play Textbook</button>
                  <button type="button" className="btn-secondary-arch btn-compact" onClick={() => onPlayCompare(abStep, 'street')}>Play Street</button>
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

        {/* ACTION BAR: Hold to speak | Save offline pack | 10 Indian languages · By Ibrahim Sultan */}
        <div className="dock-action-bar">
          <div className="action-buttons">
            {!finished && (
              <button
                type="button"
                id="mic"
                className={`btn-primary-arch ${isRecording ? 'is-recording' : ''}`}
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
            )}

            <button
              type="button"
              id="saveOfflineAction"
              className="btn-secondary-arch"
              onClick={onSaveOfflinePack}
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 4v11" />
                <path d="M7.5 11.5L12 16l4.5-4.5" />
                <path d="M5 19.5h14" />
              </svg>
              <span>{packSavedLabel}</span>
            </button>
          </div>

          <div className="dock-colophon">
            <button
              type="button"
              id="openScannerBtn"
              className="colophon-link"
              onClick={onOpenScanner}
              title="Scan a street menu photo with Sarvam Document AI"
            >
              Scan menu
            </button>
            <span className="colophon-dot" aria-hidden="true">·</span>
            <button
              type="button"
              id="type"
              className="colophon-link"
              onClick={() => setTypingOpen(v => !v)}
              title="Type a custom reply"
            >
              Type
            </button>
            <span className="colophon-dot" aria-hidden="true">·</span>
            <button
              type="button"
              id="help"
              className="colophon-link"
              onClick={onOpenHelp}
            >
              Help
            </button>
            <span className="colophon-dot" aria-hidden="true">·</span>
            <span className="colophon-credit">
              10 Indian languages · By{' '}
              <a href="https://ibrahimsultan.com/" target="_blank" rel="noopener">Ibrahim Sultan</a>
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
