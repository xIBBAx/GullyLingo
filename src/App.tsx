import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from './stage/CinematicStage'
import { SceneDock } from './components/SceneDock'
import { countCachedUrls, saveCityPackOffline, type BeforeInstallPromptEvent } from './components/pocketOffline'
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
import diagnostics from './diagnostics.json'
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
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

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
    u.searchParams.set('speak', nextLang)
    u.searchParams.set('hints', nextHints)
    history.replaceState(null, '', u)
  }, [])

  // Probe live Cloudflare Worker / local Node server on boot
  useEffect(() => {
    let active = true
    apiRef.current.probe().then(res => {
      if (!active) return
      setIsLiveApi(res.ready)
      setApiModeLabel(res.mode)
    })
    return () => { active = false }
  }, [])

  // Register Service Worker & install prompt without eager WAV caching
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const reg = () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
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
    const rec = recorderRef.current
    if (rec && cancel) rec.cancelled = true
    if (rec?.state === 'recording') rec.stop()
  }, [])

  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) {
        stopAudio()
        stopRecording(true)
      }
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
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

  const playBlobUrl = useCallback(async (blobUrl: string) => {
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
        setAnimState('speaking')
        startProgressTicker()
      }
    } catch {}
  }, [stopAudio, startProgressTicker])

  const playClip = useCallback(async (
    part: 'line' | 'model' | 'response' | 'mine',
    index = step,
    style: DeliveryMode = mode,
    overrideScene: SceneId = sceneId,
    overrideLang: LangCode = lang,
    after?: () => void,
    preserveAnim = false
  ): Promise<ArrayBuffer | undefined> => {
    if (isRecording || busy) return undefined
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
      setNotice('')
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
  }, [step, mode, sceneId, lang, isRecording, busy, stopAudio, fetchAudioBlob, startProgressTicker])

  const presentOutcome = useCallback((
    verdict: VerdictResult,
    text: string,
    livePrism: PrismSummary | null = null,
    liveData: LiveTurnResponse | null = null,
    simpleLatencyMs: number | null = null
  ) => {
    setNotice('')
    const row = lesson[step]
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
  }, [lesson, step, lang, sceneId, playClip])

  const submitReply = useCallback(async (rawText: string, optMeta?: DialogueOption) => {
    if (busy) return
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
      setBusy(false)
    }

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
      setNotice(`Live coach paused—try “${activeRow.phonetic}” or pick a dialogue column.`)
      return
    }

    presentOutcome(verdict, text, livePrism, null, liveMs)
  }, [busy, stopAudio, isLiveApi, step, lang, sceneId, activeRow, presentOutcome])

  const startLiveRecording = useCallback(async () => {
    if (isRecording || busy) return
    stopAudio()
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setNotice('Microphone unavailable here—select a phrase or tap Type.')
      return
    }
    let stream: MediaStream | undefined
    let timeoutId: number | undefined
    try {
      setBusy(true)
      setNotice(isLiveApi
        ? 'Listening… Saaras + Dictate + Prism + Voice Agent will respond live.'
        : 'Allow microphone for local voice practice.')
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t))
      if (!mimeType) throw new Error('No supported audio mimeType')
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48000 }) as MediaRecorder & { cancelled?: boolean }
      recorderRef.current = rec
      const chunks: Blob[] = []
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      rec.onstop = async () => {
        if (timeoutId) clearTimeout(timeoutId)
        stream?.getTracks().forEach(t => t.stop())
        recorderRef.current = null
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

          if (isLiveApi) {
            setNotice('Running live Saaras + Dictate + Prism + Sarvam 105B…')
            try {
              const { data } = await apiRef.current.postBlob(
                'live-turn',
                audio,
                `?scene=${encodeURIComponent(sceneId)}&lang=${encodeURIComponent(lang)}&step=${step}&replyAudio=1`,
                45000
              )
              const liveRes = data as unknown as LiveTurnResponse
              setBusy(false)
              presentOutcome(liveRes.verdict, liveRes.transcript, liveRes.prism || null, liveRes)
              if (liveRes.replyAudioBase64) {
                const wavBlob = base64WavToBlob(liveRes.replyAudioBase64)
                const liveUrl = URL.createObjectURL(wavBlob)
                playBlobUrl(liveUrl)
                setTimeout(() => URL.revokeObjectURL(liveUrl), 30000)
              }
              return
            } catch (err) {
              setNotice((err as { status?: number }).status === 429
                ? 'Live demo quota reached—replaying your voice alongside the verified Sarvam example!'
                : 'Live ASR unreachable—replaying your voice alongside the verified Sarvam example.')
            }
          }

          setBusy(false)
          playClip('mine', step, mode, sceneId, lang, () => {
            playClip('model', step, 'clear', sceneId, lang)
          })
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
      setNotice('Listening (up to 10s)… release or tap Stop when finished.')
      timeoutId = window.setTimeout(() => stopRecording(false), 10000)
    } catch {
      stream?.getTracks().forEach(t => t.stop())
      recorderRef.current = null
      setBusy(false)
      setIsRecording(false)
      setAnimState('idle')
      setNotice('Microphone unavailable. Select a dialogue option or tap Type.')
    }
  }, [isRecording, busy, stopAudio, isLiveApi, sceneId, lang, step, mode, presentOutcome, playBlobUrl, playClip, stopRecording])

  const selectTopTab = useCallback((nextTab: TopTabId, opts?: { focusTab?: boolean; overrideLang?: LangCode; subTab?: LabSubTabId }) => {
    stopAudio()
    stopRecording(true)
    setTopTab(nextTab)
    setNotice('')
    if (opts?.subTab) setLabSubTab(opts.subTab)

    if (nextTab === 'chai' || nextTab === 'auto' || nextTab === 'pharmacy') {
      const nextLang = opts?.overrideLang || (nextTab !== sceneId ? SCENES[nextTab].defaultLang as LangCode : lang)
      setSceneId(nextTab)
      setLang(nextLang)
      setStep(0)
      setSelectedOptIdx(0)
      setOutcome(null)
      setFinished(false)
      setAnimState('idle')
      syncUrl(nextTab, nextLang, hints)
    } else {
      syncUrl(nextTab === 'lab' && opts?.subTab && opts.subTab !== 'prosody' ? opts.subTab : nextTab, lang, hints)
    }

    if (opts?.focusTab) {
      const idx = TOP_TABS.findIndex(t => t.id === nextTab)
      tabRefs.current[idx]?.focus()
    }
  }, [stopAudio, stopRecording, sceneId, lang, hints, syncUrl])

  const handleSaveOfflineFromDock = useCallback(async () => {
    const cityId = SCENE_CITY_FOR_PACK[sceneId]
    if (packSavedMap[cityId] || !guided) {
      selectTopTab('pocket')
      return
    }
    setPackSavingDock(true)
    setNotice(`Saving ${getPocketPack(cityId).city} offline survival pack…`)
    try {
      const n = await saveCityPackOffline(cityId)
      setPackSavedMap(prev => ({ ...prev, [cityId]: true }))
      setNotice(`${getPocketPack(cityId).city} pack saved offline (${n}/12 street clips) — works with zero signal!`)
    } catch {
      selectTopTab('pocket')
    } finally {
      setPackSavingDock(false)
    }
  }, [sceneId, packSavedMap, selectTopTab])

  const handleDownloadShareCard = useCallback(() => {
    stopAudio()
    const diagLang = (diagnostics.languages as Record<string, { prism?: { confidence?: number } }>)[lang]
    const badge = diagLang?.prism?.confidence
      ? `Sarvam Prism Calibrated · ${Math.round(diagLang.prism.confidence * 100)}% intent · 11 Sarvam AI products`
      : '3 Street Scenes · 10 Indian Languages · Live Voice + Offline PWA'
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
  }, [stopAudio, lang, lesson, sceneId])

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      selectTopTab(TOP_TABS[(idx + 1) % TOP_TABS.length].id, { focusTab: true })
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      selectTopTab(TOP_TABS[(idx - 1 + TOP_TABS.length) % TOP_TABS.length].id, { focusTab: true })
    }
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

  const handleLivePillClick = async () => {
    if (isLiveApi) {
      selectTopTab('lab', { subTab: 'prosody' })
      return
    }
    setApiModeLabel('reconnecting')
    const res = await apiRef.current.probe()
    setIsLiveApi(res.ready)
    setApiModeLabel(res.mode)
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
              ref={el => { tabRefs.current[idx] = el }}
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
          aria-haspopup="dialog"
          aria-label={`Change language, practising ${languages[lang][0]}`}
          onClick={() => { if (!busy) { stopAudio(); setLangDialogOpen(true) } }}
        >
          <span id="languageName">{languages[lang][0]}</span>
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
          title={isLiveApi
            ? `Live Sarvam API connected (${apiModeLabel})`
            : 'Offline Pack · 360 verified Sarvam clips'}
          aria-label={isLiveApi ? 'Live Sarvam API connected' : 'Offline Pack · 360 clips'}
        >
          <span className="status-dot" aria-hidden="true" />
          <span id="livePillText">{isLiveApi ? 'Live' : 'Offline'}</span>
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
              aria-haspopup="dialog"
              aria-label={`Change language, practising ${languages[lang][0]}`}
              onClick={() => { if (!busy) { stopAudio(); setLangDialogOpen(true) } }}
            >
              <span>{languages[lang][0]}</span>
              <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 6l4 4 4-4" />
              </svg>
            </button>
            <span className="header-divider" aria-hidden="true" />
            <button
              type="button"
              className={`live-status ${isLiveApi ? 'online' : 'offline'}`}
              onClick={handleLivePillClick}
              title={isLiveApi ? `Live Sarvam API connected (${apiModeLabel})` : 'Offline Pack · 360 clips'}
            >
              <span className="status-dot" aria-hidden="true" />
              <span>{isLiveApi ? 'Live' : 'Offline'}</span>
            </button>
          </div>
        </div>

        <nav className="mobile-nav-strip" aria-label="Scenes and tools">
          <div className="nav-tablist" role="tablist" aria-label="Choose a street scene or tool">
            {TOP_TABS.map(t => (
              <button
                key={`m-${t.id}`}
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
              onToggleAudio={() => playClip('line', step, mode, sceneId, lang)}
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
              onMicPointerUp={() => stopRecording(false)}
              onMicClickFallback={() => {
                if (isRecording) stopRecording(false)
                else startLiveRecording()
              }}
              onSaveOfflinePack={handleSaveOfflineFromDock}
              onRetryTurn={() => {
                setOutcome(null)
                setAnimState('idle')
                setNotice('')
              }}
              onNextTurn={() => {
                stopAudio()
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
              onOpenHelp={() => setHelpDialogOpen(true)}
              onOpenScanner={() => setScannerModalOpen(true)}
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
              onJumpToScene={sId => selectTopTab(sId)}
              onOpenScannerModal={() => setScannerModalOpen(true)}
            />
          </Suspense>
        )}

        {topTab === 'pocket' && (
          <Suspense fallback={<section className="editorial-panel"><div className="panel-container"><p className="dock-kicker">Loading Pocket Survival Kit…</p></div></section>}>
            <PocketPanel
              guided={guided}
              initialCityId={SCENE_CITY_FOR_PACK[sceneId]}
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
