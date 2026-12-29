import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from './stage/CinematicStage'
import { Paper, StillToggle } from './stage/Paper'
import { handOver } from './stage/hand-over'
import { EditorialWaveform } from './components/EditorialWaveform'
import { guidesFor } from './scene-hints'
import { SceneDock } from './components/SceneDock'
import { SceneFrame } from './components/SceneFrame'
import { Opening } from './components/Opening'
import { Pen } from './components/Pen'
import { Street } from './components/walk/Street'
import { followMicrophone, followVoice } from './voice-level.js'
import { addColour, finishedStreets, LINES, readColours } from './street-colours.js'
import { glideTo, glideToStop } from './stage/glide'
import { Mark } from './components/Mark'
import { PACK_UPDATED, readLessonClip, countCachedUrls, preferredCity, refreshPracticeAudio, refreshSavedArtwork, rememberHints, savedHintsFor, saveCityPackOffline, saveOfflineDrawings, type BeforeInstallPromptEvent, rememberCity } from './components/pocketOffline'
import { HelpDialog, LanguageDialog, TeaSign } from './components/Dialogs'

import { makeCard } from './card.js'
import { readLabPanel, setLabPanelLink } from './lab-panel.js'
import { getLesson, sampleAnswer } from './lesson.js'
import { languages } from './languages.js'
import { SCENES, SCENE_IDS, getScene } from './scenes.js'
import { createApiClient, base64WavToBlob, coachUnavailable } from './api.js'
import { canRestorePocket, getPocketPack, pocketCityForLanguage } from './pocket-packs.js'
import checks from './examples.json'
import type {
  DeepViewId,
  DeliveryMode,
  DialogueOption,
  HintLangCode,
  LabPanelId,
  LabSubTabId,
  LangCode,
  LessonPlayback,
  LessonRow,
  LiveTurnResponse,
  PrismSummary,
  SceneAnimState,
  SceneId,
  TopTabId,
  VerdictResult
} from './types/gullylingo'

// A tab can outlive more than one release, or be running without a worker.
// Only recover the panel that failed. Let the learner decide when to reload.
function unavailable(panel: 'Voice Lab' | 'Pocket' | 'Mohan’s bill') {
  return { default: () => (
    <section className="panel-retry" role="alert">
      <h1>{panel} couldn’t open.</h1>
      <p>Reconnect and reload this page. Reloading keeps your saved city packs.</p>
      <div>
        <button type="button" className="btn-primary-arch" onClick={() => location.reload()}>Reload page</button>
        <a href="?scene=chai">Open Chai Stall</a>
      </div>
    </section>
  ) }
}

const PocketPanel = lazy<typeof import('./components/PocketPanel').PocketPanel>(() => import('./components/PocketPanel')
  .then(m => ({ default: m.PocketPanel }), () => unavailable('Pocket')))
const VoiceLabPanel = lazy<typeof import('./components/VoiceLabPanel').VoiceLabPanel>(() => import('./components/VoiceLabPanel')
  .then(m => ({ default: m.VoiceLabPanel }), () => unavailable('Voice Lab')))

// The rest of the street loads while the learner reads the first line. If it
// cannot, the lesson is complete without it.
const Walk = lazy<typeof import('./components/walk/Walk').Walk>(() => import('./components/walk/Walk')
  .then(m => ({ default: m.Walk }), () => ({ default: (() => null) as unknown as typeof import('./components/walk/Walk').Walk })))
const MenuScannerModal = lazy<typeof import('./components/MenuScannerModal').MenuScannerModal>(() => import('./components/MenuScannerModal')
  .then(m => ({ default: m.MenuScannerModal })))
const BillCheck = lazy<typeof import('./components/BillCheck').BillCheck>(() => import('./components/BillCheck')
  .then(m => ({ default: m.BillCheck }), () => unavailable('Mohan’s bill')))

const guided = import.meta.env.MODE === 'pages'
const tag = (code: string) => (code === 'od' ? 'or' : code)

// The second word stands down when the row is short of room.
const TOP_TABS: Array<{ id: TopTabId; label: string; rest?: string }> = [
  { id: 'chai', label: 'Chai', rest: ' Stall' },
  { id: 'auto', label: 'Auto', rest: ' Stand' },
  { id: 'pharmacy', label: 'Pharmacy' },
  { id: 'lab', label: 'Voice Lab' },
  { id: 'pocket', label: 'Pocket' }
]
const tabName = ({ label, rest }: { label: string; rest?: string }) => <>{label}{rest && <span className="nav-rest">{rest}</span>}</>

/** Walk to the lesson, or be there at once if the way is long. */
function toLesson(far = false) {
  const lesson = document.getElementById('playView')
  if (lesson) glideTo(lesson.getBoundingClientRect().top + scrollY, far ? 0 : 1.8)
}

const packFor = (language: LangCode) => pocketCityForLanguage(language) ?? 'mumbai'

function parseInitialParams(): {
  topTab: TopTabId
  sceneId: SceneId
  labSubTab: LabSubTabId
  labPanel: LabPanelId | null
  lang: LangCode
  hints: HintLangCode
  openScanner: boolean
  bill: boolean
  explicitLanguage: boolean
} {
  const url = new URL(location.href)
  const rawScene = url.searchParams.get('scene') as DeepViewId | null
  const rawSpeak = url.searchParams.get('speak')
  const rawHints = url.searchParams.get('hints')

  let topTab: TopTabId = 'chai'
  let sceneId: SceneId = 'chai'
  let labSubTab: LabSubTabId = 'prosody'
  let openScanner = false

  if (rawScene === 'chai' || rawScene === 'auto' || rawScene === 'pharmacy') {
    topTab = rawScene
    sceneId = rawScene
  } else if (rawScene === 'bill') {
    topTab = 'chai'
    sceneId = 'chai'
  } else if (rawScene === 'pocket') {
    topTab = 'pocket'
  } else if (rawScene === 'lab') {
    topTab = 'lab'
    labSubTab = 'prosody'
  } else if (rawScene === 'report' || rawScene === 'pause') {
    topTab = 'lab'
    labSubTab = rawScene
  } else if (rawScene === 'fare' || rawScene === 'turn') {
    topTab = 'lab'
    sceneId = 'auto'
    labSubTab = rawScene
  } else if (rawScene === 'scanner') {
    topTab = 'chai'
    sceneId = 'chai'
    openScanner = true
  } else if (rawScene === 'agent') {
    topTab = 'lab'
    labSubTab = 'agent'
  }

  const ride = labSubTab === 'fare' || labSubTab === 'turn'
  const fallback = ride ? 'mr' : SCENES[sceneId].defaultLang as LangCode
  const bill = rawScene === 'bill'
  const validLang = rawSpeak && Object.hasOwn(languages, rawSpeak) ? rawSpeak as LangCode : fallback
  const validHints = rawHints && (rawHints === 'en' || Object.hasOwn(languages, rawHints)) ? (rawHints as HintLangCode) : 'en'

  // A Pocket link names the city, so its recorded language takes priority
  // over a stale speak parameter from a previously open scene.
  const pocket = topTab === 'pocket'
    ? getPocketPack(preferredCity(packFor(validLang), rawSpeak === validLang)) : null
  const lang = pocket ? pocket.lang as LangCode : validLang
  return { topTab, sceneId, labSubTab, labPanel: readLabPanel(url), lang, hints: validHints, openScanner, bill, explicitLanguage: Boolean(pocket) || ride || rawSpeak === validLang }
}

function voiceFilename(sId: SceneId, lCode: LangCode, idx: number, part: string, style: DeliveryMode): string {
  return sId === 'chai'
    ? `${lCode}-${idx}-${part}-${style}.wav`
    : `${sId}-${lCode}-${idx}-${part}-${style}.wav`
}

export const App: React.FC = () => {
  const init = useMemo(() => parseInitialParams(), [])
  const apiRef = useRef(createApiClient())
  const tabToFocus = useRef<TopTabId | null>(null)
  const connectionCheck = useRef(0)
  const turnVersion = useRef(0)
  const micRequest = useRef(0)
  const [micPending, setMicPending] = useState(false)

  const [topTab, setTopTab] = useState<TopTabId>(init.topTab)
  const [sceneId, setSceneId] = useState<SceneId>(init.sceneId)
  const [billOpen, setBillOpen] = useState(init.bill)
  const [focusPractice, setFocusPractice] = useState(false)
  const [labSubTab, setLabSubTab] = useState<LabSubTabId>(init.labSubTab)
  const [labPanel, setLabPanel] = useState<LabPanelId | null>(init.labPanel)
  const chosenLanguage = useRef<LangCode | null>(init.explicitLanguage ? init.lang : null)
  const restorePocketHints = useRef(init.topTab === 'pocket' && canRestorePocket(location))
  const [lang, setLang] = useState<LangCode>(init.lang)
  const [hints, setHints] = useState<HintLangCode>(init.hints)
  const [step, setStep] = useState(0)
  const [selectedOptIdx, setSelectedOptIdx] = useState(0)
  const [mode, setMode] = useState<DeliveryMode>('street')
  const [busy, setBusy] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [playback, setPlayback] = useState<LessonPlayback | 'custom' | null>(null)
  const [loadingClip, setLoadingClip] = useState<LessonPlayback | null>(null)
  const isPlayingAudio = playback !== null
  const lessonPlayback = playback === 'custom' ? null : playback
  const [isComparing, setIsComparing] = useState(false)
  const [audioProgress, setAudioProgress] = useState(0)
  const [clipMs, setClipMs] = useState(0)
  const [notice, setNotice] = useState('')
  const [isLiveApi, setIsLiveApi] = useState(false)
  const [apiModeLabel, setApiModeLabel] = useState('checking')
  const [animState, setAnimState] = useState<SceneAnimState>('idle')
  const [finished, setFinished] = useState(false)
  const [colours, setColours] = useState<Record<string, number>>(readColours)
  const [walkReady, setWalkReady] = useState(false)
  // A link to a lesson goes straight to it. Everyone else first arrives in the street.
  const [opening, setOpening] = useState(() => !['scene', 'at'].some(key => new URLSearchParams(location.search).has(key)))
  useEffect(() => {
    // The page scrolls by itself long before this arrives, and also if it never does.
    let live = true, close = () => {}
    void import('./stage/scroll').then(({ slowScroll }) => { if (live) close = slowScroll() }).catch(() => {})
    return () => { live = false; close() }
  }, [])
  useEffect(() => {
    // Never compete with the first screen. Wait until it has loaded and the
    // browser is resting. A scroll means the visitor is already on the way.
    let idle = 0
    const go = () => setWalkReady(true)
    const rest = () => { idle = window.setTimeout(() => 'requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 1500 }) : go(), 700) }
    if (new URLSearchParams(location.search).has('at')) go()
    else if (document.readyState === 'complete') rest()
    else window.addEventListener('load', rest, { once: true })
    window.addEventListener('scroll', go, { once: true, passive: true })
    return () => { clearTimeout(idle); window.removeEventListener('load', rest); window.removeEventListener('scroll', go) }
  }, [])
  const [langDialogOpen, setLangDialogOpen] = useState(false)
  const [helpDialogOpen, setHelpDialogOpen] = useState(false)
  const [scannerModalOpen, setScannerModalOpen] = useState(init.openScanner)
  // Its code arrives with the first opening and then stays.
  const scannerWanted = useRef(false)
  scannerWanted.current ||= scannerModalOpen
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const pack = useMemo(() => getPocketPack(packFor(lang), hints), [lang, hints])
  const [saved, setSaved] = useState<{ city: string, hintCode: string | null, base: boolean, scenes: boolean, all: boolean } | null>(null)
  const baseSaved = saved !== null && saved.city === pack.id && saved.base
  const scenesSaved = baseSaved && saved.scenes
  const pairSaved = scenesSaved && (!pack.hintCode || (saved.hintCode === pack.hintCode && saved.all))
  const [pocketCity, setPocketCity] = useState(() => preferredCity(packFor(init.lang), init.explicitLanguage))
  const [packSavingDock, setPackSavingDock] = useState(false)
  const dockSaveVersion = useRef(0)
  const [hasLocalRecording, setHasLocalRecording] = useState(false)
  const [outcome, setOutcome] = useState<{
    verdict: VerdictResult
    text: string
    livePrism?: PrismSummary | null
    liveData?: LiveTurnResponse | null
    simpleLatencyMs?: number | null
  } | null>(null)

  const playerRef = useRef<HTMLAudioElement | null>(null)
  const progressRafRef = useRef(0)
  const audioSeqRef = useRef(0)
  // The comparison form follows this same player while clips load and play.
  const audioStopListener = useRef<(() => void) | null>(null)
  const activeClipKeyRef = useRef<string | null>(null)
  const clipsMapRef = useRef(new Map<string, string>())
  const buffersMapRef = useRef(new Map<string, ArrayBuffer>())
  const durationsMapRef = useRef(new Map<string, number>())
  const localReplyUrlRef = useRef<string | null>(null)
  const recorderRef = useRef<(MediaRecorder & { cancelled?: boolean }) | null>(null)
  const animResetTimerRef = useRef<number | null>(null)

  const lesson = useMemo(() => getLesson(lang, sceneId) as LessonRow[], [lang, sceneId])
  const sceneMeta = useMemo(() => getScene(sceneId), [sceneId])
  const activeRow = lesson[step] || lesson[0]

  // Keep each model answer paired with its audio, script and meaning.
  const dialogueOptions = useMemo<DialogueOption[]>(() => {
    const familiar = hints !== 'en' && hints !== lang ? getLesson(hints, sceneId) : null
    return lesson.map((r, idx) => ({
      index: idx,
      phrase: r.phonetic,
      nativeText: r.model,
      meaning: familiar?.[idx]?.model || sceneMeta.englishMeaning[idx] || r.goal
    }))
  }, [lesson, sceneMeta, hints, lang, sceneId])

  const syncUrl = useCallback((nextView: string, nextLang: LangCode, nextHints: HintLangCode, city?: string, panel: LabPanelId | null = null) => {
    restorePocketHints.current = false
    const u = new URL(location.href)
    u.searchParams.set('scene', nextView)
    setLabPanelLink(u, panel)
    if (nextView !== 'pocket') {
      u.searchParams.delete('city')
      u.searchParams.delete('practice')
      u.searchParams.delete('gap')
    } else if (city) {
      u.searchParams.set('city', city)
    }
    if (nextView !== 'agent' && nextView !== 'bill') u.searchParams.delete('tea')
    u.searchParams.delete('at')
    if (nextView !== 'turn') u.searchParams.delete('check')
    if (nextView !== 'turn' || u.searchParams.get('check') !== 'deal') u.searchParams.delete('meter')
    if (nextView !== 'report') {
      u.searchParams.delete('listen')
      u.searchParams.delete('study')
      u.searchParams.delete('order')
      u.searchParams.delete('compare')
    }
    u.searchParams.set('speak', nextLang)
    u.searchParams.set('hints', nextHints)
    history.replaceState(null, '', u)
  }, [])

  // The installed Pocket shortcut and the Pocket tab on a bare home page
  // should reopen the saved pair even when the connection is back. Check the
  // six reply clips off the render path. A more recent selection always wins.
  useEffect(() => {
    if (topTab !== 'pocket' || !restorePocketHints.current || preferredCity('') !== pocketCity) return
    const address = location.href
    let live = true
    void savedHintsFor(pocketCity).then(next => {
      if (!live || !restorePocketHints.current || address !== location.href) return
      restorePocketHints.current = false
      if (next === 'en') return
      setHints(next)
      syncUrl('pocket', getPocketPack(pocketCity).lang as LangCode, next, pocketCity)
    })
    return () => { live = false }
  }, [topTab, pocketCity, syncUrl])

  const pauseCoach = useCallback((error: unknown) => {
    if (!coachUnavailable(error)) return
    ++connectionCheck.current
    apiRef.current.markOffline()
    setIsLiveApi(false)
    setApiModeLabel(navigator.onLine ? 'paused' : 'offline')
  }, [])

  const checkConnection = useCallback(async () => {
    const check = ++connectionCheck.current
    const client = apiRef.current
    if (navigator.onLine && !client.isLive()) setApiModeLabel('checking')
    let status = navigator.onLine ? await client.probe() : client.markOffline()
    if (check !== connectionCheck.current) return
    // A cold radio or first DNS lookup can outlast the initial probe.
    // Retry a transport failure once. Respect a deliberate quota response.
    if (!status.ready && status.mode === 'offline' && status.budgetPct === null && navigator.onLine && !document.hidden) {
      status = await client.probe(5000)
      if (check !== connectionCheck.current) return
    }
    setIsLiveApi(status.ready)
    setApiModeLabel(status.mode)
  }, [])

  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden && !apiRef.current.isLive()) void checkConnection()
    }
    void checkConnection()
    window.addEventListener('online', checkConnection)
    window.addEventListener('offline', checkConnection)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      ++connectionCheck.current
      window.removeEventListener('online', checkConnection)
      window.removeEventListener('offline', checkConnection)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [checkConnection])

  // Register Service Worker & install prompt without eager WAV caching
  useEffect(() => {
    const warmPacks = () => {
      refreshPracticeAudio()
      void refreshSavedArtwork().catch(() => {})
    }
    const reg = () => {
      void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
      warmPacks()
    }
    // The drawing on a first visit can finish before the service worker takes control.
    // Store the browser's chosen format without downloading other scene artwork.
    const keepDrawing = () => { void saveOfflineDrawings([]).catch(() => {}) }
    if (guided && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', keepDrawing)
      navigator.serviceWorker.addEventListener('controllerchange', warmPacks)
      window.addEventListener('online', warmPacks)
      if (document.readyState === 'complete') reg()
      else window.addEventListener('load', reg)
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => setInstallPrompt(null)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', keepDrawing)
        navigator.serviceWorker.removeEventListener('controllerchange', warmPacks)
      }
      window.removeEventListener('online', warmPacks)
      window.removeEventListener('load', reg)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // Street prompts need just the destination. A bilingual rehearsal also
  // needs the six replies in the language the learner already speaks.
  useEffect(() => {
    let request = 0
    const refresh = async () => {
      const sequence = ++request
      const [local, familiar, scene] = await Promise.all([
        countCachedUrls(pack.clipUrls), countCachedUrls(pack.hintClips), countCachedUrls(pack.sceneClips)
      ])
      if (sequence !== request) return
      const base = local === pack.clipUrls.length
      const scenes = base && scene === pack.sceneClips.length
      setSaved({ city: pack.id, hintCode: pack.hintCode, base, scenes, all: scenes && familiar === pack.hintClips.length })
    }
    void refresh()
    window.addEventListener(PACK_UPDATED, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      request++
      window.removeEventListener(PACK_UPDATED, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [pack])

  const stopAudio = useCallback(() => {
    audioSeqRef.current++
    const notify = audioStopListener.current
    audioStopListener.current = null
    notify?.()
    cancelAnimationFrame(progressRafRef.current)
    const p = playerRef.current
    if (p) {
      p.onended = null
      p.onpause = null
      p.onerror = null
      p.pause()
      // Release the decoder's reference to a local recording on stop, too.
      if (p.src.startsWith('blob:')) {
        p.removeAttribute('src')
        p.load()
      }
    }
    activeClipKeyRef.current = null
    setLoadingClip(null)
    setPlayback(null)
    setIsComparing(false)
    setAudioProgress(0)
    setAnimState(prev => (prev === 'speaking' ? 'idle' : prev))
  }, [])

  const stopRecording = useCallback((cancel = false) => {
    ++micRequest.current
    setMicPending(false)
    const rec = recorderRef.current
    if (rec && cancel) rec.cancelled = true
    if (rec?.state === 'recording') rec.stop()
  }, [])

  const resetTurn = useCallback(() => {
    ++turnVersion.current
    stopAudio()
    stopRecording(true)
    if (animResetTimerRef.current) clearTimeout(animResetTimerRef.current)
    if (localReplyUrlRef.current) URL.revokeObjectURL(localReplyUrlRef.current)
    localReplyUrlRef.current = null
    setHasLocalRecording(false)
    setBusy(false)
    setIsRecording(false)
    setOutcome(null)
    setNotice('')
    setAnimState('idle')
  }, [stopAudio, stopRecording])

  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) {
        stopAudio()
        stopRecording(true)
      }
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      ++turnVersion.current
      document.removeEventListener('visibilitychange', onHidden)
      stopAudio()
      stopRecording(true)
      if (animResetTimerRef.current) clearTimeout(animResetTimerRef.current)
      if (localReplyUrlRef.current) URL.revokeObjectURL(localReplyUrlRef.current)
      clipsMapRef.current.forEach(u => URL.revokeObjectURL(u))
    }
  }, [stopAudio, stopRecording])

  const ensurePlayer = () => {
    if (!playerRef.current) playerRef.current = followVoice(new Audio())
    const player = playerRef.current
    const ticket = audioSeqRef.current
    // An audio interruption can pause a clip while the tab remains visible.
    // Discard its pending sequence just like Stop. A natural end also fires a
    // pause event, but only the ended handler may advance to the next line.
    player.onpause = () => {
      if (ticket === audioSeqRef.current && player.paused && !player.ended && !player.error) stopAudio()
    }
    return player
  }

  const startProgressTicker = useCallback(() => {
    cancelAnimationFrame(progressRafRef.current)
    const tick = () => {
      const p = playerRef.current
      if (!p || p.paused) return
      if (Number.isFinite(p.duration) && p.duration > 0) {
        setAudioProgress(Math.min(1, p.currentTime / p.duration))
      }
      progressRafRef.current = requestAnimationFrame(tick)
    }
    progressRafRef.current = requestAnimationFrame(tick)
  }, [])

  const fetchAudioBlob = useCallback(async (sId: SceneId, lCode: LangCode, idx: number, part: string, style: DeliveryMode) => {
    if (guided) {
      const bytes = await readLessonClip('./voices/' + voiceFilename(sId, lCode, idx, part, style))
      return new Blob([bytes], { type: 'audio/wav' })
    }
    const { blob } = await apiRef.current.fetchWav('say', { step: idx, part, mode: style, speed: 1, lang: lCode, scene: sId }, 90000)
    return blob
  }, [])

  const playBlobUrl = useCallback(async (blobUrl: string, preserveAnim = false, onError?: (message: string) => void, after?: () => void) => {
    if (document.hidden) return
    stopAudio()
    const ticket = audioSeqRef.current
    const p = ensurePlayer()
    activeClipKeyRef.current = blobUrl
    p.src = blobUrl
    p.playbackRate = 1
    p.onended = () => {
      if (ticket !== audioSeqRef.current) return
      stopAudio()
      after?.()
    }
    const fail = (message: string) => {
      if (ticket !== audioSeqRef.current) return
      stopAudio()
      if (onError) onError(message)
      else setNotice(message)
    }
    const missing = 'Audio unavailable. Reconnect and try again, or keep reading.'
    p.onerror = () => fail(missing)
    try {
      await p.play()
      if (ticket === audioSeqRef.current) {
        setClipMs(p.duration * 1000 || 0)
        setPlayback('custom')
        if (!preserveAnim) setAnimState('speaking')
        startProgressTicker()
      }
    } catch (error) {
      fail(error instanceof Error && error.name === 'NotAllowedError' ? 'Tap play to hear it.' : missing)
    }
  }, [stopAudio, startProgressTicker])

  const playClip = useCallback(async (
    part: LessonPlayback['part'],
    index = step,
    style: DeliveryMode = mode,
    overrideScene: SceneId = sceneId,
    overrideLang: LangCode = lang,
    { after, onError, preserveAnim, comparing, playbackNote = '' }: {
      after?: () => void
      onError?: (message: string) => void
      preserveAnim?: boolean
      comparing?: boolean
      playbackNote?: string
    } = {}
  ): Promise<ArrayBuffer | undefined> => {
    if (isRecording || busy || micPending || document.hidden) return undefined
    if (part === 'mine' && !localReplyUrlRef.current) return undefined
    const reportError = onError ?? setNotice
    const key = `${overrideScene}/${overrideLang}/${index}/${part}/${style}`
    if (activeClipKeyRef.current === key) {
      stopAudio()
      setNotice('')
      return buffersMapRef.current.get(key)
    }
    stopAudio()
    const ticket = audioSeqRef.current
    activeClipKeyRef.current = key
    setIsComparing(Boolean(comparing))
    setNotice('')

    try {
      let blobUrl = part === 'mine' ? localReplyUrlRef.current : clipsMapRef.current.get(key)
      if (!blobUrl) {
        // Keep loading on the button. Inserting a status row here can move
        // Submit under a finger that is trying to cancel a slow request.
        setLoadingClip({ part, index, mode: style })
        const blob = await fetchAudioBlob(overrideScene, overrideLang, index, part, style)
        if (ticket !== audioSeqRef.current) return undefined
        const ab = await blob.arrayBuffer()
        if (ticket !== audioSeqRef.current) return undefined
        buffersMapRef.current.set(key, ab)
        blobUrl = URL.createObjectURL(blob)
        clipsMapRef.current.set(key, blobUrl)
      }
      if (ticket !== audioSeqRef.current || !blobUrl) return undefined
      const p = ensurePlayer()
      p.src = blobUrl
      p.playbackRate = 1
      p.onended = () => {
        if (ticket !== audioSeqRef.current) return
        if (part === 'line' && Number.isFinite(p.duration)) {
          durationsMapRef.current.set(`${overrideScene}/${overrideLang}/${index}/${style}`, Math.round(p.duration * 1000))
        }
        stopAudio()
        after?.()
      }
      p.onerror = () => {
        if (ticket === audioSeqRef.current) {
          stopAudio()
          reportError('Couldn’t play that clip. You can still read and practise.')
        }
      }
      await p.play()
      if (ticket !== audioSeqRef.current) return undefined
      setNotice(playbackNote)
      setLoadingClip(null)
      setClipMs(p.duration * 1000 || 0)
      setPlayback({ part, index, mode: style })
      if (part !== 'mine' && !preserveAnim) setAnimState('speaking')
      startProgressTicker()
      return buffersMapRef.current.get(key)
    } catch (e) {
      if (ticket !== audioSeqRef.current) return undefined
      stopAudio()
      const err = e as Error
      reportError(err.name === 'NotAllowedError'
        ? comparing ? 'Tap Compare my voice to listen.' : 'Tap play to hear it.'
        : comparing && part === 'model'
          ? 'The example is unavailable. Your recording is still on this device.'
          : navigator.onLine ? 'Voice unavailable. Keep playing with text.'
            : 'Reconnect to save all three scenes. You can keep practising with text.')
      return undefined
    }
  }, [step, mode, sceneId, lang, isRecording, busy, micPending, stopAudio, fetchAudioBlob, startProgressTicker])

  const watchAudio = useCallback((listener: () => void) => {
    audioStopListener.current = listener
    return () => {
      if (audioStopListener.current === listener) audioStopListener.current = null
    }
  }, [])

  const compareRecording = useCallback((playbackNote = '') => {
    playClip('mine', step, mode, sceneId, lang, {
      comparing: true,
      playbackNote,
      after: () => playClip('model', step, 'clear', sceneId, lang, { comparing: true, playbackNote })
    })
  }, [playClip, step, mode, sceneId, lang])

  const presentOutcome = useCallback((
    verdict: VerdictResult,
    text: string,
    playbackTicket: number,
    livePrism: PrismSummary | null = null,
    liveData: LiveTurnResponse | null = null,
    simpleLatencyMs: number | null = null
  ) => {
    setNotice('')
    handOver(sceneId, text, lang === 'od' ? 'or' : lang, verdict.pass)
    const exampleCheck = (checks as Record<string, Array<{ cue: string }>>)?.[lang]?.[step]
    const feedback = sceneId === 'chai' && verdict.style === 'example' && verdict.pass && exampleCheck
      // Research notes on other recordings are not feedback on this learner.
      ? exampleCheck.cue.split(' The transcript')[0]
      : verdict.feedback
    setOutcome({
      verdict: { ...verdict, feedback },
      text,
      livePrism,
      liveData,
      simpleLatencyMs
    })

    if (animResetTimerRef.current) clearTimeout(animResetTimerRef.current)
    setAnimState(verdict.pass ? 'success' : 'wrong')
    animResetTimerRef.current = window.setTimeout(() => {
      setAnimState('idle')
    }, verdict.pass ? 4200 : 2200)

    if ((navigator.onLine || scenesSaved) && playbackTicket === audioSeqRef.current && verdict.pass && (activeRow.questionOnly || !liveData?.replyAudioBase64)) {
      if (activeRow.questionOnly) playClip('model', step, 'clear', sceneId, lang, { preserveAnim: true })
      else playClip('response', step, 'street', sceneId, lang, { preserveAnim: true })
    }
  }, [step, lang, sceneId, activeRow, playClip, scenesSaved])

  // A printed example has a known answer. Never put that text through a
  // network request or let the preview of another turn answer this one.
  const useExampleReply = () => {
    if (busy || isRecording || micPending || outcome || finished || selectedOptIdx !== step) return
    const answer = sampleAnswer(step, activeRow.phonetic, lang, sceneId) as VerdictResult | null
    if (!answer?.pass || answer.style !== 'example') return
    stopAudio()
    presentOutcome(answer, activeRow.phonetic, audioSeqRef.current)
  }

  const submitReply = useCallback(async (rawText: string) => {
    if (busy || isRecording || micPending) return
    const version = turnVersion.current
    const text = rawText.trim()
    if (!text) {
      setNotice('Add a reply first.')
      return
    }
    stopAudio()
    const playbackTicket = audioSeqRef.current
    // The printed hint is an exact meaning match. Keep that check local even
    // with the coach connected, and never imply a pronunciation assessment.
    if (hints !== 'en' && hints !== lang) {
      const familiar = sampleAnswer(step, text, lang, sceneId, hints) as VerdictResult | null
      if (familiar?.matchedHint === hints) {
        setNotice('')
        presentOutcome(familiar, text, playbackTicket)
        return
      }
    }
    setBusy(true)
    setNotice(isLiveApi ? 'Checking what the vendor heard…' : 'Checking your reply…')

    let verdict: VerdictResult | null = null
    let livePrism: PrismSummary | null = null
    let liveMs: number | null = null

    try {
      if (isLiveApi) {
        const t0 = performance.now()
        const [gRes, pRes] = await Promise.all([
          apiRef.current.postJson('grade', { step, text, lang, scene: sceneId }),
          apiRef.current.postJson('decide', { step, text, lang, scene: sceneId }).catch(() => null)
        ])
        verdict = gRes.data as unknown as VerdictResult
        livePrism = (pRes?.data as unknown as PrismSummary) || null
        liveMs = Math.round(performance.now() - t0)
      } else {
        verdict = sampleAnswer(step, text, lang, sceneId, hints) as VerdictResult | null
      }
    } catch (error) {
      if (version === turnVersion.current) pauseCoach(error)
      verdict = sampleAnswer(step, text, lang, sceneId, hints) as VerdictResult | null
    } finally {
      if (version === turnVersion.current) setBusy(false)
    }
    if (version !== turnVersion.current) return

    if (!verdict) {
      setNotice(`I couldn’t check that. Try “${activeRow.phonetic}” or use a saved reply.`)
      return
    }

    presentOutcome(verdict, text, playbackTicket, livePrism, null, liveMs)
  }, [busy, isRecording, micPending, stopAudio, isLiveApi, step, lang, hints, sceneId, activeRow, presentOutcome, pauseCoach])

  const startLiveRecording = useCallback(async () => {
    if (isRecording || busy || micPending) return
    const version = turnVersion.current
    const request = ++micRequest.current
    stopAudio()
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setNotice('Microphone unavailable here. Select a phrase or tap Type.')
      return
    }
    let stream: MediaStream | undefined
    let timeoutId: number | undefined
    try {
      setMicPending(true)
      setNotice(isLiveApi
        ? 'Allow the microphone to send this reply to Sarvam for live coaching.'
        : 'Allow the microphone to practise on this device.')
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (version !== turnVersion.current || request !== micRequest.current || document.hidden) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      setMicPending(false)
      stopAudio()
      // The street listens too. Its light follows the learner's voice.
      const stopMeter = followMicrophone(stream)
      // A hidden tab or an opened dialog cancels autoplay, even if the check finishes later.
      const playbackTicket = audioSeqRef.current
      if (animResetTimerRef.current) clearTimeout(animResetTimerRef.current)
      setOutcome(null)
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t))
      if (!mimeType) throw new Error('No supported audio mimeType')
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48000 }) as MediaRecorder & { cancelled?: boolean }
      recorderRef.current = rec
      const chunks: Blob[] = []
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      rec.onstop = async () => {
        if (timeoutId) clearTimeout(timeoutId)
        stream?.getTracks().forEach(t => t.stop())
        stopMeter()
        if (recorderRef.current === rec) recorderRef.current = null
        if (version !== turnVersion.current || (recorderRef.current && recorderRef.current !== rec)) return
        setIsRecording(false)
        setAnimState('idle')
        if (rec.cancelled) {
          setBusy(false)
          setNotice('Recording cancelled.')
          return
        }
        setBusy(true)
        try {
          const audio = new Blob(chunks, { type: mimeType.split(';')[0] })
          if (!audio.size) throw new Error('Empty audio')
          if (localReplyUrlRef.current) URL.revokeObjectURL(localReplyUrlRef.current)
          localReplyUrlRef.current = URL.createObjectURL(audio)
          setHasLocalRecording(true)
          let playbackNote = 'Offline. Listen to your recording, then the example.'

          if (isLiveApi) {
            setNotice('Listening for your words and meaning…')
            try {
              const { data } = await apiRef.current.postBlob(
                'live-turn',
                audio,
                `?scene=${encodeURIComponent(sceneId)}&lang=${encodeURIComponent(lang)}&step=${step}&replyAudio=${activeRow.questionOnly ? 0 : 1}`,
                45000
              )
              if (version !== turnVersion.current) return
              const liveRes = data as unknown as LiveTurnResponse
              setBusy(false)
              presentOutcome(liveRes.verdict, liveRes.transcript, playbackTicket, liveRes.prism || null, liveRes)
              if (!activeRow.questionOnly && playbackTicket === audioSeqRef.current && liveRes.replyAudioBase64) {
                const wavBlob = base64WavToBlob(liveRes.replyAudioBase64)
                const liveUrl = URL.createObjectURL(wavBlob)
                playBlobUrl(liveUrl, true)
                setTimeout(() => URL.revokeObjectURL(liveUrl), 30000)
              }
              return
            } catch (err) {
              if (version !== turnVersion.current) return
              pauseCoach(err)
              const status = (err as { status?: number }).status
              playbackNote = status === 429 ? 'Live limit reached. Compare your recording with the example.'
                : status === 422 ? 'No clear words detected. Listen back, then speak closer to the mic.'
                  : 'Live check unavailable. Compare your recording with the example.'
            }
          }

          setBusy(false)
          if (playbackTicket === audioSeqRef.current) compareRecording(playbackNote)
          else setNotice(playbackNote)
        } catch {
          setBusy(false)
          setNotice('Couldn’t hear that clearly. Try again or choose a reply.')
        }
      }

      if (document.hidden) throw new Error('Hidden')
      rec.start()
      setIsRecording(true)
      setAnimState('listening')
      setBusy(false)
      setNotice('Listening (up to 10 seconds). Release or tap Stop listening.')
      timeoutId = window.setTimeout(() => stopRecording(false), 10000)
    } catch {
      stream?.getTracks().forEach(t => t.stop())
      if (version !== turnVersion.current || request !== micRequest.current) return
      setMicPending(false)
      recorderRef.current = null
      setBusy(false)
      setIsRecording(false)
      setAnimState('idle')
      setNotice('Microphone unavailable. Select a dialogue option or tap Type.')
    }
  }, [isRecording, busy, micPending, stopAudio, isLiveApi, sceneId, lang, step, activeRow, presentOutcome, playBlobUrl, compareRecording, stopRecording, pauseCoach])

  const selectTopTab = useCallback((nextTab: TopTabId, opts?: { focusTab?: boolean; overrideLang?: LangCode; subTab?: LabSubTabId }) => {
    // Clicking the current scene must not discard a turn, a draft or a recording.
    if (nextTab === topTab && nextTab === sceneId && !opts?.overrideLang && !billOpen) return toLesson()
    setOpening(false)
    setBillOpen(false)
    resetTurn()
    tabToFocus.current = opts?.focusTab ? nextTab : null
    window.scrollTo(0, 0)
    const reopenSavedPair = nextTab === 'pocket' && !chosenLanguage.current && canRestorePocket(location)
    const city = nextTab === 'pocket'
      ? preferredCity(packFor(lang), Boolean(chosenLanguage.current))
      : undefined
    const cityLang = city ? getPocketPack(city).lang as LangCode : null
    if (city && cityLang) {
      setPocketCity(city)
      setLang(cityLang)
      chosenLanguage.current = cityLang
    }
    setTopTab(nextTab)
    setLabPanel(null)
    if (nextTab === 'lab') {
      setFocusPractice(opts?.subTab === 'agent')
      setLabSubTab(opts?.subTab ?? 'prosody')
    }

    if (nextTab === 'chai' || nextTab === 'auto' || nextTab === 'pharmacy') {
      const keepLanguage = nextTab === sceneId || (!navigator.onLine && scenesSaved)
      const nextLang = opts?.overrideLang || chosenLanguage.current || (keepLanguage ? lang : SCENES[nextTab].defaultLang as LangCode)
      setSceneId(nextTab)
      setLang(nextLang)
      setStep(0)
      setSelectedOptIdx(0)
      setFinished(false)
      syncUrl(nextTab, nextLang, hints)
    } else {
      syncUrl(nextTab === 'lab' && opts?.subTab && opts.subTab !== 'prosody' ? opts.subTab : nextTab, cityLang ?? lang, hints, city)
      restorePocketHints.current = reopenSavedPair
    }

  }, [resetTurn, topTab, sceneId, billOpen, lang, hints, syncUrl, scenesSaved])

  const handleSaveOfflineFromDock = useCallback(async () => {
    if (packSavingDock) return
    const openPack = () => {
      chosenLanguage.current = lang
      selectTopTab('pocket')
    }
    if (pairSaved || !guided || (!navigator.onLine && baseSaved)) {
      openPack()
      return
    }
    const version = turnVersion.current
    const download = ++dockSaveVersion.current
    const current = () => version === turnVersion.current && download === dockSaveVersion.current
    const voices = pack.langName + (pack.hintName ? ' and ' + pack.hintName : '')
    setPackSavingDock(true)
    setNotice('Saving ' + pack.city + ' for offline practice…')
    try {
      const n = await saveCityPackOffline(pack.id, (done, total) => {
        if (current() && done % 5 === 0) setNotice('Saving ' + pack.city + ', ' + done + ' of ' + total + ' clips')
      }, hints)
      if (current()) {
        chosenLanguage.current = lang
        setSaved({ city: pack.id, hintCode: pack.hintCode, base: true, scenes: true, all: true })
        setNotice('Saved ' + voices + ' for ' + pack.city + '. All ' + n + ' clips are ready.')
      }
    } catch (error) {
      if (current()) {
        setNotice(error instanceof Error && error.name === 'Error' && error.message
          ? error.message : 'Check your connection or storage and try saving again.')
      }
    } finally {
      setPackSavingDock(false)
    }
  }, [lang, hints, packSavingDock, pack, pairSaved, baseSaved, selectTopTab])

  const handleDownloadShareCard = useCallback(async () => {
    stopAudio()
    const badge = `Three phrases to practise in ${languages[lang][0]}, ${sceneMeta.city}`
    const drawing = new Image()
    drawing.src = `./scenes/${sceneId}/poster-mobile.jpg`
    const drawn = await drawing.decode().then(() => true, () => false)
    const paintCard = (ctx: CanvasRenderingContext2D) => {
      const k = 630 / drawing.naturalHeight, w = drawing.naturalWidth * k
      ctx.drawImage(drawing, 630 - w, 0, w, 630)
    }
    makeCard(drawn ? { paintCard } : null, lesson, languages[lang][0], sceneId, badge).toBlob(blob => {
      if (!blob) { setNotice('Couldn’t create phrase card.'); return }
      const u = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = u
      a.download = `GullyLingo-${sceneId}-${languages[lang][0]}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(u), 30000)
      setNotice('Saved your 1200×630 Gully Lingo phrase card!')
    }, 'image/png')
  }, [stopAudio, lang, lesson, sceneId, sceneMeta])

  const focusTab = (el: HTMLButtonElement | null, id: TopTabId) => {
    if (el && tabToFocus.current === id && el.getClientRects().length) {
      tabToFocus.current = null
      el.focus({ preventScroll: true })
    }
  }

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const n = TOP_TABS.length
    const next = e.key === 'ArrowRight' ? (idx + 1) % n
      : e.key === 'ArrowLeft' ? (idx + n - 1) % n
        : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    if (idx !== next) selectTopTab(TOP_TABS[next].id, { focusTab: true })
  }

  const isPlayableScene = topTab === 'chai' || topTab === 'auto' || topTab === 'pharmacy'
  const packSavedLabel = packSavingDock ? 'Saving offline…'
    : pairSaved || !guided || (baseSaved && !navigator.onLine) ? 'Open ' + pack.langName + ' pack'
      : scenesSaved && pack.hintName ? 'Save ' + pack.hintName + ' replies'
        : 'Save ' + pack.langName + (pack.hintName ? ' and ' + pack.hintName : '') + ' offline'

  const guide = guidesFor(sceneId, hints, step)
  const isConfirmation = Boolean(finished || outcome?.verdict.pass)
  // Review can play any turn while the result panel stays on the last one.
  // Choose both the speaker and the caption from the playing clip.
  const captionStep = lessonPlayback?.index ?? step
  const captionRow = lesson[captionStep] || activeRow
  const confirmed = outcome?.liveData?.vendorReply
  function sceneCaption() {
    if (lessonPlayback?.part === 'mine') return {
      speaker: 'Your voice', quote: 'Playing your recording', lang: 'en',
      meaning: 'The example plays next.', meaningLang: 'en'
    }
    if (lessonPlayback?.part === 'model' || (!lessonPlayback && isConfirmation && captionRow.questionOnly)) {
      return {
        speaker: captionRow.questionOnly ? 'Your question' : 'Example reply',
        quote: captionRow.model, lang: tag(lang),
        meaning: sceneMeta.englishMeaning[captionStep], meaningLang: 'en'
      }
    }
    if (lessonPlayback?.part === 'line' || !isConfirmation) return {
      speaker: captionRow.questionOnly ? 'Meera, sample dialogue' : sceneMeta.vendor,
      quote: captionRow.latin, lang: tag(lang) + '-Latn', native: captionRow.line,
      meaning: guidesFor(sceneId, hints, captionStep).meaning, meaningLang: tag(hints)
    }
    const quote = confirmed?.reply || captionRow.response
    return {
      speaker: sceneMeta.vendor, quote, lang: tag(lang),
      meaning: quote === captionRow.response ? captionRow.english : confirmed?.gloss || '', meaningLang: 'en'
    }
  }
  const caption = sceneCaption()
  const locked = busy || micPending || isRecording
  const playQuestion = () => playClip('line', step, mode, sceneId, lang)
  // Only the vendor's question has a measured waveform in both deliveries.
  const playingPrompt = lessonPlayback?.part === 'line' && lessonPlayback.index === step && lessonPlayback.mode === mode
  const delivery = isConfirmation ? null : (
    <div className="delivery-player" role="group" aria-label="Voice delivery style">
      {(['clear', 'street'] as const).map(deliveryMode => (
        <button
          type="button" key={deliveryMode} data-mode={deliveryMode}
          aria-pressed={mode === deliveryMode} className="delivery-choice"
          disabled={locked}
          onClick={() => {
            setMode(deliveryMode)
            playClip('line', step, deliveryMode, sceneId, lang)
          }}
        >{deliveryMode === 'street' ? 'Street' : 'Textbook'}</button>
      ))}
      <EditorialWaveform sceneId={sceneId} lang={lang} step={step} mode={mode}
        progress={audioProgress} isPlaying={playingPrompt} />
    </div>
  )

  const streetPractice = topTab === 'lab' && labSubTab === 'agent'
  const savedExercise = streetPractice || billOpen || (topTab === 'lab' &&
    (labSubTab === 'fare' || labSubTab === 'turn' || labPanel === 'diagnostics' || labPanel === 'dubbing'))
  const connectionText = isLiveApi ? (savedExercise ? 'Online' : 'Live') : apiModeLabel === 'checking' ? 'Checking'
    : apiModeLabel === 'paused' ? 'Paused' : 'Offline'
  const connectionHint = isLiveApi ? (savedExercise ? 'Online. Open Voice Lab.' : 'Live Sarvam connection. Open Voice Lab.')
    : apiModeLabel === 'checking' ? 'Checking the Sarvam connection.'
      : apiModeLabel === 'paused' ? 'Paused. Reconnect to Sarvam for live coaching.'
        : 'Offline. Check the connection again. Saved packs are available in Pocket.'

  const openConnection = () => {
    if (isLiveApi) selectTopTab('lab', { subTab: 'prosody' })
    else {
      if (apiModeLabel === 'paused') setNotice('')
      void checkConnection()
    }
  }

  // A transcript is the recorded opening order for the current language.
  // Both language selectors must restore the same clip after an offline reload.
  function applyLanguage(nextLang: LangCode, nextHints: HintLangCode) {
    chosenLanguage.current = nextLang
    if (nextHints !== hints) {
      dockSaveVersion.current++
      if (packSavingDock) setNotice('')
    }
    setLang(nextLang)
    setHints(nextHints)
    rememberHints(nextHints)
    setLangDialogOpen(false)
    if (nextLang !== lang) {
      resetTurn()
      setStep(0)
      setSelectedOptIdx(0)
      setFinished(false)
    }
    syncUrl(billOpen ? 'bill' : topTab === 'lab' && labSubTab !== 'prosody' ? labSubTab : topTab, nextLang, nextHints, undefined, labPanel)
  }

  // What the learner has said here, and the most they ever said here.
  const understood = finished ? LINES : step + (outcome?.verdict.pass ? 1 : 0), streetName = lang + '-' + sceneId
  useEffect(() => { setColours(old => addColour(old, streetName, understood)) }, [streetName, understood])
  const colour = Math.max(understood, colours[streetName] ?? 0) / LINES

  const packOpen = topTab === 'pocket'
  const shownLang = packOpen ? getPocketPack(pocketCity).lang as LangCode : lang
  const displayLanguage = languages[shownLang][0]
  const languageHint = packOpen ? displayLanguage + ' pack. Choose a city.' : displayLanguage + '. Change language.'
  const openLanguage = () => {
    if (packOpen) {
      const city = document.getElementById('pocketCitySelect')
      if (city && city.getBoundingClientRect().bottom > window.innerHeight) city.scrollIntoView({ block: 'center', behavior: 'instant' })
      // Open the list once the page is still. A moving page closes it.
      requestAnimationFrame(() => requestAnimationFrame(() => city?.click()))
      return
    }
    if (busy) return
    stopAudio()
    if (isRecording || micPending) stopRecording(true)
    setLangDialogOpen(true)
  }

  const billFooter = (
    <div className="lesson-utilities" role="group" aria-label="More practice" data-clear="14">
      <button type="button" className="text-tool" onClick={() => selectTopTab('chai')}>Practise the order in ten languages</button>
      <a href="./mohan/" className="text-tool" target="_blank" rel="noopener">Bill worksheet</a>
      <a href="./watch/bill/" className="text-tool" target="_blank" rel="noopener">Watch Check the Bill</a>
      <span className="author-line">By <a href="https://ibrahimsultan.com/" target="_blank" rel="noopener">Ibrahim Sultan</a></span>
    </div>
  )

  const renderDesktopHeader = (overlay: boolean) => (
    <header className={`cinema-header ${overlay ? 'is-overlay' : 'is-solid'}`} data-clear="4">
      <a
        href="#main-content"
        className="brand-wordmark" aria-label="Gully Lingo"
        onClick={e => { e.preventDefault(); selectTopTab('chai') }}
      >
        <Mark kind="word" />
      </a>

      <nav className="header-nav" aria-label="Scenes and tools">
        <div className="nav-tablist" role="tablist" aria-label="Choose a street scene or tool">
          {TOP_TABS.map((t, idx) => (
            <button
              key={t.id}
              ref={el => focusTab(el, t.id)}
              tabIndex={topTab === t.id ? 0 : -1}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={topTab === t.id}
              className={`nav-tab ${topTab === t.id ? 'is-active' : ''}`}
              onClick={() => selectTopTab(t.id)}
              onKeyDown={e => handleTabKeyDown(e, idx)}
            >
              {tabName(t)}
            </button>
          ))}
        </div>
      </nav>

      <div className="header-utilities">
        <button
          type="button"
          id="language"
          className="lang-trigger"
          aria-haspopup={packOpen ? undefined : 'dialog'}
          aria-label={languageHint}
          onClick={openLanguage}
        >
          <TeaSign lang={shownLang} /><span id="languageName">{displayLanguage}</span><Pen mark="turn" />
        </button>


        <button
          type="button"
          id="livePill"
          className={`live-status ${isLiveApi ? 'online' : 'offline'}`}
          onClick={openConnection}
          title={connectionHint}
          aria-label={connectionHint}
        >
          <span id="livePillText">{connectionText}</span>
        </button>
      </div>
    </header>
  )

  return (
    <div className={`app-shell ${isPlayableScene ? 'is-cinema-mode' : 'is-panel-mode'}`}>
      <a href="#main-content" className="skip-link visually-hidden">Skip to content</a>
      <Paper />

      {/* MOBILE HEADER (Compact top row + dedicated accessible scene strip underneath, <= 820px) */}
      <div className="mobile-header-shell">
        <div className="mobile-top-row">
          <a
            href="#main-content"
            className="brand-wordmark" aria-label="Gully Lingo"
            onClick={e => { e.preventDefault(); selectTopTab('chai') }}
          >
            <Mark kind="gl" />
          </a>
          <div className="header-utilities">
            <button
              type="button"
              className="lang-trigger"
              aria-haspopup={packOpen ? undefined : 'dialog'}
              aria-label={languageHint}
              onClick={openLanguage}
            >
              <TeaSign lang={shownLang} /><span>{displayLanguage}</span><Pen mark="turn" />
            </button>
            <button
              type="button"
              className={`live-status ${isLiveApi ? 'online' : 'offline'}`}
              onClick={openConnection}
              title={connectionHint}
              aria-label={connectionHint}
            >
                  <span>{connectionText}</span>
            </button>
          </div>
        </div>

        <nav className="mobile-nav-strip" aria-label="Scenes and tools">
          <div className="nav-tablist" role="tablist" aria-label="Choose a street scene or tool">
            {TOP_TABS.map((t, idx) => (
              <button
                key={`m-${t.id}`}
                ref={el => focusTab(el, t.id)}
                tabIndex={topTab === t.id ? 0 : -1}
                onKeyDown={e => handleTabKeyDown(e, idx)}
                type="button"
                role="tab"
                aria-label={t.label + (t.rest ?? '')}
                aria-selected={topTab === t.id}
                className={`nav-tab ${topTab === t.id ? 'is-active' : ''}`}
                onClick={() => selectTopTab(t.id)}
              >
                {tabName(t)}
              </button>
            ))}
          </div>
        </nav>
      </div>

      <main id="main-content" className="app-main" tabIndex={-1}>
        {isPlayableScene && billOpen && (
          <SceneFrame id="billView" role="tabpanel" aria-labelledby="tab-chai"
            header={<div className="desktop-header-wrap">{renderDesktopHeader(true)}</div>}>
            <Suspense fallback={<p className="wait" role="status">Opening Mohan’s bill…</p>}>
              <BillCheck key={lang} lang={lang} play={playBlobUrl} stop={stopAudio} watch={watchAudio} />
              {billFooter}
            </Suspense>
          </SceneFrame>
        )}

        {isPlayableScene && !billOpen && (<Street header={<div className="desktop-header-wrap">{renderDesktopHeader(true)}</div>}>
          {opening && sceneId === 'chai' && <Opening lang={lang} colour={colour} onStart={() => { toLesson(); playQuestion() }} />}
          <SceneFrame id="playView" role="tabpanel" aria-labelledby={`tab-${sceneId}`} header={null} data-stop="lesson" data-scene={sceneId} data-colour={colour}>
            <CinematicStage
              sceneId={sceneId}
              animState={animState}
              subtitleSpeaker={caption.speaker}
              subtitleText={caption.quote}
              subtitleLang={caption.lang}
              subtitleNative={caption.native}
              nativeLang={tag(lang)}
              voiceLabel={isConfirmation ? 'Play voice' : `Hear ${sceneMeta.vendor} in ${mode === 'street' ? 'Street' : 'Textbook'} delivery`}
              subtitleMeaning={caption.meaning}
              meaningLang={caption.meaningLang}
              subtitleControls={delivery}
              voiceDisabled={locked && !isPlayingAudio && !loadingClip}
              loadingVoice={Boolean(loadingClip)}
              isPlayingAudio={isPlayingAudio}
              voiceMs={clipMs}
              onToggleAudio={() => {
                if (isPlayingAudio || loadingClip) stopAudio()
                else if (isConfirmation && activeRow.questionOnly) playClip('model', step, 'clear', sceneId, lang)
                else if (isConfirmation) playClip('response', step, 'street', sceneId, lang)
                else playQuestion()
              }}
            />

            <SceneDock
              chapter={opening && sceneId === 'chai'}
              sceneId={sceneId}
              lang={lang}
              hints={hints}
              lesson={lesson}
              step={step}
              hintGoal={guide.goal}
              busy={busy}
              isRecording={isRecording}
              micPending={micPending}
              isComparing={isComparing}
              playing={lessonPlayback}
              loading={loadingClip}
              voiceMs={clipMs}
              isLiveApi={isLiveApi}
              onOpenSaved={() => setNotice('')}
              notice={notice}
              options={dialogueOptions}
              selectedOptIdx={selectedOptIdx}
              outcome={outcome}
              finished={finished}
              hasLocalRecording={hasLocalRecording}
              packSaving={packSavingDock}
              packSavedLabel={packSavedLabel}
              durationsMap={durationsMapRef.current}
              onOpenPractice={() => selectTopTab('lab', { subTab: 'agent' })}
              onSelectOption={idx => {
                if (isComparing || lessonPlayback?.part === 'model' || loadingClip?.part === 'model') stopAudio()
                setSelectedOptIdx(idx)
              }}
              onUseExample={useExampleReply}
              onSubmitPhrase={submitReply}
              onMicPointerDown={startLiveRecording}
              onMicPointerUp={cancel => {
                if (micPending) setNotice('Microphone stopped. Tap to start or hold while speaking.')
                stopRecording(cancel)
              }}
              onMicClickFallback={() => {
                if (micPending) {
                  stopRecording(true)
                  setNotice('Microphone cancelled.')
                } else if (isRecording) stopRecording(false)
                else startLiveRecording()
              }}
              onSaveOfflinePack={handleSaveOfflineFromDock}
              onRetryTurn={() => {
                setSelectedOptIdx(step)
                stopAudio()
                if (animResetTimerRef.current) clearTimeout(animResetTimerRef.current)
                setOutcome(null)
                setAnimState('idle')
                setNotice('')
              }}
              onNextTurn={() => {
                resetTurn()
                if (step === 2) {
                  setFinished(true)
                  setOutcome(null)
                  setAnimState('success')
                  return
                }
                const next = step + 1
                setStep(next)
                setSelectedOptIdx(next)
                setOutcome(null)
                setAnimState('idle')
                // A legacy pack still has Street prompts for its six exchanges.
                if (navigator.onLine || scenesSaved || (mode === 'street' && baseSaved &&
                  pack.phrases.some(item => item.scene === sceneId && item.step === next))) {
                  playClip('line', next, mode, sceneId, lang)
                }
              }}
              onPlayExample={(idx = step) => playClip('model', idx, 'clear', sceneId, lang)}
              onShadowCompare={() => isComparing ? stopAudio() : compareRecording()}
              onNextScene={() => {
                const nextIdx = (SCENE_IDS.indexOf(sceneId) + 1) % SCENE_IDS.length
                selectTopTab(SCENE_IDS[nextIdx] as SceneId)
              }}
              onRestartScene={() => {
                resetTurn()
                setStep(0)
                setSelectedOptIdx(0)
                setOutcome(null)
                setFinished(false)
                setAnimState('idle')
              }}
              onDownloadCard={handleDownloadShareCard}
              onCopyResult={async () => {
                const msg = `I finished ${sceneMeta.name} in ${languages[lang][0]}! 3/3 in Gully Lingo by Ibrahim Sultan. https://gullylingo.ibrahimsultan.com/?scene=${sceneId}&speak=${lang}`
                try { await navigator.clipboard.writeText(msg); setNotice('Copied your result.') } catch { setNotice(msg) }
              }}
              onPlayCompare={(idx, m) => playClip('line', idx, m, sceneId, lang)}
              onOpenLab={() => selectTopTab('lab', { subTab: 'prosody' })}
              onOpenHelp={() => { stopAudio(); stopRecording(true); setHelpDialogOpen(true) }}
              onOpenScanner={() => { stopAudio(); stopRecording(true); setScannerModalOpen(true) }}
            />
            {sceneId === 'chai' && walkReady && (
              <button type="button" className="walk-on" onClick={() => glideToStop(document.querySelector<HTMLElement>('.stop-signs'))}>Walk down the street <Pen mark="turn" /></button>
            )}
          </SceneFrame>
          {sceneId === 'chai' && walkReady && (
            <Suspense fallback={null}>
              <Walk api={apiRef.current} isLive={isLiveApi} lang={lang} colour={colour} learnt={finishedStreets(colours)} watch={watchAudio}
                onOrder={next => {
                  toLesson(true)
                  applyLanguage(next, hints)
                }}
                onPocket={city => {
                  rememberCity(city)
                  chosenLanguage.current = getPocketPack(city).lang as LangCode
                  setLang(chosenLanguage.current)
                  selectTopTab('pocket')
                }}
                onDoor={door => {
                  stopAudio()
                  if (door === 'mohan') { setBillOpen(true); window.scrollTo(0, 0); syncUrl('bill', lang, hints) }
                  else if (door === 'coach') toLesson(true)
                  else if (door === 'scanner') setScannerModalOpen(true)
                  else if (door === 'report') selectTopTab('lab', { subTab: 'report' })
                  else {
                    const panel = { transcripts: 'diagnostics', dubbing: 'dubbing', errands: 'city' }[door as 'transcripts' | 'dubbing' | 'errands'] as LabPanelId
                    selectTopTab('lab', { subTab: panel === 'city' ? 'agent' : 'prosody' })
                    setLabPanel(panel)
                    syncUrl(panel === 'city' ? 'agent' : 'lab', lang, hints, undefined, panel)
                  }
                }}
                links={<nav className="end-links" aria-label="More from Gully Lingo">
                  <button type="button" onClick={() => selectTopTab('lab', { subTab: 'report' })}>Beta report</button>
                  <a href="./watch/" target="_blank" rel="noopener">Films</a>
                  <a href="https://github.com/xIBBAx/GullyLingo" target="_blank" rel="noopener">Source</a>
                  <button type="button" onClick={() => setHelpDialogOpen(true)}>Help</button>
                  <StillToggle />
                </nav>} />
            </Suspense>
          )}
        </Street>)}

        {topTab === 'lab' && (
          <Suspense fallback={<p className="wait" role="status">Opening the Voice Lab…</p>}>
            <VoiceLabPanel
              api={apiRef.current}
              isLive={isLiveApi}
              activeSubTab={labSubTab}
              panel={labPanel}
              hints={hints}
              focusPractice={focusPractice}
              onChangeSubTab={(sub, panel) => {
                stopAudio()
                if ([sub, labSubTab].some(tab => ['report', 'pause', 'fare', 'turn'].includes(tab))) window.scrollTo(0, 0)
                setLabSubTab(sub)
                setLabPanel(panel ?? null)
                syncUrl(sub === 'prosody' ? 'lab' : sub, lang, hints, undefined, panel)
              }}
              defaultScene={sceneId}
              defaultLang={lang}
              onLanguageChange={next => applyLanguage(next, hints)}
              isPlayingAudio={isPlayingAudio}
              headerOverlay={
                <div className="desktop-header-wrap">
                  {renderDesktopHeader(true)}
                </div>
              }
              onPlaySceneClip={(sId, lCode, idx, delivery, after, onError) =>
                playClip('line', idx, delivery, sId, lCode, { after, onError })}
              watchAudioStop={watchAudio}
              onPlayBlobUrl={playBlobUrl}
              onStopAudio={stopAudio}
              onOpenScannerModal={() => { stopAudio(); setScannerModalOpen(true) }}
            />
          </Suspense>
        )}

        {topTab === 'pocket' && (
          <Suspense fallback={<p className="wait" role="status">Opening your Pocket pack…</p>}>
            <PocketPanel
              guided={guided}
              cityId={pocketCity}
              hints={hints}
              onHints={next => {
                setHints(next)
                rememberHints(next)
                syncUrl('pocket', getPocketPack(pocketCity).lang as LangCode, next, pocketCity)
              }}
              onCityChange={(nextCity, savedHints) => {
                if (savedHints) {
                  setHints(savedHints)
                  rememberHints(savedHints)
                }
                const speech = getPocketPack(nextCity).lang as LangCode
                chosenLanguage.current = speech
                setLang(speech)
                setPocketCity(nextCity)
                syncUrl('pocket', speech, savedHints ?? hints, nextCity)
              }}
              installPromptEvent={installPrompt}
              headerOverlay={
                <div className="desktop-header-wrap">
                  {renderDesktopHeader(true)}
                </div>
              }
              onClearInstallPrompt={() => setInstallPrompt(null)}
              onPracticeScene={(targetScene, targetLang) => {
                chosenLanguage.current = targetLang
                selectTopTab(targetScene, { overrideLang: targetLang })
              }}
            />
          </Suspense>
        )}
      </main>

      <LanguageDialog
        open={langDialogOpen}
        streetPractice={streetPractice}
        practiceLang={lang}
        hintLang={hints}
        onClose={() => setLangDialogOpen(false)}
        onApply={applyLanguage}
      />

      <HelpDialog
        open={helpDialogOpen}
        isLive={isLiveApi}
        onClose={() => setHelpDialogOpen(false)}
      />

      {scannerWanted.current && <Suspense fallback={null}>
      <MenuScannerModal
        open={scannerModalOpen}
        api={apiRef.current}
        isLive={isLiveApi}
        initialLang={lang}
        onClose={() => setScannerModalOpen(false)}
        onPlayBlobUrl={playBlobUrl}
        onContinue={(targetScene, targetLang) => {
          setScannerModalOpen(false)
          chosenLanguage.current = targetLang
          selectTopTab(targetScene, { overrideLang: targetLang })
        }}
      />
      </Suspense>}
    </div>
  )
}
