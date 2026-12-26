import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from './stage/CinematicStage'
import { SceneDock } from './components/SceneDock'
import { countCachedUrls, preferredCity, saveCityPackOffline, type BeforeInstallPromptEvent } from './components/pocketOffline'
import { HelpDialog, LanguageDialog } from './components/Dialogs'
import { MenuScannerModal } from './components/MenuScannerModal'

const PocketPanel = lazy(() => import('./components/PocketPanel').then(m => ({ default: m.PocketPanel })))
const VoiceLabPanel = lazy(() => import('./components/VoiceLabPanel').then(m => ({ default: m.VoiceLabPanel })))
import { makeCard } from './card.js'
import { getLesson, sampleAnswer } from './lesson.js'
import { languages } from './languages.js'
import { SCENES, SCENE_IDS, getScene } from './scenes.js'
import { createApiClient, base64WavToBlob } from './api.js'
import { getPocketPack } from './pocket-packs.js'
import { getSceneMedia } from './media/sceneMediaManifest'
import checks from './examples.json'
import type {
  DeepViewId,
  DeliveryMode,
  DialogueOption,
  HintLangCode,
  LabSubTabId,
  LangCode,
  LessonRow,
  LiveTurnResponse,
  PrismSummary,
  SceneAnimState,
  SceneId,
  StageControllerHandle,
  TopTabId,
  VerdictResult
} from './types/gullylingo'

const guided = import.meta.env.MODE === 'pages'
const tag = (code: string) => (code === 'od' ? 'or' : code)

const TOP_TABS: Array<{ id: TopTabId; label: string }> = [
  { id: 'chai', label: 'Chai Stall' },
  { id: 'auto', label: 'Auto Stand' },
  { id: 'pharmacy', label: 'Pharmacy' },
  { id: 'lab', label: 'Voice Lab' },
  { id: 'pocket', label: 'Pocket' }
]

const SCENE_CITY_FOR_PACK: Record<SceneId, string> = {
  chai: 'mumbai',
  auto: 'bengaluru',
  pharmacy: 'mumbai'
}

function parseInitialParams(): {
  topTab: TopTabId
  sceneId: SceneId
  labSubTab: LabSubTabId
  lang: LangCode
  hints: HintLangCode
  openScanner: boolean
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
  } else if (rawScene === 'pocket') {
    topTab = 'pocket'
  } else if (rawScene === 'lab') {
    topTab = 'lab'
    labSubTab = 'prosody'
  } else if (rawScene === 'report') {
    topTab = 'lab'
    labSubTab = 'report'
  } else if (rawScene === 'scanner') {
    topTab = 'chai'
    sceneId = 'chai'
    openScanner = true
  } else if (rawScene === 'agent') {
    topTab = 'lab'
    labSubTab = 'agent'
  }

  const validLang = rawSpeak && Object.hasOwn(languages, rawSpeak) ? (rawSpeak as LangCode) : SCENES[sceneId].defaultLang as LangCode
  const validHints = rawHints && (rawHints === 'en' || Object.hasOwn(languages, rawHints)) ? (rawHints as HintLangCode) : 'en'

  return { topTab, sceneId, labSubTab, lang: validLang, hints: validHints, openScanner }
}

function voiceFilename(sId: SceneId, lCode: LangCode, idx: number, part: string, style: DeliveryMode): string {
  return sId === 'chai'
    ? `${lCode}-${idx}-${part}-${style}.wav`
    : `${sId}-${lCode}-${idx}-${part}-${style}.wav`
}

export const App: React.FC = () => {
  const init = useMemo(() => parseInitialParams(), [])
  const apiRef = useRef(createApiClient())
  const stageHandleRef = useRef<StageControllerHandle | null>(null)
  const tabToFocus = useRef<TopTabId | null>(null)
  const connectionCheck = useRef(0)
  const turnVersion = useRef(0)
  const micRequest = useRef(0)
  const [micPending, setMicPending] = useState(false)

  const [topTab, setTopTab] = useState<TopTabId>(init.topTab)
  const [sceneId, setSceneId] = useState<SceneId>(init.sceneId)
  const [labSubTab, setLabSubTab] = useState<LabSubTabId>(init.labSubTab)
  const [lang, setLang] = useState<LangCode>(init.lang)
  const [hints, setHints] = useState<HintLangCode>(init.hints)
  const [step, setStep] = useState(0)
  const [selectedOptIdx, setSelectedOptIdx] = useState(0)
  const [mode, setMode] = useState<DeliveryMode>('street')
  const [busy, setBusy] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)
  const [audioProgress, setAudioProgress] = useState(0)
  const [notice, setNotice] = useState('')
  const [isLiveApi, setIsLiveApi] = useState(false)
  const [apiModeLabel, setApiModeLabel] = useState('checking')
  const [animState, setAnimState] = useState<SceneAnimState>('idle')
  const [finished, setFinished] = useState(false)
  const [langDialogOpen, setLangDialogOpen] = useState(false)
  const [helpDialogOpen, setHelpDialogOpen] = useState(false)
  const [scannerModalOpen, setScannerModalOpen] = useState(init.openScanner)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [packSavedMap, setPackSavedMap] = useState<Record<string, boolean>>({})
  const [pocketCity, setPocketCity] = useState(() => preferredCity(SCENE_CITY_FOR_PACK[init.sceneId]))
  const [packSavingDock, setPackSavingDock] = useState(false)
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
  const activeClipKeyRef = useRef<string | null>(null)
  const clipsMapRef = useRef(new Map<string, string>())
  const buffersMapRef = useRef(new Map<string, ArrayBuffer>())
  const durationsMapRef = useRef(new Map<string, number>())
  const localReplyUrlRef = useRef<string | null>(null)
  const recorderRef = useRef<(MediaRecorder & { cancelled?: boolean }) | null>(null)
  const animResetTimerRef = useRef<number | null>(null)

  const lesson = useMemo(() => getLesson(lang, sceneId) as LessonRow[], [lang, sceneId])
  const sceneMeta = useMemo(() => getScene(sceneId), [sceneId])
  const sceneMedia = useMemo(() => getSceneMedia(sceneId), [sceneId])
  const activeRow = lesson[step] || lesson[0]

  // Build 3 clean editorial dialogue columns for the active scene/language
  const dialogueOptions = useMemo<DialogueOption[]>(() => {
    return lesson.map((r, idx) => ({
      index: idx,
      numberLabel: `0${idx + 1}`,
      phrase: r.phonetic,
      nativeText: r.model,
      meaning: sceneMeta.englishMeaning[idx] || r.goal,
      isCorrect: idx === step,
      stepOrigin: idx
    }))
  }, [lesson, sceneMeta, step])

  const syncUrl = useCallback((nextView: string, nextLang: LangCode, nextHints: HintLangCode) => {
    const u = new URL(location.href)
    u.searchParams.set('scene', nextView)
    if (nextView !== 'pocket') {
      u.searchParams.delete('city')
      u.searchParams.delete('practice')
    }
    if (nextView !== 'report') u.searchParams.delete('listen')
    u.searchParams.set('speak', nextLang)
    u.searchParams.set('hints', nextHints)
    history.replaceState(null, '', u)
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
    const reg = () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
    if (guided && 'serviceWorker' in navigator) {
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
      window.removeEventListener('load', reg)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // Check cached city pack status for dock button label
  const refreshPackStatus = useCallback(async () => {
    const cityId = SCENE_CITY_FOR_PACK[sceneId]
    const pack = getPocketPack(cityId)
    const count = await countCachedUrls(pack.clipUrls)
    setPackSavedMap(prev => ({ ...prev, [cityId]: count === pack.clipUrls.length }))
  }, [sceneId])

  useEffect(() => {
    refreshPackStatus()
  }, [refreshPackStatus])

  const stopAudio = useCallback(() => {
    audioSeqRef.current++
    cancelAnimationFrame(progressRafRef.current)
    const p = playerRef.current
    if (p) {
      p.onended = null
      p.onerror = null
      p.pause()
    }
    activeClipKeyRef.current = null
    setIsPlayingAudio(false)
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
    if (!playerRef.current) playerRef.current = new Audio()
    return playerRef.current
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
      const res = await fetch('./voices/' + voiceFilename(sId, lCode, idx, part, style))
      if (!res.ok) throw new Error('Clip missing')
      return res.blob()
    }
    const { blob } = await apiRef.current.fetchWav('say', { step: idx, part, mode: style, speed: 1, lang: lCode, scene: sId }, 90000)
    return blob
  }, [])

  const playBlobUrl = useCallback(async (blobUrl: string, preserveAnim = false) => {
    stopAudio()
    const ticket = audioSeqRef.current
    const p = ensurePlayer()
    activeClipKeyRef.current = blobUrl
    p.src = blobUrl
    p.playbackRate = 1
    p.onended = () => { if (ticket === audioSeqRef.current) stopAudio() }
    p.onerror = () => { if (ticket === audioSeqRef.current) stopAudio() }
    try {
      await p.play()
      if (ticket === audioSeqRef.current) {
        setIsPlayingAudio(true)
        if (!preserveAnim) setAnimState('speaking')
        startProgressTicker()
      }
    } catch {
      if (ticket !== audioSeqRef.current) return
      stopAudio()
      setNotice('Tap play to hear it.')
    }
  }, [stopAudio, startProgressTicker])

  const playClip = useCallback(async (
    part: 'line' | 'model' | 'response' | 'mine',
    index = step,
    style: DeliveryMode = mode,
    overrideScene: SceneId = sceneId,
    overrideLang: LangCode = lang,
    after?: () => void,
    preserveAnim = false,
    playbackNote = ''
  ): Promise<ArrayBuffer | undefined> => {
    if (isRecording || busy || micPending) return undefined
    const key = `${overrideScene}/${overrideLang}/${index}/${part}/${style}`
    if (activeClipKeyRef.current === key) {
      stopAudio()
      setNotice('')
      return buffersMapRef.current.get(key)
    }
    stopAudio()
    const ticket = audioSeqRef.current
    activeClipKeyRef.current = key
    setNotice('')

    try {
      let blobUrl = part === 'mine' ? localReplyUrlRef.current : clipsMapRef.current.get(key)
      if (!blobUrl) {
        setNotice('Loading voice…')
        const blob = await fetchAudioBlob(overrideScene, overrideLang, index, part, style)
        if (ticket !== audioSeqRef.current) return undefined
        const ab = await blob.arrayBuffer()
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
          setNotice('Couldn’t play that clip. You can still read and practise.')
        }
      }
      await p.play()
      if (ticket !== audioSeqRef.current) return undefined
      setNotice(playbackNote)
      setIsPlayingAudio(true)
      if (part !== 'mine' && !preserveAnim) setAnimState('speaking')
      startProgressTicker()
      return buffersMapRef.current.get(key)
    } catch (e) {
      if (ticket !== audioSeqRef.current) return undefined
      stopAudio()
      const err = e as Error
      setNotice(err.name === 'NotAllowedError' ? 'Tap play to hear it.' : 'Voice unavailable. Keep playing with text.')
      return undefined
    }
  }, [step, mode, sceneId, lang, isRecording, busy, micPending, stopAudio, fetchAudioBlob, startProgressTicker])

  const presentOutcome = useCallback((
    verdict: VerdictResult,
    text: string,
    livePrism: PrismSummary | null = null,
    liveData: LiveTurnResponse | null = null,
    simpleLatencyMs: number | null = null
  ) => {
    setNotice('')
    const exampleCheck = (checks as Record<string, Array<{ cue: string }>>)?.[lang]?.[step]
    const feedback = sceneId === 'chai' && verdict.style === 'example' && verdict.pass && exampleCheck
      ? exampleCheck.cue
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

    if (verdict.pass && !liveData?.replyAudioBase64) {
      playClip('response', step, 'street', sceneId, lang, undefined, true)
    }
  }, [step, lang, sceneId, playClip])

  const submitReply = useCallback(async (rawText: string, optMeta?: DialogueOption) => {
    if (busy || isRecording || micPending) return
    const version = turnVersion.current
    const text = rawText.trim()
    if (!text) {
      setNotice('Add a reply first.')
      return
    }
    stopAudio()
    setBusy(true)
    setNotice(isLiveApi ? 'Checking live via Sarvam 105B + Prism…' : 'Checking your reply…')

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
        verdict = sampleAnswer(step, text, lang, sceneId) as VerdictResult | null
      }
    } catch {
      verdict = sampleAnswer(step, text, lang, sceneId) as VerdictResult | null
    } finally {
      if (version === turnVersion.current) setBusy(false)
    }
    if (version !== turnVersion.current) return

    // If an offline user submitted one of the other turn columns (wrong for current step), give helpful coaching!
    if (!verdict && optMeta) {
      verdict = {
        pass: optMeta.isCorrect,
        feedback: optMeta.isCorrect
          ? activeRow.tip
          : `That phrase fits turn 0${optMeta.stepOrigin + 1}. For this turn, try “${activeRow.phonetic}”.`,
        style: 'example'
      }
    }

    if (!verdict) {
      setNotice(`Live coach paused. Try “${activeRow.phonetic}” or pick a dialogue column.`)
      return
    }

    presentOutcome(verdict, text, livePrism, null, liveMs)
  }, [busy, isRecording, micPending, stopAudio, isLiveApi, step, lang, sceneId, activeRow, presentOutcome])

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
            setNotice('Running live Saaras + Dictate + Prism + Sarvam 105B…')
            try {
              const { data } = await apiRef.current.postBlob(
                'live-turn',
                audio,
                `?scene=${encodeURIComponent(sceneId)}&lang=${encodeURIComponent(lang)}&step=${step}&replyAudio=1`,
                45000
              )
              if (version !== turnVersion.current) return
              const liveRes = data as unknown as LiveTurnResponse
              setBusy(false)
              presentOutcome(liveRes.verdict, liveRes.transcript, liveRes.prism || null, liveRes)
              if (liveRes.replyAudioBase64) {
                const wavBlob = base64WavToBlob(liveRes.replyAudioBase64)
                const liveUrl = URL.createObjectURL(wavBlob)
                playBlobUrl(liveUrl, true)
                setTimeout(() => URL.revokeObjectURL(liveUrl), 30000)
              }
              return
            } catch (err) {
              if (version !== turnVersion.current) return
              const status = (err as { status?: number }).status
              playbackNote = status === 429 ? 'Live limit reached. Compare your recording with the example.'
                : status === 422 ? 'No clear words detected. Listen back, then speak closer to the mic.'
                  : 'Live check unavailable. Compare your recording with the example.'
            }
          }

          setBusy(false)
          playClip('mine', step, mode, sceneId, lang, () => {
            playClip('model', step, 'clear', sceneId, lang, undefined, false, playbackNote)
          }, false, playbackNote)
        } catch {
          setBusy(false)
          setNotice('Couldn’t hear that clearly. Try again or pick a dialogue option.')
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
  }, [isRecording, busy, micPending, stopAudio, isLiveApi, sceneId, lang, step, mode, presentOutcome, playBlobUrl, playClip, stopRecording])

  const selectTopTab = useCallback((nextTab: TopTabId, opts?: { focusTab?: boolean; overrideLang?: LangCode; subTab?: LabSubTabId }) => {
    resetTurn()
    tabToFocus.current = opts?.focusTab ? nextTab : null
    window.scrollTo(0, 0)
    if (nextTab === 'pocket') setPocketCity(preferredCity(SCENE_CITY_FOR_PACK[sceneId]))
    setTopTab(nextTab)
    if (opts?.subTab) setLabSubTab(opts.subTab)

    if (nextTab === 'chai' || nextTab === 'auto' || nextTab === 'pharmacy') {
      const nextLang = opts?.overrideLang || (nextTab !== sceneId ? SCENES[nextTab].defaultLang as LangCode : lang)
      setSceneId(nextTab)
      setLang(nextLang)
      setStep(0)
      setSelectedOptIdx(0)
      setFinished(false)
      syncUrl(nextTab, nextLang, hints)
    } else {
      syncUrl(nextTab === 'lab' && opts?.subTab && opts.subTab !== 'prosody' ? opts.subTab : nextTab, lang, hints)
    }

  }, [resetTurn, sceneId, lang, hints, syncUrl])

  const handleSaveOfflineFromDock = useCallback(async () => {
    const cityId = SCENE_CITY_FOR_PACK[sceneId]
    if (packSavedMap[cityId] || !guided) {
      selectTopTab('pocket')
      setPocketCity(cityId)
      const locationUrl = new URL(location.href)
      locationUrl.searchParams.set('city', cityId)
      history.replaceState(null, '', locationUrl)
      return
    }
    const version = turnVersion.current
    setPackSavingDock(true)
    setNotice(`Saving ${getPocketPack(cityId).city} offline survival pack…`)
    try {
      const n = await saveCityPackOffline(cityId)
      setPackSavedMap(prev => ({ ...prev, [cityId]: true }))
      if (version === turnVersion.current) setNotice(`Saved ${getPocketPack(cityId).city} for offline use. All ${n} clips are ready.`)
    } catch {
      if (version === turnVersion.current) {
        selectTopTab('pocket')
        setPocketCity(cityId)
      }
    } finally {
      setPackSavingDock(false)
    }
  }, [sceneId, packSavedMap, selectTopTab])

  const handleDownloadShareCard = useCallback(() => {
    stopAudio()
    const badge = `Three phrases to practise in ${languages[lang][0]} · ${sceneMeta.city}`
    const cardCanvas = makeCard(
      {
        paintCard: (ctx: CanvasRenderingContext2D) => {
          stageHandleRef.current?.paintToCanvas(ctx, 630, 630)
        }
      },
      lesson,
      languages[lang][0],
      sceneId,
      badge
    )
    cardCanvas.toBlob(blob => {
      if (!blob) { setNotice('Couldn’t create phrase card.'); return }
      const u = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = u
      a.download = `GullyLingo-${sceneId}-${languages[lang][0]}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(u), 30000)
      setNotice('Saved your 1200×630 GullyLingo phrase card!')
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
  const currentCityId = SCENE_CITY_FOR_PACK[sceneId]
  const packSavedLabel = packSavingDock
    ? 'Saving offline…'
    : packSavedMap[currentCityId]
      ? 'Offline pack saved ✓'
      : 'Save offline pack'

  // Dynamic subtitle text reflects active scene, language, character, and conversation outcome!
  const subtitleSpeaker = sceneMedia.characterName
  const subtitleQuote = outcome?.liveData?.vendorReply?.reply
    || (outcome?.verdict.pass ? activeRow.response : activeRow.latin)

  const connectionText = isLiveApi ? 'Live' : apiModeLabel === 'checking' ? 'Checking' : 'Offline'
  const connectionHint = isLiveApi ? 'Live Sarvam connection. Open Voice Lab.'
    : apiModeLabel === 'checking' ? 'Checking the Sarvam connection.'
      : 'Offline. Check the connection again. Saved packs are available in Pocket.'

  const handleLivePillClick = () => {
    if (isLiveApi) selectTopTab('lab', { subTab: 'prosody' })
    else void checkConnection()
  }

  const packOpen = topTab === 'pocket'
  const displayLanguage = packOpen ? getPocketPack(pocketCity).langName : languages[lang][0]
  const languageHint = packOpen ? displayLanguage + ' pack. Choose a city.' : displayLanguage + '. Change language.'
  const openLanguage = () => {
    if (packOpen) {
      const select = document.getElementById('pocketCitySelect')
      select?.focus()
      select?.scrollIntoView({ block: 'center' })
      return
    }
    if (busy) return
    stopAudio()
    if (isRecording || micPending) stopRecording(true)
    setLangDialogOpen(true)
  }

  const renderDesktopHeader = (overlay: boolean) => (
    <header className={`cinema-header ${overlay ? 'is-overlay' : 'is-solid'}`}>
      <a
        href="#main-content"
        className="brand-wordmark"
        onClick={e => { e.preventDefault(); selectTopTab('chai') }}
      >
        GullyLingo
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
              {t.label}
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
          <span id="languageName">{displayLanguage}</span>
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>

        <span className="header-divider" aria-hidden="true" />

        <button
          type="button"
          id="livePill"
          className={`live-status ${isLiveApi ? 'online' : 'offline'}`}
          onClick={handleLivePillClick}
          title={connectionHint}
          aria-label={connectionHint}
        >
          <span className="status-dot" aria-hidden="true" />
          <span id="livePillText">{connectionText}</span>
        </button>
      </div>
    </header>
  )

  return (
    <div className={`app-shell ${isPlayableScene ? 'is-cinema-mode' : 'is-panel-mode'}`}>
      <a href="#main-content" className="skip-link visually-hidden">Skip to content</a>

      {/* MOBILE HEADER (Compact top row + dedicated accessible scene strip underneath, <= 820px) */}
      <div className="mobile-header-shell">
        <div className="mobile-top-row">
          <a
            href="#main-content"
            className="brand-wordmark"
            onClick={e => { e.preventDefault(); selectTopTab('chai') }}
          >
            GullyLingo
          </a>
          <div className="header-utilities">
            <button
              type="button"
              className="lang-trigger"
              aria-haspopup={packOpen ? undefined : 'dialog'}
              aria-label={languageHint}
              onClick={openLanguage}
            >
              <span>{displayLanguage}</span>
              <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </button>
            <span className="header-divider" aria-hidden="true" />
            <button
              type="button"
              className={`live-status ${isLiveApi ? 'online' : 'offline'}`}
              onClick={handleLivePillClick}
              title={connectionHint}
              aria-label={connectionHint}
            >
              <span className="status-dot" aria-hidden="true" />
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
                aria-label={t.label}
                aria-selected={topTab === t.id}
                className={`nav-tab ${topTab === t.id ? 'is-active' : ''}`}
                onClick={() => selectTopTab(t.id)}
              >
                {t.id === 'chai' || t.id === 'auto' ? (
                  <>{t.id === 'chai' ? 'Chai' : 'Auto'}<span className="mobile-scene-suffix">{t.id === 'chai' ? ' Stall' : ' Stand'}</span></>
                ) : t.label}
              </button>
            ))}
          </div>
        </nav>
      </div>

      {/* ALL FIVE PRIMARY VIEWS SHARE THE INTEGRATED FLOATING CINEMA HEADER ON DESKTOP */}
      <main id="main-content" className="app-main" tabIndex={-1}>
        {isPlayableScene && (
          <div id="playView" className="cinema-experience" role="tabpanel" aria-labelledby={`tab-${sceneId}`}>
            <CinematicStage
              sceneId={sceneId}
              animState={animState}
              step={outcome?.verdict.pass ? step + 1 : step}
              subtitleSpeaker={subtitleSpeaker}
              subtitleText={subtitleQuote}
              subtitleLang={tag(lang)}
              isPlayingAudio={isPlayingAudio}
              onToggleAudio={() => {
                if (isPlayingAudio) stopAudio()
                else if (outcome?.verdict.pass) playClip('response', step, 'street', sceneId, lang)
                else playClip('line', step, mode, sceneId, lang)
              }}
              onStageHandle={h => { stageHandleRef.current = h }}
              headerOverlay={
                <div className="desktop-header-wrap">
                  {renderDesktopHeader(true)}
                </div>
              }
            />

            <SceneDock
              sceneId={sceneId}
              lang={lang}
              hints={hints}
              lesson={lesson}
              step={step}
              mode={mode}
              speed={1}
              busy={busy}
              isRecording={isRecording}
              micPending={micPending}
              isPlayingAudio={isPlayingAudio}
              audioProgress={audioProgress}
              isLiveApi={isLiveApi}
              notice={notice}
              options={dialogueOptions}
              selectedOptIdx={selectedOptIdx}
              outcome={outcome}
              finished={finished}
              hasLocalRecording={hasLocalRecording}
              packSavedLabel={packSavedLabel}
              durationsMap={durationsMapRef.current}
              onSelectMode={m => {
                setMode(m)
                playClip('line', step, m, sceneId, lang)
              }}
              onTogglePlayLine={() => playClip('line', step, mode, sceneId, lang)}
              onSelectOption={idx => setSelectedOptIdx(idx)}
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
                playClip('line', next, mode, sceneId, lang)
              }}
              onPlayExample={(idx = step) => playClip('model', idx, 'clear', sceneId, lang)}
              onShadowCompare={() => playClip('mine', step, mode, sceneId, lang, () => playClip('model', step, 'clear', sceneId, lang))}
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
                const msg = `I finished ${sceneMeta.name} in ${languages[lang][0]}! 3/3 in GullyLingo by Ibrahim Sultan. https://xibbax.github.io/GullyLingo/?scene=${sceneId}&speak=${lang}`
                try { await navigator.clipboard.writeText(msg); setNotice('Copied your result.') } catch { setNotice(msg) }
              }}
              onPlayCompare={(idx, m) => playClip('line', idx, m, sceneId, lang)}
              onOpenLab={() => selectTopTab('lab', { subTab: 'prosody' })}
              onOpenHelp={() => { stopAudio(); stopRecording(true); setHelpDialogOpen(true) }}
              onOpenScanner={() => { stopAudio(); stopRecording(true); setScannerModalOpen(true) }}
            />
          </div>
        )}

        {topTab === 'lab' && (
          <Suspense fallback={<section className="editorial-panel"><div className="panel-container"><p className="dock-kicker">Loading Voice Lab…</p></div></section>}>
            <VoiceLabPanel
              api={apiRef.current}
              isLive={isLiveApi}
              activeSubTab={labSubTab}
              onChangeSubTab={sub => {
                stopAudio()
                if (sub === 'report' || labSubTab === 'report') window.scrollTo(0, 0)
                setLabSubTab(sub)
                syncUrl(sub === 'prosody' ? 'lab' : sub, lang, hints)
              }}
              defaultScene={sceneId}
              defaultLang={lang}
              isPlayingAudio={isPlayingAudio}
              headerOverlay={
                <div className="desktop-header-wrap">
                  {renderDesktopHeader(true)}
                </div>
              }
              onPlaySceneClip={(sId, lCode, idx, delivery) => playClip('line', idx, delivery, sId, lCode)}
              onPlayBlobUrl={playBlobUrl}
              onStopAudio={stopAudio}
              onJumpToScene={sId => selectTopTab(sId)}
              onOpenScannerModal={() => { stopAudio(); setScannerModalOpen(true) }}
            />
          </Suspense>
        )}

        {topTab === 'pocket' && (
          <Suspense fallback={<section className="editorial-panel"><div className="panel-container"><p className="dock-kicker">Loading Pocket Survival Kit…</p></div></section>}>
            <PocketPanel
              guided={guided}
              cityId={pocketCity}
              onCityChange={setPocketCity}
              installPromptEvent={installPrompt}
              headerOverlay={
                <div className="desktop-header-wrap">
                  {renderDesktopHeader(true)}
                </div>
              }
              onClearInstallPrompt={() => setInstallPrompt(null)}
              onPracticeScene={(targetScene, targetLang) => selectTopTab(targetScene, { overrideLang: targetLang })}
              onPackSavedChange={refreshPackStatus}
            />
          </Suspense>
        )}
      </main>

      <LanguageDialog
        open={langDialogOpen}
        practiceLang={lang}
        hintLang={hints}
        onClose={() => setLangDialogOpen(false)}
        onApply={(nextLang, nextHints) => {
          const reset = nextLang !== lang
          setLang(nextLang)
          setHints(nextHints)
          setLangDialogOpen(false)
          if (reset) {
            resetTurn()
            setStep(0)
            setSelectedOptIdx(0)
            setOutcome(null)
            setFinished(false)
            setAnimState('idle')
          }
          syncUrl(topTab === 'lab' && labSubTab !== 'prosody' ? labSubTab : topTab, nextLang, nextHints)
        }}
      />

      <HelpDialog
        open={helpDialogOpen}
        isLive={isLiveApi}
        onClose={() => setHelpDialogOpen(false)}
      />

      <MenuScannerModal
        open={scannerModalOpen}
        api={apiRef.current}
        isLive={isLiveApi}
        initialLang={lang}
        onClose={() => setScannerModalOpen(false)}
        onPlayBlobUrl={playBlobUrl}
        onContinue={(targetScene, targetLang) => {
          setScannerModalOpen(false)
          selectTopTab(targetScene, { overrideLang: targetLang })
        }}
      />
    </div>
  )
}
