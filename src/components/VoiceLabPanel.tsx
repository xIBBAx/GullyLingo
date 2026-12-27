import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import '../styles/practice.css'
import { RepairRound, DubComparison } from './PracticeDesk'
import { Hear } from './Hear'
import { SceneFrame } from './SceneFrame'
import { VendorExample } from './VendorExample'
import { WhoFinished } from './WhoFinished'
import { revealDetails } from './revealDetails'
import { counterQuestion, counterTurn, counterTextLang } from '../counter-dialogue.js'
import { CityPractice } from './CityPractice'
import { requestPracticeAudio } from './pocketOffline'
import { recentDialogue } from '../vendor-dialogue.js'
import { CinematicStage } from '../stage/CinematicStage'
import { BetaFieldReport } from './BetaFieldReport'
import { PausePractice } from './PausePractice'
import { FarePractice } from './FarePractice'
import { TurnPractice } from './TurnPractice'
import { languages } from '../languages.js'
import { getLesson } from '../lesson.js'
import { SCENES } from '../scenes.js'
import { analyzeWavBuffer } from '../waveform.js'
import { base64WavToBlob } from '../api.js'
import waveformsData from '../media/waveforms.json'
import { DiagnosticsEvidence } from './DiagnosticsEvidence'
import type { DeliveryMode, HintLangCode, LabPanelId, LabSubTabId, LangCode, SceneAnimState, SceneId, WavAnalysis } from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)
const tools = [
  ['agent', 'Street practice'],
  ['prosody', 'Dubbing'],
  ['diagnostics', 'Transcripts'],
  ['report', 'Field report'],
  ['scanner', 'Scan a menu']
] as const

interface PrecomputedWave {
  c: number
  s: number
  p: number[]
}
const PRECOMPUTED = waveformsData as Record<string, PrecomputedWave>

interface ApiClientLike {
  postJson: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number; cache: string }>
  fetchWav: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ blob: Blob; latencyMs: number; cache: string }>
}

interface VoiceLabPanelProps {
  api: ApiClientLike
  isLive: boolean
  activeSubTab: LabSubTabId
  panel: LabPanelId | null
  focusPractice: boolean
  onChangeSubTab: (sub: LabSubTabId, panel?: LabPanelId) => void
  defaultScene: SceneId
  defaultLang: LangCode
  onLanguageChange: (next: LangCode) => void
  hints: HintLangCode
  headerOverlay?: React.ReactNode
  isPlayingAudio: boolean
  onPlaySceneClip: (sceneId: SceneId, lang: LangCode, step: number, mode: DeliveryMode,
    after?: () => void, onError?: (message: string) => void) => Promise<ArrayBuffer | undefined>
  onPlayBlobUrl: (url: string, preserve?: boolean, onError?: (message: string) => void, after?: () => void) => void
  watchAudioStop: (listener: () => void) => () => void
  onStopAudio: () => void
  onOpenScannerModal: () => void
}

interface LabWaveDisplay {
  peaks: number[]
  startFrac: number
  endFrac: number
  clipMs: number
  silenceMs: number
  sourceNote: string
}

function buildDisplayFromPrecomputed(key: string): LabWaveDisplay {
  const entry = PRECOMPUTED[key] || PRECOMPUTED['chai/hi/0/street']
  const silenceMs = Math.max(0, entry.c - entry.s)
  const speechFrac = entry.c > 0 ? Math.min(1, entry.s / entry.c) : 0.8
  // Find first/last bar above quiet floor so Speech vs Silence bars match real energy distribution
  let first = 0
  let last = entry.p.length - 1
  for (let i = 0; i < entry.p.length; i++) {
    if (entry.p[i] >= 12) { first = i; break }
  }
  for (let i = entry.p.length - 1; i >= 0; i--) {
    if (entry.p[i] >= 12) { last = i; break }
  }
  const startFrac = first / entry.p.length
  const endFrac = Math.min(1, Math.max(startFrac + speechFrac * 0.6, (last + 1) / entry.p.length))
  return {
    peaks: entry.p,
    startFrac,
    endFrac,
    clipMs: entry.c,
    silenceMs,
    sourceNote: 'Measured PCM'
  }
}

function buildDisplayFromAnalysis(a: WavAnalysis, note: string): LabWaveDisplay {
  const bars = 40
  const peaks: number[] = []
  for (let i = 0; i < bars; i++) {
    const start = Math.floor((i * a.peaks.length) / bars)
    const end = Math.max(start + 1, Math.floor(((i + 1) * a.peaks.length) / bars))
    let m = 0
    for (let j = start; j < end; j++) if (a.peaks[j] > m) m = a.peaks[j]
    peaks.push(Math.max(5, Math.min(99, Math.round(m * 100))))
  }
  return {
    peaks,
    startFrac: a.startFrac,
    endFrac: a.endFrac,
    clipMs: a.clipMs,
    silenceMs: a.paddingMs,
    sourceNote: note
  }
}

const LabWaveSvg: React.FC<{ data: LabWaveDisplay; label: string }> = ({ data, label }) => {
  const w = 236
  const h = 44
  const n = data.peaks.length
  const step = w / n
  return (
    <svg className="lab-wave-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      {data.peaks.map((amp, i) => {
        const frac = i / n
        const isSpeech = frac >= data.startFrac && frac <= data.endFrac
        const barH = Math.max(3, (amp / 100) * (h - 6))
        const y = (h - barH) / 2
        const x = i * step + step * 0.5
        return (
          <line
            key={i}
            x1={x}
            x2={x}
            y1={y}
            y2={y + barH}
            stroke={isSpeech ? 'var(--ink)' : 'var(--hairline-strong)'}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        )
      })}
    </svg>
  )
}

function focusPracticeTitle() {
  const target = document.getElementById('repairTitle')
  target?.focus({ preventScroll: true })
  window.scrollTo(0, 0)
  if (target && target.getBoundingClientRect().bottom > window.innerHeight) {
    target.scrollIntoView({ block: 'nearest' })
  }
}

function focusTool(panel: LabPanelId) {
  const id = { dubbing: 'dubTitle', diagnostics: 'diagnosticsTitle', city: 'coworkCoachHeading' }[panel]
  const title = document.getElementById(id)
  title?.focus({ preventScroll: true })
  if (panel === 'city') {
    title?.closest('.lab-drawer-panel')?.querySelector('.subnav-tabs')?.scrollIntoView({ block: 'start' })
  } else {
    window.scrollTo(0, 0)
  }
  title?.scrollIntoView({ block: 'nearest' })
}

export const VoiceLabPanel: React.FC<VoiceLabPanelProps> = ({
  api,
  isLive,
  activeSubTab,
  panel,
  focusPractice,
  onChangeSubTab,
  defaultScene,
  defaultLang,
  onLanguageChange,
  hints,
  headerOverlay,
  isPlayingAudio,
  onPlaySceneClip,
  onPlayBlobUrl,
  watchAudioStop,
  onStopAudio,
  onOpenScannerModal
}) => {
  const [labScene, setLabScene] = useState<SceneId>(defaultScene)
  const labLang = defaultLang
  const [labStep, setLabStep] = useState(0)
  const [showScenePicker, setShowScenePicker] = useState(false)
  const initialSection = useRef(activeSubTab)
  const drawerOpen = activeSubTab === 'agent' || panel !== null
  const selectedTool = panel === 'diagnostics' ? panel : activeSubTab
  const savedPanel = panel === 'diagnostics' || panel === 'dubbing'

  const labRows = useMemo(() => getLesson(labLang, labScene) as Array<{ title: string; line: string; latin: string; phonetic: string; questionOnly?: boolean }>, [labLang, labScene])
  // These waveforms and line-* recordings belong to the vendor's prompt.
  const [customPhrase, setCustomPhrase] = useState(() => labRows[0].line)
  const [playback, setPlayback] = useState<{ delivery: DeliveryMode; pair: boolean } | null>(null)
  const comparisonId = useRef(0)
  const [usingCustomAudio, setUsingCustomAudio] = useState(false)
  const [customBusy, setCustomBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const benchStatus = useRef<HTMLParagraphElement>(null)
  const [liveWavePair, setLiveWavePair] = useState<{ clear: LabWaveDisplay; street: LabWaveDisplay } | null>(null)
  const [decodedSceneWaves, setDecodedSceneWaves] = useState<Record<string, LabWaveDisplay>>({})
  const customClipsRef = useRef<{ clear: string | null; street: string | null }>({ clear: null, street: null })

  const [agentScene, setAgentScene] = useState<SceneId>(defaultScene)
  const [agentMessages, setAgentMessages] = useState<Array<{ id: number; role: string; text: string; gloss?: string; kind: 'user' | 'vendor' }>>([])
  const [agentHistory, setAgentHistory] = useState<Array<{ role: string; content: string }>>([])
  const [agentInput, setAgentInput] = useState('')
  const [agentStatus, setAgentStatus] = useState('')
  const [agentBusy, setAgentBusy] = useState(false)
  const agentToken = useRef(0)
  const lastTurnId = useRef(0)
  const feed = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!agentMessages.length) return
    const frame = requestAnimationFrame(() => {
      const last = feed.current?.lastElementChild
      const form = document.getElementById('agentForm')
      if (!last || !form || document.hidden) return
      const view = window.visualViewport?.height ?? window.innerHeight
      const next = form.getBoundingClientRect()
      // A late remote reply should not pull someone back from another exercise.
      if (agentScene !== 'pharmacy' && !form.contains(document.activeElement) &&
          (next.bottom < 0 || last.getBoundingClientRect().top > view * 2)) return
      last.scrollIntoView({ block: 'nearest' })
      // Keep the keyboard target in view along with the answer on small phones.
      const tall = form.getBoundingClientRect().bottom - last.getBoundingClientRect().top
      if (tall + 120 <= view || form.contains(document.activeElement)) {
        form.scrollIntoView({ block: 'nearest' })
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [agentMessages, agentScene])

  const releaseComparison = () => {
    ++comparisonId.current
    for (const url of Object.values(customClipsRef.current)) if (url) URL.revokeObjectURL(url)
    customClipsRef.current = { clear: null, street: null }
  }

  const resetComparison = (text: string) => {
    onStopAudio()
    releaseComparison()
    setPlayback(null)
    setCustomPhrase(text)
    setStatusMsg('')
    setUsingCustomAudio(false)
    setLiveWavePair(null)
    setCustomBusy(false)
  }

  useEffect(() => {
    resetComparison(labRows[labStep].line)
    return releaseComparison
  }, [labLang, labScene, labStep])

  useEffect(() => {
    if (activeSubTab === 'report') {
      window.scrollTo(0, 0)
      if (initialSection.current !== 'report') document.querySelector<HTMLElement>('.report-title')?.focus({ preventScroll: true })
    }
    if (activeSubTab === 'turn' && initialSection.current !== 'turn') {
      const title = document.getElementById('turnTitle')
      title?.focus({ preventScroll: true })
      if (title && title.getBoundingClientRect().bottom > innerHeight) {
        title.scrollIntoView({ block: 'start', behavior: 'instant' })
      }
    }
    setCustomBusy(false)
    setPlayback(null)
    return () => { ++comparisonId.current }
  }, [activeSubTab])

  useEffect(() => {
    if (drawerOpen && panel !== 'diagnostics') requestPracticeAudio()
  }, [drawerOpen, panel])

  useLayoutEffect(() => {
    if (!panel) return
    const frame = requestAnimationFrame(() => focusTool(panel))
    return () => cancelAnimationFrame(frame)
  }, [panel])

  const resetVendor = () => {
    agentToken.current++
    setAgentMessages([])
    setAgentHistory([])
    setAgentInput('')
    setAgentStatus('')
    setAgentBusy(false)
  }

  useEffect(() => {
    resetVendor()
    return () => { agentToken.current++ }
  }, [agentScene, labLang, activeSubTab])

  useEffect(() => {
    const directVisit = initialSection.current === activeSubTab
    initialSection.current = activeSubTab
    if (panel || !drawerOpen || activeSubTab !== 'agent' || (directVisit && !focusPractice)) return
    const frame = requestAnimationFrame(focusPracticeTitle)
    return () => cancelAnimationFrame(frame)
  }, [drawerOpen, activeSubTab, focusPractice, panel])

  const clearKey = `${labScene}/${labLang}/${labStep}/clear`
  const streetKey = `${labScene}/${labLang}/${labStep}/street`

  const clearDisplay = useMemo(
    () => (usingCustomAudio && liveWavePair ? liveWavePair.clear : decodedSceneWaves[clearKey] || buildDisplayFromPrecomputed(clearKey)),
    [usingCustomAudio, liveWavePair, decodedSceneWaves, clearKey]
  )
  const streetDisplay = useMemo(
    () => (usingCustomAudio && liveWavePair ? liveWavePair.street : decodedSceneWaves[streetKey] || buildDisplayFromPrecomputed(streetKey)),
    [usingCustomAudio, liveWavePair, decodedSceneWaves, streetKey]
  )

  const displayedPrompt = labRows[labStep]
  const sceneInput = [displayedPrompt.line, displayedPrompt.latin].includes(customPhrase.trim())
  const hasPair = sceneInput || usingCustomAudio
  const playing = (delivery: DeliveryMode) => playback?.delivery === delivery
  const comparing = customBusy || playback?.pair
  const voiceName = (delivery: DeliveryMode) => delivery === 'clear' ? 'Textbook' : 'Street'
  const position = playback?.pair ? (playback.delivery === 'clear' ? ' · 1 of 2' : ' · 2 of 2') : ''
  const playbackStatus = playback
    ? `${isPlayingAudio ? 'Playing' : 'Loading'} ${voiceName(playback.delivery)}${position}`
    : statusMsg

  useEffect(() => {
    const line = benchStatus.current
    const button = document.getElementById('synthCustomBtn')?.getBoundingClientRect()
    if (!line || !button || !playbackStatus || button.top < 0 || button.bottom > innerHeight) return
    if (line.getBoundingClientRect().bottom > innerHeight) line.scrollIntoView({ block: 'nearest' })
  }, [playbackStatus])

  // The shared player calls after only on a natural end. Stopping or leaving
  // this screen cancels its callback, even if a clip is still being fetched.
  const playDelivery = async (delivery: DeliveryMode, pair: boolean, request: number) => {
    if (request !== comparisonId.current || document.hidden) return
    const after = pair && delivery === 'clear' ? () => { void playDelivery('street', true, request) } : undefined
    const failed = (message: string) => {
      if (request !== comparisonId.current) return
      const label = voiceName(delivery)
      setStatusMsg(message.startsWith('Tap') ? `Tap play to hear ${label}.` : `${label} audio unavailable. Check your connection and try again.`)
    }
    const url = customClipsRef.current[delivery]
    const sceneClip = url ? null : onPlaySceneClip(labScene, labLang, labStep, delivery, after, failed)
    if (url) onPlayBlobUrl(url, false, failed, after)
    setPlayback({ delivery, pair })
    watchAudioStop(() => setPlayback(null))
    const buf = await sceneClip
    if (buf && request === comparisonId.current) {
      try {
        const a = analyzeWavBuffer(buf) as WavAnalysis
        const key = `${labScene}/${labLang}/${labStep}/${delivery}`
        setDecodedSceneWaves(prev => ({ ...prev, [key]: buildDisplayFromAnalysis(a, 'Decoded WAV') }))
      } catch {}
    }
  }

  const handlePlayDelivery = (delivery: DeliveryMode) => {
    if (customBusy || !hasPair) return
    onStopAudio()
    if (!playing(delivery)) void playDelivery(delivery, false, ++comparisonId.current)
  }

  const handleCompareVoices = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = customPhrase.trim()
    onStopAudio()
    if (!text || comparing) return
    const request = ++comparisonId.current
    if (hasPair) {
      if (sceneInput) setStatusMsg(`Recorded ${languages[labLang][0]} prompt · ${SCENES[labScene].shortName} · Turn ${labStep + 1}`)
      await playDelivery('clear', true, request)
      return
    }
    if (!isLive) {
      setStatusMsg('Reconnect to hear your own phrase.')
      return
    }

    // A later voice, navigation or explicit stop wins over a delayed synthesis.
    const unwatch = watchAudioStop(() => {
      if (request !== comparisonId.current) return
      ++comparisonId.current
      setCustomBusy(false)
      setStatusMsg('')
    })
    setCustomBusy(true)
    setStatusMsg(`Synthesizing Textbook & Street live for ${languages[labLang][0]} via Sarvam’s latest TTS model…`)
    try {
      const [cRes, sRes] = await Promise.all([
        api.fetchWav('say-custom', { text, lang: labLang, mode: 'clear' }),
        api.fetchWav('say-custom', { text, lang: labLang, mode: 'street' })
      ])
      const [cBuf, sBuf] = await Promise.all([cRes.blob.arrayBuffer(), sRes.blob.arrayBuffer()])
      if (request !== comparisonId.current) return
      const cA = analyzeWavBuffer(cBuf) as WavAnalysis
      const sA = analyzeWavBuffer(sBuf) as WavAnalysis
      unwatch()
      customClipsRef.current.clear = URL.createObjectURL(cRes.blob)
      customClipsRef.current.street = URL.createObjectURL(sRes.blob)
      setLiveWavePair({
        clear: buildDisplayFromAnalysis(cA, `${cRes.latencyMs} ms${cRes.cache === 'hit' ? ' cache' : ''}`),
        street: buildDisplayFromAnalysis(sA, `${sRes.latencyMs} ms${sRes.cache === 'hit' ? ' cache' : ''}`)
      })
      setUsingCustomAudio(true)
      const delta = sA.clipMs - cA.clipMs
      const source = cRes.cache === 'hit' && sRes.cache === 'hit' ? 'Saved comparison'
        : cRes.cache === 'hit' || sRes.cache === 'hit' ? 'One saved and one fresh clip' : 'Synthesized live'
      setStatusMsg(delta ? `${source}. Street is ${Math.abs(delta)} ms ${delta < 0 ? 'shorter' : 'longer'}.`
        : `${source}. Both clips have the same duration.`)
      void playDelivery('clear', true, request)
    } catch (err) {
      if (request !== comparisonId.current) return
      setStatusMsg((err as { status?: number }).status === 429
        ? 'Hourly live TTS quota reached. Tap Use scene phrase to compare verified clips.'
        : 'Could not synthesize that phrase right now. Try a verified scene phrase.')
    } finally {
      unwatch()
      if (request === comparisonId.current) setCustomBusy(false)
    }
  }

  const handleUseScenePhrase = () => {
    setShowScenePicker(v => !v)
    resetComparison(labRows[labStep].line)
    setStatusMsg(`Loaded ${SCENES[labScene].shortName} (${languages[labLang][0]}) Turn ${labStep + 1}.`)
  }

  const atCounter = agentScene === 'pharmacy'
  const canReply = atCounter || isLive
  const addExchange = (text: string, role: string, reply: string, gloss: string) => {
    // Preserve the nodes of older turns when the bounded history advances.
    const id = lastTurnId.current
    lastTurnId.current += 2
    setAgentMessages(prev => [...prev.slice(-8),
      { id, role: 'You', text, kind: 'user' },
      { id: id + 1, role, text: reply, gloss, kind: 'vendor' }
    ])
    setAgentInput('')
  }

  const askMeera = (text: string) => {
    onStopAudio()
    const { vendor, reply, gloss } = counterTurn(labLang, text)
    addExchange(text, vendor, reply, gloss)
    setAgentStatus('')
  }

  const handleAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = agentInput.trim()
    if (!text || !canReply || agentBusy) return
    if (atCounter) return askMeera(text)
    onStopAudio()
    const token = ++agentToken.current
    setAgentBusy(true)
    setAgentStatus('Waiting for ' + SCENES[agentScene].vendor + '…')
    try {
      const { data } = await api.postJson('agent-turn', {
        scene: agentScene, lang: labLang, history: recentDialogue(agentHistory), utterance: text, speak: true
      }, 45000)
      if (token !== agentToken.current) return
      const reply = String(data.reply || '').trim()
      if (!reply) throw Error('Missing vendor reply')
      const gloss = String(data.gloss || '')
      const role = String(data.vendor) + (data.receipt ? ' · Scene price' : data.model === 'scene-menu' ? ' · Scene menu' : ' · 105B Conversations')
      addExchange(text, role, reply, gloss)
      setAgentHistory(prev => [...prev.slice(-8), { role: 'user', content: text }, { role: 'assistant', content: reply }])
      setAgentStatus('Spoken reply unavailable. You can still read the response.')
      if (typeof data.audioBase64 === 'string' && data.audioBase64) {
        const u = URL.createObjectURL(base64WavToBlob(data.audioBase64))
        onPlayBlobUrl(u)
        setTimeout(() => URL.revokeObjectURL(u), 30000)
        setAgentStatus('')
      }
    } catch (err) {
      if (token !== agentToken.current) return
      setAgentStatus((err as { status?: number }).status === 429 ? 'Practice limit reached. Try the saved Hindi round.' : 'No reply arrived. Your message is ready to retry.')
    } finally {
      if (token === agentToken.current) setAgentBusy(false)
    }
  }

  const stageAnim: SceneAnimState = isPlayingAudio ? 'speaking' : customBusy ? 'listening' : 'idle'

  const openReportSection = (sub: LabSubTabId | 'scanner' | 'diagnostics') => {
    if (sub === 'report') {
      onChangeSubTab('report')
      return
    }
    if (sub === 'scanner') {
      onOpenScannerModal()
      return
    }
    if (sub === 'prosody' || sub === 'diagnostics') {
      const tool = sub === 'prosody' ? 'dubbing' : 'diagnostics'
      onChangeSubTab('prosody', tool)
      if (tool === panel) focusTool(tool)
      return
    }
    // An explicit timing action must not inherit a fare exercise from the URL.
    if (sub === 'turn') {
      const url = new URL(location.href)
      if (url.searchParams.has('check')) {
        url.searchParams.delete('check')
        history.replaceState(history.state, '', url)
      }
    }
    onChangeSubTab(sub)
    if (sub === 'agent' && activeSubTab === 'agent') {
      focusPracticeTitle()
    }
  }

  const toolLinks = (after = false) => tools.map(([id, label]) => {
    const related = savedPanel && id !== 'prosody' && id !== 'diagnostics'
    if (related !== after) return null
    return (
      <button key={id} type="button" id={`subtab-${id}`}
        aria-pressed={selectedTool === id}
        className={`subnav-btn ${selectedTool === id ? 'is-active' : ''}`}
        onClick={() => openReportSection(id)}>{label}</button>
    )
  })

  if (activeSubTab === 'fare' || activeSubTab === 'turn') {
    const Round = activeSubTab === 'turn' ? TurnPractice : FarePractice
    return (
      <SceneFrame id="labView" role="tabpanel" aria-labelledby="tab-lab" header={headerOverlay}>
        <Round key={labLang} lang={labLang} hints={hints} watch={watchAudioStop} />
      </SceneFrame>
    )
  }

  if (activeSubTab === 'pause') {
    return <PausePractice
      direct={initialSection.current === 'pause' && !focusPractice}
      headerOverlay={headerOverlay}
      watch={watchAudioStop}
      back={() => onChangeSubTab('prosody')}
      openReport={() => onChangeSubTab('report')}
    />
  }

  if (activeSubTab === 'report') {
    return (
      <BetaFieldReport
        watch={watchAudioStop}
        isPlaying={isPlayingAudio}
        play={onPlayBlobUrl}
        stop={onStopAudio}
        headerOverlay={headerOverlay}
        onOpenPause={() => onChangeSubTab('pause')}
        onBackToLab={() => onChangeSubTab('prosody')}
        onOpenScanner={onOpenScannerModal}
        onOpenAgent={() => onChangeSubTab('agent')}
      />
    )
  }

  return (
    <div id="labView" className={activeSubTab === 'agent' ? 'scene-frame is-practising'
      : panel ? 'cinema-experience lab-saved' : 'cinema-experience'} role="tabpanel" aria-labelledby="tab-lab">
      {activeSubTab === 'agent' ? (
        <>
          {headerOverlay}
          <RepairRound play={onPlayBlobUrl} stop={onStopAudio} watch={watchAudioStop}
            onTimeReply={() => openReportSection('turn')}
            onOrderChange={panel === 'city' ? () => onChangeSubTab('agent') : undefined}
            stage={cue => <CinematicStage sceneId="chai" stageVariant="lab" showSubtitle={false}
              animState={stageAnim} step={0} isPlayingAudio={isPlayingAudio} headerOverlay={cue} />} />
        </>
      ) : <CinematicStage
        sceneId="lab"
        stageVariant="lab"
        showSubtitle={false}
        animState={stageAnim}
        step={labStep}
        isPlayingAudio={isPlayingAudio}
        headerOverlay={headerOverlay}
      />}

      {!drawerOpen && (<>
        <WhoFinished key={labLang} lang={labLang} watch={watchAudioStop} onReply={() => openReportSection('turn')} />

        <section className="lab-more" aria-labelledby="deliveryTitle">
          <h2 id="deliveryTitle">Textbook or street?</h2>
          <p lang={tag(labLang)}>{customPhrase}</p>
          <div className="lab-compare-grid">
            {([['clear', 'labPlayClear', clearDisplay, 'Slow and careful'], ['street', 'labPlayStreet', streetDisplay, 'How a vendor says it']] as const).map(([kind, id, wave, meaning]) => (
              <article className="lab-delivery-col" key={kind}>
                <p><strong>{voiceName(kind)}</strong> <span>{meaning}</span></p>
                <LabWaveSvg data={wave} label={`${voiceName(kind)} voice, ${(wave.clipMs / 1000).toFixed(2)} seconds`} />
                <button type="button" id={id} className="order-text-button" disabled={!hasPair || customBusy} onClick={() => handlePlayDelivery(kind)}>
                  <Hear on={playing(kind)} play={'Hear ' + voiceName(kind)} />
                </button>
              </article>
            ))}
          </div>
          <details onToggle={revealDetails}>
            <summary>Try your own words</summary>
            <form id="customVoiceForm" className="lab-phrase-form" onSubmit={handleCompareVoices}>
              <label htmlFor="customPhraseInput" className="lab-field-label">
                Something you want to say in {languages[labLang][0]}
              </label>
              {sceneInput && displayedPrompt.questionOnly && (
                <p id="labQuote">Sample dialogue only. Ask a pharmacist about your own medicine.</p>
              )}
              <textarea
                aria-describedby={sceneInput && displayedPrompt.questionOnly ? 'labQuote' : undefined}
                id="customPhraseInput"
                className="lab-textarea"
                rows={2}
                maxLength={120}
                value={customPhrase}
                lang={tag(labLang)}
                onChange={e => resetComparison(e.target.value)}
                placeholder="Ek cutting chai, please."
              />
              <div className="lab-compare-row">
                <button type="submit" id="synthCustomBtn" className="btn-primary-arch" disabled={!customPhrase.trim()}>
                  <Hear on={Boolean(comparing)} play="Hear both" />
                </button>
                <button type="button" className="order-text-button" aria-expanded={showScenePicker} onClick={handleUseScenePhrase}>
                  Use a scene phrase
                </button>
              </div>
              {showScenePicker && (
                <div className="lab-inline-picker">
                  <select aria-label="Choose scene" value={labScene} onChange={e => setLabScene(e.target.value as SceneId)}>
                    <option value="chai">Chai Stall</option>
                    <option value="auto">Auto Stand</option>
                    <option value="pharmacy">Pharmacy</option>
                  </select>
                  <select aria-label="Choose turn" value={labStep} onChange={e => setLabStep(Number(e.target.value))}>
                    {labRows.map((r, i) => <option key={i} value={i}>Turn {i + 1}: {r.title}</option>)}
                  </select>
                </div>
              )}
            </form>
          </details>
          <p ref={benchStatus} id="customBenchStatus" role="status" aria-atomic="true">{playbackStatus}</p>
        </section>

        <section className="lab-more" aria-labelledby="moreTitle">
          <h2 id="moreTitle">More to try</h2>
          <ul className="lab-tools">
            {([
              ['', 'Street practice', 'Order tea in your own words', () => openReportSection('agent')],
              ['', 'Time your reply', 'Come in when Ravi has finished', () => openReportSection('turn')],
              ['openPause', 'Test your ear', 'Hear which reply starts later', () => onChangeSubTab('pause')],
              ['', 'Dubbing', 'One order in Hindi and Tamil', () => openReportSection('prosody')],
              ['', 'Transcripts', 'What each Sarvam model heard', () => openReportSection('diagnostics')],
              ['viewReportBtn', 'Beta report', 'What we found while testing', () => openReportSection('report')]
            ] as const).map(([id, name, about, open]) => (
              <li key={name}><button type="button" id={id || undefined} onClick={open}><strong>{name}</strong><span>{about}</span></button></li>
            ))}
          </ul>
        </section>
      </>)}

      {drawerOpen && (
        <section className="editorial-panel lab-drawer-panel" aria-label="Practice and listening tools">
          {activeSubTab === 'prosody' && <h1 className="visually-hidden">Voice Lab</h1>}
          <div className="panel-container">
            <div className="subnav-tabs" role="group" aria-label="Practice tools">
              {toolLinks()}
              <button type="button" className="subnav-btn lab-return" aria-label="Back to Voice Lab" onClick={() => {
                onChangeSubTab('prosody')
                window.scrollTo({ top: 0, behavior: 'instant' })
                requestAnimationFrame(() => document.getElementById('customPhraseInput')?.focus({ preventScroll: true }))
              }}>Back<span> to Voice Lab</span></button>
            </div>

            {activeSubTab === 'prosody' && (
              <div className="lab-stack">
                {panel === 'diagnostics'
                  ? <DiagnosticsEvidence code={labLang} onLanguageChange={onLanguageChange} watch={watchAudioStop} stop={onStopAudio} />
                  : <DubComparison play={onPlayBlobUrl} />}
                <div className="subnav-tabs lab-related" role="group" aria-label="More practice">
                  {toolLinks(true)}
                </div>
              </div>
            )}

            {activeSubTab === 'agent' && (
              <div id="agentView" className="lab-stack practice-desk">
                <CityPractice lang={labLang} isLive={isLive}
                  plan={(city, language, goal) => api.postJson('cowork-plan', { city, lang: language, goal }, 50000)} />
                <section className="practice-section" aria-labelledby="openVendorTitle">
                  <header>
                    <strong>{atCounter ? 'Guided counter' : '105B Conversations'} · {languages[labLang][0]}</strong>
                    <h2 id="openVendorTitle">{atCounter ? 'Ask Meera for a bill' : 'Try your own words with ' + SCENES[agentScene].vendor}</h2>
                    {atCounter
                      ? <p>Ask for the total or a receipt in {languages[labLang][0]}, Roman script or English. This fictional exchange stays on this device. Ask a pharmacist about real medicines.</p>
                      : <p>This fictional conversation uses Sarvam for live replies and speech. Leave out personal details.</p>}
                  </header>
                  <div className="practice-actions">
                    <select aria-label="Choose street vendor" value={agentScene} onChange={e => { onStopAudio(); setAgentScene(e.target.value as SceneId) }}>
                      <option value="chai">Mohan · Mumbai Chai Stall</option>
                      <option value="auto">Ravi · Bengaluru Auto Stand</option>
                      <option value="pharmacy">Meera · Neighborhood Medicals</option>
                    </select>
                    <button type="button" className="practice-listen" onClick={() => { onStopAudio(); resetVendor() }}>Start over</button>
                  </div>
                  {atCounter && (
                    <div className="practice-actions">
                      <button id="requestBill" type="button" className="btn-secondary-arch" onClick={() => askMeera(counterQuestion(labLang).text)}>
                        <span lang={tag(labLang)}>{counterQuestion(labLang).text}</span>
                      </button>
                      <span lang={tag(labLang) + '-Latn'}>{counterQuestion(labLang).roman}</span>
                    </div>
                  )}
                  <div id="agentFeed" ref={feed} className="agent-transcript" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions">
                    {agentMessages.map(m => (
                      <div key={m.id} className={`agent-turn ${m.kind}`}>
                        <span className="agent-role">{m.role}</span>
                        <p className="agent-text" dir="auto" lang={m.kind === 'vendor' ? tag(labLang)
                          : atCounter ? counterTextLang(labLang, m.text)
                          : /^([\p{Script=Latin}\s\p{N}\p{P}₹]+)$/u.test(m.text) ? tag(labLang) + '-Latn' : tag(labLang)}>{m.text}</p>
                        {m.gloss && <p className="agent-gloss">{m.gloss}</p>}
                      </div>
                    ))}
                  </div>
                  <form id="agentForm" className="inline-type-form" onSubmit={handleAgentSubmit}>
                    <label htmlFor="agentInput" className="visually-hidden">Your message to {SCENES[agentScene].vendor}</label>
                    <input id="agentInput" maxLength={200} disabled={agentBusy || !canReply} autoComplete="off"
                      value={agentInput} onChange={e => setAgentInput(e.target.value)} placeholder={atCounter ? 'A bill, please.' : isLive ? 'Write a reply in ' + languages[labLang][0] : 'Live practice offline'} />
                    <button type="submit" className="btn-primary-arch" disabled={!canReply || agentBusy || !agentInput.trim()}>
                      {agentBusy ? 'Waiting…' : atCounter ? 'Ask Meera' : 'Send turn'}
                    </button>
                  </form>
                  <p id="agentStatus" role="status">{agentStatus}</p>
                  <VendorExample scene={agentScene} lang={labLang} />
                </section>
                <DubComparison play={onPlayBlobUrl} />
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
