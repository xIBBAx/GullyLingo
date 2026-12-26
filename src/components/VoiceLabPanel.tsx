import React, { useEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from '../stage/CinematicStage'
import { BetaFieldReport } from './BetaFieldReport'
import { languages } from '../languages.js'
import { getLesson } from '../lesson.js'
import { SCENES } from '../scenes.js'
import { analyzeWavBuffer } from '../waveform.js'
import { base64WavToBlob } from '../api.js'
import waveformsData from '../media/waveforms.json'
import diagnostics from '../diagnostics.json'
import scannedCardsData from '../scanned-cards.json'
import fieldStudy from '../field-study.json'
import { buildFieldReportMarkdown } from '../field-report.js'
import type { DeliveryMode, LabSubTabId, LangCode, SceneAnimState, SceneId, WavAnalysis } from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)
const pct = (v: number) => `${Math.round(Number(v || 0) * 100)}%`

interface PrecomputedWave {
  c: number
  s: number
  p: number[]
}
const PRECOMPUTED = waveformsData as Record<string, PrecomputedWave>

const PRODUCTS = [
  { name: 'Sarvam Latest TTS', ep: '/text-to-speech', desc: 'Textbook vs. Street prosody synthesis across 10 languages & 3 scenes.' },
  { name: 'Saaras', ep: '/speech-to-text', desc: 'Raw multilingual ASR & transcript-vs-intent diagnostic bench.' },
  { name: 'Sarvam 105B', ep: '/v2/chat/completions', desc: 'Pragmatic street coach that scores meaning without accent penalties.' },
  { name: 'Mayura / Sarvam Translate', ep: '/translate · /transliterate · /text-lid', desc: 'Cross-language hints, spoken Romanization, and script-mismatch LID.' },
  { name: 'Sarvam Prism', ep: '/v2/systemone', desc: 'Calibrated intent probabilities, 5-level politeness score & repair trigger.' },
  { name: 'Dictate', ep: '/v2/dictate', desc: 'Vocabulary-assisted street dictation rescuing script & code-mix drift.' },
  { name: 'Token Factory', ep: 'gemma4 · embeddinggemma-2', desc: 'Regional street etiquette tips & 768-dim semantic phrase similarity.' },
  { name: 'Document AI', ep: '/doc-ai/v1/job/parse', desc: 'Street menu & auto fare-card scanner turning boards into playable orders.' },
  { name: 'Voice Agents (Samvaad)', ep: 'sarvam-105b-conversations · Samvaad', desc: 'Multi-turn colloquial street vendor dialogue & tested Samvaad chai agent.' },
  { name: 'Content Studio', ep: '/dubbing/jobs', desc: 'Voice-preserved cross-language dubbing for street dialogue clips.' },
  { name: 'Cowork (Managed Agents)', ep: 'sarvamclaw /v1/responses', desc: 'Deployed street-coach managed agent building 3-step city survival drills.' }
]

interface ApiClientLike {
  isLive: () => boolean
  postJson: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number; cache: string }>
  postBlob: (route: string, blob: Blob, qs?: string, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number }>
  fetchWav: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ blob: Blob; latencyMs: number; cache: string }>
}

interface ScannedCard {
  id: string
  sceneId?: SceneId
  city?: string
  label?: string
  title: string
  items: Array<{ name: string; price: number; orderLine?: string; romanGuide?: string }>
  blockCount?: number
  latencyMs?: number
  pipeline?: string
}

interface VoiceLabPanelProps {
  api: ApiClientLike
  isLive: boolean
  activeSubTab: LabSubTabId
  onChangeSubTab: (sub: LabSubTabId) => void
  defaultScene: SceneId
  defaultLang: LangCode
  headerOverlay?: React.ReactNode
  isPlayingAudio: boolean
  onPlaySceneClip: (sceneId: SceneId, lang: LangCode, step: number, mode: DeliveryMode) => Promise<ArrayBuffer | undefined>
  onPlayBlobUrl: (url: string) => void
  onJumpToScene: (sceneId: SceneId) => void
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
            stroke={isSpeech ? '#244634' : '#CFC3AE'}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        )
      })}
    </svg>
  )
}

export const VoiceLabPanel: React.FC<VoiceLabPanelProps> = ({
  api,
  isLive,
  activeSubTab,
  onChangeSubTab,
  defaultScene,
  defaultLang,
  headerOverlay,
  isPlayingAudio,
  onPlaySceneClip,
  onPlayBlobUrl,
  onJumpToScene,
  onOpenScannerModal
}) => {
  const [labScene, setLabScene] = useState<SceneId>(defaultScene)
  const [labLang, setLabLang] = useState<LangCode>(defaultLang)
  const [labStep, setLabStep] = useState(0)
  const [showScenePicker, setShowScenePicker] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(activeSubTab !== 'prosody')

  const labRows = useMemo(() => getLesson(labLang, labScene) as Array<{ title: string; line: string; latin: string; phonetic: string }>, [labLang, labScene])
  const [customPhrase, setCustomPhrase] = useState(() => labRows[0]?.phonetic || 'Ek cutting chai, please.')
  const [usingCustomAudio, setUsingCustomAudio] = useState(false)
  const [customBusy, setCustomBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [verdict, setVerdict] = useState<'clear' | 'street' | null>(null)
  const [liveWavePair, setLiveWavePair] = useState<{ clear: LabWaveDisplay; street: LabWaveDisplay } | null>(null)
  const [decodedSceneWaves, setDecodedSceneWaves] = useState<Record<string, LabWaveDisplay>>({})
  const customClipsRef = useRef<{ clear: string | null; street: string | null }>({ clear: null, street: null })
  const drawerRef = useRef<HTMLDivElement | null>(null)

  // Field report / Scanner / Agent state (100% preserved)
  const [familyFilter, setFamilyFilter] = useState<'all' | 'indo-aryan' | 'dravidian'>('all')
  const [exportStatus, setExportStatus] = useState('')
  const [extraCards, setExtraCards] = useState<ScannedCard[]>([])
  const [scanStatus, setScanStatus] = useState('')
  const [activeScannedItem, setActiveScannedItem] = useState<{
    card: ScannedCard
    item: { name: string; price: number }
    line: string
    roman: string
    english: string
    hearStatus: string
    hearing: boolean
  } | null>(null)
  const [agentScene, setAgentScene] = useState<SceneId>(defaultScene)
  const [agentMessages, setAgentMessages] = useState<Array<{ role: string; text: string; gloss?: string; kind: 'user' | 'vendor' }>>([])
  const [agentHistory, setAgentHistory] = useState<Array<{ role: string; content: string }>>([])
  const [agentInput, setAgentInput] = useState('')
  const [agentStatus, setAgentStatus] = useState('')
  const [coworkCity, setCoworkCity] = useState(diagnostics.coworkCoach?.sampleCity || 'Bengaluru')
  const [coworkGoal, setCoworkGoal] = useState(diagnostics.coworkCoach?.sampleGoal || 'Ask auto driver politely to run the meter near Indiranagar metro and check fare.')
  const [coworkSteps, setCoworkSteps] = useState<string[]>(diagnostics.coworkCoach?.sampleSteps || [])
  const [coworkBusy, setCoworkBusy] = useState(false)
  const [coworkStatus, setCoworkStatus] = useState('Verified live output from deployed Sarvam Cowork Managed Agent (gullylingo-street-coach).')

  useEffect(() => {
    setLabLang(defaultLang)
  }, [defaultLang])

  useEffect(() => {
    if (activeSubTab !== 'prosody') setDrawerOpen(true)
  }, [activeSubTab])

  useEffect(() => {
    return () => {
      if (customClipsRef.current.clear) URL.revokeObjectURL(customClipsRef.current.clear)
      if (customClipsRef.current.street) URL.revokeObjectURL(customClipsRef.current.street)
    }
  }, [])

  useEffect(() => {
    const demo = (diagnostics.agentDemos as Record<string, { vendor: string; model: string; exchanges: Array<{ user: string; reply: string; gloss: string; latencyMs: number }> }>)[agentScene]
    if (!demo) return
    const msgs: Array<{ role: string; text: string; gloss?: string; kind: 'user' | 'vendor' }> = []
    const hist: Array<{ role: string; content: string }> = []
    for (const ex of demo.exchanges) {
      msgs.push({ role: 'You', text: ex.user, kind: 'user' })
      msgs.push({ role: `${demo.vendor} (${demo.model} · ${ex.latencyMs} ms)`, text: ex.reply, gloss: ex.gloss, kind: 'vendor' })
      hist.push({ role: 'user', content: ex.user }, { role: 'assistant', content: ex.reply })
    }
    setAgentMessages(msgs)
    setAgentHistory(hist)
    setAgentStatus(isLive
      ? 'Live Sarvam Voice Agent ready — replies play out loud via Sarvam’s latest TTS model.'
      : 'Showing verified sarvam-105b-conversations turns. Connect Live API for open-ended dialogue.')
  }, [agentScene, isLive])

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

  const handlePlayDelivery = async (delivery: DeliveryMode) => {
    if (usingCustomAudio && customClipsRef.current[delivery]) {
      onPlayBlobUrl(customClipsRef.current[delivery]!)
      return
    }
    const buf = await onPlaySceneClip(labScene, labLang, labStep, delivery)
    if (buf) {
      try {
        const a = analyzeWavBuffer(buf) as WavAnalysis
        const key = `${labScene}/${labLang}/${labStep}/${delivery}`
        setDecodedSceneWaves(prev => ({ ...prev, [key]: buildDisplayFromAnalysis(a, 'Decoded WAV') }))
      } catch {}
    }
  }

  const handleCompareVoices = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = customPhrase.trim()
    if (!text) return

    // If offline or matches current verified scene phrase, compare verified scene WAVs cleanly!
    const activeSceneRow = labRows[labStep]
    const isExactScenePhrase = text === activeSceneRow?.phonetic || text === activeSceneRow?.line
    if (!isLive || isExactScenePhrase) {
      setUsingCustomAudio(false)
      setStatusMsg(isLive
        ? `Comparing verified ${languages[labLang][0]} Textbook vs. Street recordings (${SCENES[labScene].shortName} · Turn ${labStep + 1}).`
        : 'Live custom TTS is offline—comparing verified recorded Sarvam scene clips.')
      await handlePlayDelivery('street')
      return
    }

    setCustomBusy(true)
    setStatusMsg(`Synthesizing Textbook & Street live for ${languages[labLang][0]} via Sarvam’s latest TTS model…`)
    try {
      const [cRes, sRes] = await Promise.all([
        api.fetchWav('say-custom', { text, lang: labLang, mode: 'clear' }),
        api.fetchWav('say-custom', { text, lang: labLang, mode: 'street' })
      ])
      const [cBuf, sBuf] = await Promise.all([cRes.blob.arrayBuffer(), sRes.blob.arrayBuffer()])
      if (customClipsRef.current.clear) URL.revokeObjectURL(customClipsRef.current.clear)
      if (customClipsRef.current.street) URL.revokeObjectURL(customClipsRef.current.street)
      customClipsRef.current.clear = URL.createObjectURL(cRes.blob)
      customClipsRef.current.street = URL.createObjectURL(sRes.blob)

      const cA = analyzeWavBuffer(cBuf) as WavAnalysis
      const sA = analyzeWavBuffer(sBuf) as WavAnalysis
      setLiveWavePair({
        clear: buildDisplayFromAnalysis(cA, `${cRes.latencyMs} ms${cRes.cache === 'hit' ? ' cache' : ''}`),
        street: buildDisplayFromAnalysis(sA, `${sRes.latencyMs} ms${sRes.cache === 'hit' ? ' cache' : ''}`)
      })
      setUsingCustomAudio(true)
      const delta = sA.clipMs - cA.clipMs
      setStatusMsg(`Synthesized live (${cRes.latencyMs}/${sRes.latencyMs} ms) · Street − Textbook Δ ${delta >= 0 ? '+' : ''}${delta} ms.`)
      onPlayBlobUrl(customClipsRef.current.street)
    } catch (err) {
      setStatusMsg((err as { status?: number }).status === 429
        ? 'Hourly live TTS quota reached—tap Use scene phrase to compare verified clips.'
        : 'Could not synthesize that phrase right now—try a verified scene phrase.')
    } finally {
      setCustomBusy(false)
    }
  }

  const handleUseScenePhrase = () => {
    setShowScenePicker(v => !v)
    setUsingCustomAudio(false)
    const row = labRows[labStep]
    if (row) setCustomPhrase(row.line)
    setStatusMsg(`Loaded ${SCENES[labScene].shortName} (${languages[labLang][0]}) Turn ${labStep + 1}.`)
  }

  const launchScannedItem = async (card: ScannedCard, item: { name: string; price: number; orderLine?: string; romanGuide?: string }) => {
    const basePrompt = `One ${item.name} please—is it ₹${item.price}?`
    const templates: Record<string, string> = {
      hi: `भैया, एक ${item.name} दीजिए—₹${item.price} है ना?`,
      kn: `ಅಣ್ಣಾ, ಒಂದು ${item.name} ಕೊಡಿ—₹${item.price} ತಾನೇ?`,
      ta: `அண்ணா, ஒரு ${item.name} கொடுங்க—₹${item.price} தானே?`,
      mr: `दादा, एक ${item.name} द्या—₹${item.price} आहे ना?`,
      te: `అన్నా, ఒక ${item.name} ఇవ్వండి—₹${item.price} కదా?`,
      ml: `ചേട്ടാ, ഒരു ${item.name} തരൂ—₹${item.price} അല്ലേ?`,
      bn: `দাদা, একটা ${item.name} দিন—₹${item.price} তো?`,
      gu: `ભાઈ, એક ${item.name} આપો—₹${item.price} ને?`,
      pa: `ਵੀਰੇ, ਇੱਕ ${item.name} ਦਿਓ—₹${item.price} ਹੈ ਨਾ?`,
      od: `ଭାଇ, ଗୋଟେ ${item.name} ଦିଅନ୍ତୁ—₹${item.price} ତ?`
    }
    const initialLine = item.orderLine || templates[labLang] || templates.hi
    setActiveScannedItem({ card, item, line: initialLine, roman: item.romanGuide || '', english: basePrompt, hearStatus: '', hearing: false })
    if (!item.orderLine && isLive) {
      try {
        const tr = await api.postJson('translate', { text: basePrompt, target: labLang, source: 'en' })
        const translated = String(tr.data?.translated || '')
        if (translated) {
          let roman = ''
          try {
            const tl = await api.postJson('transliterate', { text: translated, source: labLang, target: 'en', spoken: true })
            roman = String(tl.data?.romanized || '')
          } catch {}
          setActiveScannedItem(prev => prev ? { ...prev, line: translated, roman } : prev)
        }
      } catch {}
    }
  }

  const handleUploadMenu = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!isLive) {
      setScanStatus('Live photo upload requires the Live Sarvam API. Tap any pre-scanned Document AI board below!')
      return
    }
    setScanStatus('Uploading to live Sarvam Document AI (/doc-ai/v1/job/parse) + Mayura…')
    try {
      const { data, latencyMs } = await api.postBlob('scan-menu', file, `?name=${encodeURIComponent(file.name)}&lang=en-IN&targetLang=${encodeURIComponent(labLang)}`, 90000)
      const items = Array.isArray(data.items) && data.items.length
        ? (data.items as Array<{ name: string; price: number }>)
        : [{ name: 'Extracted street item', price: 20 }]
      const newCard: ScannedCard = {
        id: String(data.jobId || Date.now()),
        sceneId: 'chai',
        city: 'Your Photo',
        label: String(data.title || file.name),
        title: String(data.title || file.name),
        items,
        blockCount: Number(data.blockCount || items.length),
        latencyMs: Number(data.latencyMs || latencyMs),
        pipeline: 'Live Sarvam Document AI + Mayura'
      }
      setExtraCards(prev => [newCard, ...prev])
      setScanStatus(`Document AI extracted ${items.length} priced item(s) in ${newCard.latencyMs} ms!`)
      launchScannedItem(newCard, items[0])
    } catch (err) {
      setScanStatus((err as { status?: number }).status === 429
        ? 'Hourly photo scan limit reached—try any pre-scanned board below.'
        : 'Could not parse that photo right now. Upload a clear PNG, JPG, WebP, or PDF up to 4 MB.')
    }
  }

  const handleAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = agentInput.trim()
    if (!text) return
    setAgentInput('')
    setAgentMessages(prev => [...prev, { role: 'You', text, kind: 'user' }])
    if (!isLive) {
      const meta = SCENES[agentScene]
      const row = getLesson(labLang, agentScene)[0]
      setAgentMessages(prev => [...prev, { role: `${meta.vendor} (verified preview)`, text: row.response, gloss: `${row.english} — Live API paused.`, kind: 'vendor' }])
      return
    }
    setAgentStatus('Vendor replying live via sarvam-105b-conversations + Sarvam TTS…')
    try {
      const { data } = await api.postJson('agent-turn', { scene: agentScene, lang: labLang, history: agentHistory, utterance: text, speak: true }, 45000)
      const reply = String(data.reply || '')
      const gloss = String(data.gloss || '')
      const latNote = `${data.latencyMs || 0} ms${data.ttsLatencyMs ? ` + ${data.ttsLatencyMs} ms TTS` : ''}`
      setAgentMessages(prev => [...prev, { role: `${data.vendor} (${data.model} · ${latNote})`, text: reply, gloss, kind: 'vendor' }])
      setAgentHistory(prev => [...prev, { role: 'user', content: text }, { role: 'assistant', content: reply }])
      if (typeof data.audioBase64 === 'string' && data.audioBase64) {
        const u = URL.createObjectURL(base64WavToBlob(data.audioBase64))
        onPlayBlobUrl(u)
        setTimeout(() => URL.revokeObjectURL(u), 30000)
      }
      setAgentStatus('')
    } catch (err) {
      setAgentStatus((err as { status?: number }).status === 429 ? 'Rate limit reached.' : 'Agent reply unavailable right now.')
    }
  }

  const handleCoworkSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const goal = coworkGoal.trim()
    if (!goal || coworkBusy) return
    if (!isLive) {
      setCoworkStatus('Live Cowork planning requires the Live Sarvam API—showing verified Bengaluru Kannada drill from deployed agent gullylingo-street-coach.')
      return
    }
    setCoworkBusy(true)
    setCoworkStatus(`Planning a 3-step ${coworkCity} (${languages[labLang][0]}) drill via Sarvam Cowork Managed Agent…`)
    try {
      const { data, latencyMs, cache } = await api.postJson('cowork-plan', { city: coworkCity, lang: labLang, goal }, 50000)
      const steps = Array.isArray(data.steps) ? (data.steps as string[]) : []
      if (steps.length) setCoworkSteps(steps)
      setCoworkStatus(`Planned live by Sarvam Cowork Managed Agent (${Number(data.latencyMs || latencyMs)} ms${cache === 'hit' ? ' · cached' : ''}).`)
    } catch (err) {
      setCoworkStatus((err as { status?: number }).status === 429
        ? 'Hourly Cowork quota reached—showing verified Bengaluru Kannada drill.'
        : 'Could not reach Sarvam Cowork right now—verified drill remains available below.')
    } finally {
      setCoworkBusy(false)
    }
  }

  const filteredPairs = fieldStudy.pairs.filter(p => familyFilter === 'all' || p.family.toLowerCase() === familyFilter)
  const allScannedCards: ScannedCard[] = [...extraCards, ...(scannedCardsData as ScannedCard[])]
  const stageAnim: SceneAnimState = isPlayingAudio ? 'speaking' : customBusy ? 'listening' : 'idle'

  const openReportSection = (sub: LabSubTabId) => {
    if (sub === 'report') {
      onChangeSubTab('report')
      return
    }
    if (sub === 'scanner') {
      onOpenScannerModal()
      return
    }
    setDrawerOpen(true)
    onChangeSubTab(sub)
    requestAnimationFrame(() => drawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  // Dedicated Voice Lab / Beta Field Report view matching definitive desktop & mobile references
  if (activeSubTab === 'report') {
    return (
      <BetaFieldReport
        headerOverlay={headerOverlay}
        onBackToLab={() => {
          setDrawerOpen(false)
          onChangeSubTab('prosody')
        }}
        onOpenScanner={onOpenScannerModal}
        onOpenAgent={() => {
          setDrawerOpen(true)
          onChangeSubTab('agent')
        }}
      />
    )
  }

  return (
    <div id="labView" className="cinema-experience" role="tabpanel" aria-labelledby="tab-lab">
      {/* CINEMATIC STUDIO DESK STAGE */}
      <CinematicStage
        sceneId="lab"
        stageVariant="lab"
        showSubtitle={false}
        animState={stageAnim}
        step={labStep}
        isPlayingAudio={isPlayingAudio}
        headerOverlay={headerOverlay}
      />

      {/* FULL-WIDTH WARM-PAPER VOICE LAB EDITORIAL DOCK (MATCHING DEFINITIVE DESKTOP & MOBILE MOCKUPS) */}
      <section className="editorial-dock lab-dock" aria-label="Voice Lab console">
        {/* LEFT SECTION (~32%) */}
        <div className="dock-left lab-dock-left">
          <div className="dock-kicker-row">
            <span className="dock-kicker">VOICE LAB</span>
            <div className="scene-progress" aria-hidden="true">
              <span className="progress-bar" data-active="true" />
              <span className="progress-bar" data-active="false" />
              <span className="progress-bar" data-active="false" />
            </div>
          </div>

          <h1 className="dock-heading lab-heading">
            <em className="heading-italic">Hear the difference.</em>
          </h1>

          <form id="customVoiceForm" className="lab-phrase-form" onSubmit={handleCompareVoices}>
            <label htmlFor="customPhraseInput" className="lab-field-label">Custom phrase</label>
            <textarea
              id="customPhraseInput"
              className="lab-textarea"
              rows={2}
              maxLength={120}
              value={customPhrase}
              onChange={e => setCustomPhrase(e.target.value)}
              placeholder="Ek cutting chai, please."
            />
            <span className="lab-field-hint">{languages[labLang][0]} · 120 characters max</span>

            <div className="lab-compare-row">
              <button type="submit" id="synthCustomBtn" className="btn-primary-arch" disabled={customBusy}>
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
                  <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" />
                  <path d="M18.2 6.2a8.2 8.2 0 0 1 0 11.6" />
                </svg>
                <span>{customBusy ? 'Synthesizing…' : 'Compare voices'}</span>
              </button>

              <span className="hairline-v-mini" aria-hidden="true" />

              <button type="button" className="lab-scene-link" onClick={handleUseScenePhrase}>
                Use scene phrase
              </button>
            </div>
          </form>

          {showScenePicker && (
            <div className="lab-inline-picker">
              <select aria-label="Choose scene" value={labScene} onChange={e => { const s = e.target.value as SceneId; setLabScene(s); setUsingCustomAudio(false); const r = getLesson(labLang, s)[labStep]; if (r) setCustomPhrase(r.line) }}>
                <option value="chai">Chai Stall</option>
                <option value="auto">Auto Stand</option>
                <option value="pharmacy">Pharmacy</option>
              </select>
              <select aria-label="Choose turn" value={labStep} onChange={e => { const idx = Number(e.target.value); setLabStep(idx); setUsingCustomAudio(false); const r = labRows[idx]; if (r) setCustomPhrase(r.line) }}>
                {labRows.map((r, i) => <option key={i} value={i}>Turn {i + 1}: {r.title}</option>)}
              </select>
            </div>
          )}

          {statusMsg && <p id="customBenchStatus" className="dock-notice" role="status">{statusMsg}</p>}
        </div>

        {/* CENTER-RIGHT SECTION (~68%) */}
        <div className="dock-right lab-dock-right">
          <div className="lab-compare-grid">
            {/* TEXTBOOK DELIVERY */}
            <article className="lab-delivery-col">
              <h2 className="delivery-title"><em>Textbook</em></h2>
              <p className="delivery-sub">Clear, neutral delivery</p>
              <div className="lab-wave-row">
                <button
                  type="button"
                  id="labPlayClear"
                  className="wave-play-btn"
                  onClick={() => handlePlayDelivery('clear')}
                  aria-label="Play Textbook delivery"
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M8 5.2L19 12 8 18.8z" fill="currentColor" /></svg>
                </button>
                <LabWaveSvg data={clearDisplay} label={`Textbook measured waveform, ${clearDisplay.clipMs}ms total, ${clearDisplay.silenceMs}ms silence`} />
              </div>
              <div className="lab-metrics-row">
                <span>Duration <strong>{clearDisplay.clipMs} ms</strong></span>
                <span className="hairline-v-mini" aria-hidden="true" />
                <span>Silence <strong>{clearDisplay.silenceMs} ms</strong></span>
              </div>
            </article>

            {/* STREET DELIVERY */}
            <article className="lab-delivery-col">
              <h2 className="delivery-title"><em>Street</em></h2>
              <p className="delivery-sub">Conversational delivery</p>
              <div className="lab-wave-row">
                <button
                  type="button"
                  id="labPlayStreet"
                  className="wave-play-btn"
                  onClick={() => handlePlayDelivery('street')}
                  aria-label="Play Street delivery"
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M8 5.2L19 12 8 18.8z" fill="currentColor" /></svg>
                </button>
                <LabWaveSvg data={streetDisplay} label={`Street measured waveform, ${streetDisplay.clipMs}ms total, ${streetDisplay.silenceMs}ms silence`} />
              </div>
              <div className="lab-metrics-row">
                <span>Duration <strong>{streetDisplay.clipMs} ms</strong></span>
                <span className="hairline-v-mini" aria-hidden="true" />
                <span>Silence <strong>{streetDisplay.silenceMs} ms</strong></span>
              </div>
            </article>
          </div>

          {/* Speech vs Silence Legend */}
          <div className="lab-legend-row" aria-hidden="true">
            <span className="legend-rule" />
            <span className="legend-item"><i className="legend-dash is-speech" /> Speech</span>
            <span className="legend-item"><i className="legend-dash is-silence" /> Silence</span>
            <span className="legend-rule" />
          </div>

          {/* Bottom Bar: Beta Field Report | 44 clips · 10 Indian languages | View report || Listener verdict [Textbook] [Street] */}
          <div className="lab-footer-bar">
            <div className="lab-report-meta">
              <em className="lab-meta-serif">Beta Field Report</em>
              <span className="hairline-v-mini" aria-hidden="true" />
              <span className="lab-meta-count">44 clips · 10 Indian languages</span>
              <button
                type="button"
                id="viewReportBtn"
                className="lab-view-report-btn"
                onClick={() => openReportSection('report')}
              >
                View report
              </button>
            </div>

            <div className="lab-verdict-group" role="group" aria-label="Listener verdict">
              <em className="lab-meta-serif">Listener verdict</em>
              <button
                type="button"
                className={`verdict-choice-btn ${verdict === 'clear' ? 'is-selected' : ''}`}
                aria-pressed={verdict === 'clear'}
                onClick={() => { setVerdict('clear'); setStatusMsg('Verdict logged: Textbook delivery clearer.') }}
              >
                Textbook
              </button>
              <button
                type="button"
                className={`verdict-choice-btn ${verdict === 'street' ? 'is-selected' : ''}`}
                aria-pressed={verdict === 'street'}
                onClick={() => { setVerdict('street'); setStatusMsg('Verdict logged: Street delivery clearer.') }}
              >
                Street
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* EXPANDABLE FULL EDITORIAL BENCH (Beta Field Report, 10-Language Diagnostics, Document AI Scanner, Live Vendor Agent) */}
      {drawerOpen && (
        <section ref={drawerRef} className="editorial-panel lab-drawer-panel" aria-label="Sarvam AI Field Instruments">
          <div className="panel-container">
            <div className="subnav-tabs" role="tablist" aria-label="Field instruments">
              {([
                ['report', 'Beta Field Report (44 Clips)'],
                ['prosody', '10-Language Diagnostics & Products'],
                ['scanner', 'Menu Scanner (Doc AI)'],
                ['agent', 'Vendor Agent (Live)']
              ] as Array<[LabSubTabId, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`subtab-${id}`}
                  aria-selected={activeSubTab === id}
                  className={`subnav-btn ${activeSubTab === id ? 'is-active' : ''}`}
                  onClick={() => onChangeSubTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeSubTab === 'prosody' && (
              <div className="lab-stack">
                <section className="editorial-band">
                  <h2>10-Language Transcript vs. Intent Diagnostic Bench</h2>
                  <p className="band-sub">Verified Sarvam outputs showing Gujarati script drift in Saaras rescued by vocabulary-assisted Dictate.</p>
                  <div className="editorial-table-wrap" tabIndex={0} role="region" aria-label="10-language diagnostic table">
                    <table className="editorial-table">
                      <thead>
                        <tr>
                          <th scope="col">Language</th>
                          <th scope="col">Original &amp; Mayura Spoken</th>
                          <th scope="col">Saaras Raw + Text-LID</th>
                          <th scope="col">Dictate Vocab + Text-LID</th>
                          <th scope="col">Sarvam Prism</th>
                          <th scope="col">Embed Sim</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(diagnostics.languages).map(([code, d]) => (
                          <tr key={code} className={d.saarasScriptMismatch ? 'is-highlight' : ''}>
                            <th scope="row">{d.language} ({code})</th>
                            <td lang={tag(code)}>{d.original}<br /><small>{d.mayuraSpokenRoman}</small></td>
                            <td>{d.saarasHeard} <span className={`inline-tag ${d.saarasScriptMismatch ? 'is-warn' : 'is-ok'}`}>{d.saarasScript || 'null'}</span></td>
                            <td>{d.dictateHeard} <span className="inline-tag is-ok">{d.dictateScript} ✓</span></td>
                            <td>{Math.round(d.prism.confidence * 100)}% · {d.prism.politenessLabel} ({d.prism.politenessScore}/5)</td>
                            <td>{d.embeddingSimilarity}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="editorial-band">
                  <h2>11 Integrated Sarvam AI Products &amp; Content Studio Dubbing</h2>
                  <div className="dub-strip">
                    <p>
                      <strong>Content Studio (/dubbing/jobs):</strong> Verified cross-language dubbing job{' '}
                      <code>{diagnostics.contentStudioDub.sourceLang}</code> → <code>{diagnostics.contentStudioDub.targetLangs.join(', ')}</code>{' '}
                      · Status: <strong>{diagnostics.contentStudioDub.status}</strong>.
                    </p>
                    <button
                      type="button"
                      className="btn-secondary-arch btn-xs"
                      onClick={async () => {
                        if (!isLive) { setStatusMsg('Live Content Studio dubbing requires the Live Sarvam API.'); return }
                        try {
                          const r = await api.postJson('dub', { source: 'hi', targets: ['ta'] })
                          setStatusMsg(`Content Studio job created: ${r.data.jobId} (${r.data.status})`)
                        } catch (err) {
                          setStatusMsg((err as { status?: number }).status === 429 ? 'Daily Content Studio dub quota reached.' : 'Could not create dub job right now.')
                        }
                      }}
                    >
                      Test live dub job
                    </button>
                  </div>
                  <div className="products-grid">
                    {PRODUCTS.map((p, i) => (
                      <article key={p.name} className="product-cell">
                        <h3>{i < 9 ? `0${i + 1}` : i + 1}. {p.name}</h3>
                        <code>{p.ep}</code>
                        <p>{p.desc}</p>
                      </article>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {activeSubTab === 'scanner' && (
              <div id="scannerView" className="lab-stack">
                <div className="band-head">
                  <div>
                    <h2>Street Menu &amp; Fare-Card Scanner (Document AI)</h2>
                    <p className="band-sub">Upload a street menu, auto tariff card, or medicine slip—or tap a pre-scanned board below—to generate an instant playable ordering round.</p>
                  </div>
                  <label className="btn-primary-arch btn-compact upload-label">
                    <input type="file" id="menuFile" accept="image/png,image/jpeg,image/webp,application/pdf" className="visually-hidden" onChange={handleUploadMenu} />
                    <span>{isLive ? 'Upload / snap street photo (Live)' : 'Upload / snap street photo'}</span>
                  </label>
                </div>
                {scanStatus && <p id="scanStatus" className="panel-status" role="status">{scanStatus}</p>}
                <div className="scanner-grid">
                  {allScannedCards.map(card => (
                    <article key={card.id} className="scanner-card">
                      <div className="scanner-card-head">
                        <h3>{card.label || card.title}</h3>
                        <span className="kicker-chip">{card.city || 'Your Scan'}</span>
                      </div>
                      <p className="band-sub">{card.pipeline || 'Sarvam Document AI'} · {card.blockCount || card.items.length} layout blocks</p>
                      <div className="scanner-items">
                        {card.items.map((item, idx) => (
                          <button key={idx} type="button" className="scanner-item-btn" onClick={() => launchScannedItem(card, item)}>
                            <span>{item.name}</span>
                            <strong>₹{item.price} · Order →</strong>
                          </button>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
                {activeScannedItem && (
                  <div id="customOrderStage" className="editorial-band active-scan-stage">
                    <p className="dock-kicker">GENERATED FROM DOCUMENT AI + MAYURA</p>
                    <h3>Order “{activeScannedItem.item.name}” (₹{activeScannedItem.item.price}) in {languages[labLang][0]}</h3>
                    <p className="scan-phrase" lang={tag(labLang)}>{activeScannedItem.line}</p>
                    {activeScannedItem.roman && <p><strong>Spoken cue:</strong> {activeScannedItem.roman}</p>}
                    <p className="band-sub"><strong>Meaning:</strong> {activeScannedItem.english}</p>
                    <div className="outcome-actions">
                      {isLive && (
                        <button
                          type="button"
                          className="btn-primary-arch btn-compact"
                          disabled={activeScannedItem.hearing}
                          onClick={async () => {
                            setActiveScannedItem(prev => prev ? { ...prev, hearing: true, hearStatus: 'Synthesizing live street voice…' } : prev)
                            try {
                              const { blob, latencyMs, cache } = await api.fetchWav('say-custom', { text: activeScannedItem.line.slice(0, 120), lang: labLang, mode: 'street' })
                              const u = URL.createObjectURL(blob)
                              onPlayBlobUrl(u)
                              setTimeout(() => URL.revokeObjectURL(u), 30000)
                              setActiveScannedItem(prev => prev ? { ...prev, hearing: false, hearStatus: `Played live via Sarvam's latest TTS model (${latencyMs} ms${cache === 'hit' ? ' · edge cache hit' : ''}).` } : prev)
                            } catch (err) {
                              setActiveScannedItem(prev => prev ? { ...prev, hearing: false, hearStatus: (err as { status?: number }).status === 429 ? 'Hourly quota reached.' : 'Voice unavailable.' } : prev)
                            }
                          }}
                        >
                          Hear live via Sarvam TTS
                        </button>
                      )}
                      <button type="button" className="btn-secondary-arch btn-compact" onClick={() => onJumpToScene(activeScannedItem.card.sceneId || 'chai')}>
                        Practise full {SCENES[activeScannedItem.card.sceneId || 'chai'].name} →
                      </button>
                    </div>
                    {activeScannedItem.hearStatus && <p className="panel-status" role="status">{activeScannedItem.hearStatus}</p>}
                  </div>
                )}
              </div>
            )}

            {activeSubTab === 'agent' && (
              <div id="agentView" className="lab-stack">
                <div className="band-head">
                  <div>
                    <h2>Live Street Vendor Voice Agent (sarvam-105b-conversations)</h2>
                    <p className="band-sub">Talk openly with Mohan, Ravi, or Meera in colloquial Indian speech.</p>
                  </div>
                  <select aria-label="Choose street vendor" value={agentScene} onChange={e => setAgentScene(e.target.value as SceneId)}>
                    <option value="chai">Mohan · Mumbai Chai Stall</option>
                    <option value="auto">Ravi · Bengaluru Auto Stand</option>
                    <option value="pharmacy">Meera · Neighborhood Medicals</option>
                  </select>
                </div>
                <div id="agentFeed" className="agent-transcript" aria-live="polite">
                  {agentMessages.map((m, idx) => (
                    <div key={idx} className={`agent-turn ${m.kind}`}>
                      <span className="agent-role">{m.role}</span>
                      <p className="agent-text">{m.text}</p>
                      {m.gloss && <p className="agent-gloss">{m.gloss}</p>}
                    </div>
                  ))}
                </div>
                <form id="agentForm" className="inline-type-form" onSubmit={handleAgentSubmit}>
                  <label htmlFor="agentInput" className="visually-hidden">Say or type anything to the vendor</label>
                  <input id="agentInput" maxLength={200} autoComplete="off" value={agentInput} onChange={e => setAgentInput(e.target.value)} placeholder="Try: Ek cutting chai, adrak zyada aur cheeni kam..." />
                  <button type="submit" className="btn-primary-arch btn-compact">Send turn</button>
                </form>
                {agentStatus && <p id="agentStatus" className="panel-status" role="status">{agentStatus}</p>}

                <section className="editorial-band" aria-labelledby="coworkCoachHeading">
                  <div className="band-head">
                    <div>
                      <h2 id="coworkCoachHeading">Personalize City Street Drill (Sarvam Cowork Managed Agent)</h2>
                      <p className="band-sub">
                        Live deployed Managed Agent (<code>gullylingo-street-coach</code>) builds a 3-step local survival drill in {languages[labLang][0]} for any Indian city errand.
                      </p>
                    </div>
                  </div>
                  <form id="coworkPlanForm" className="custom-bench-form" onSubmit={handleCoworkSubmit}>
                    <div className="bench-select">
                      <label htmlFor="coworkCitySelect">Indian city</label>
                      <select id="coworkCitySelect" value={coworkCity} onChange={e => setCoworkCity(e.target.value)}>
                        {['Bengaluru', 'Mumbai', 'Chennai', 'Hyderabad', 'Kolkata', 'Ahmedabad', 'Kochi', 'Pune'].map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div className="bench-grow">
                      <label htmlFor="coworkGoalInput">Street situation</label>
                      <input
                        id="coworkGoalInput"
                        maxLength={160}
                        value={coworkGoal}
                        onChange={e => setCoworkGoal(e.target.value)}
                        placeholder="e.g. Negotiate an auto meter near Indiranagar metro"
                      />
                    </div>
                    <button type="submit" id="coworkPlanBtn" className="btn-primary-arch btn-compact" disabled={coworkBusy}>
                      {coworkBusy ? 'Planning…' : 'Plan 3-step drill'}
                    </button>
                  </form>
                  {coworkSteps.length > 0 && (
                    <ol className="cowork-steps-list">
                      {coworkSteps.map((st, idx) => (
                        <li key={idx} className="cowork-step-item">
                          <span className="col-num">0{idx + 1}</span>
                          <span>{st}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {coworkStatus && <p id="coworkStatus" className="panel-status" role="status">{coworkStatus}</p>}
                </section>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
