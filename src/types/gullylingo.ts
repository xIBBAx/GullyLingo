export type SceneId = 'chai' | 'auto' | 'pharmacy'
export type StageWorldId = SceneId | 'lab' | 'pocket'
export type TopTabId = StageWorldId
export type LabSubTabId = 'prosody' | 'report' | 'agent' | 'pause' | 'fare' | 'turn'
export type LabPanelId = 'dubbing' | 'diagnostics' | 'city'
export type DeepViewId = TopTabId | 'scanner' | Exclude<LabSubTabId, 'prosody'>
export type LangCode = 'hi' | 'mr' | 'ta' | 'kn' | 'te' | 'ml' | 'bn' | 'gu' | 'pa' | 'od'
export type HintLangCode = 'en' | LangCode
export type DeliveryMode = 'clear' | 'street'
export interface LessonPlayback {
  part: 'line' | 'model' | 'response' | 'mine'
  index: number
  mode: DeliveryMode
}
export type SceneAnimState = 'idle' | 'listening' | 'speaking' | 'success' | 'wrong'
export type SceneRendererKind = 'video' | 'pixi' | 'canvas2d' | 'poster'

export interface LessonRow {
  title: string
  goal: string
  meaning: string
  english: string
  tip: string
  criterion: string
  intents?: Record<string, string>
  targetIntent?: string
  line: string
  latin: string
  model: string
  phonetic: string
  response: string
  questionOnly?: boolean
  helps: [string, string]
}

export interface SceneMeta {
  id: SceneId
  name: string
  shortName: string
  city: string
  vendor: string
  venue: string
  defaultLang: LangCode
  badge: string
  finishTitle: string
  finishSummary: string
  finishAction: string
  cardSubtitle: string
  englishMeaning: [string, string, string]
  vocabulary: Array<{ word: string; sounds_like: string[]; description: string }>
}

export interface ResponsiveImageAsset {
  avif?: string
  webp: string
  fallback: string
  width: number
  height: number
}

export interface LayerAsset {
  id: 'bg' | 'mid' | 'char' | 'fg'
  webp: string
  fallback: string
  depth: number
  breathe?: boolean
  sway?: boolean
  pivot?: { x: number; y: number }
}

export interface SteamEmitter {
  x: number
  y: number
  scale: number
  driftX: number
  opacity: number
  kind: 'glass' | 'pour' | 'ambient'
}

export interface VideoPlateSource {
  webm?: string
  mp4?: string
  width: number
  height: number
  loop: boolean
  durationSec?: number
}

export interface SceneFraming {
  focusX: number
  focusY: number
  zoom: number
  driftX: number
  driftY: number
}

export interface SceneMediaEntry {
  id: StageWorldId
  kicker: string
  city: string
  sceneNumber: string
  characterName: string
  ariaLabel: string
  posters: {
    desktop: ResponsiveImageAsset
    mobile: ResponsiveImageAsset
  }
  layers: {
    bg: LayerAsset
    mid: LayerAsset
    char: LayerAsset
    fg: LayerAsset
  }
  videos: Partial<Record<SceneAnimState, {
    desktop?: VideoPlateSource
    mobile?: VideoPlateSource
  }>>
  anchors: {
    steamEmitters: SteamEmitter[]
    dustRegion: { x0: number; y0: number; x1: number; y1: number; count: number; color: string }
    sunbeam: { x: number; y: number; angleDeg: number; width: number; color: string }
    characterPivot: { x: number; y: number }
    reactionAnchor: { x: number; y: number }
  }
  framing: {
    desktop: SceneFraming
    mobile: SceneFraming
  }
  videoObjectPos: {
    desktop: [number, number]
    mobile: [number, number]
  }
  defaultAmbientColor: string
}

export interface PrismSummary {
  topIntent?: string
  intent?: string
  confidence?: number
  matched?: boolean
  needsRepair?: boolean
  politenessScore?: number
  politenessLabel?: string
  understoodProb?: number
}

export interface VerdictResult {
  pass: boolean
  feedback: string
  style?: 'live' | 'example' | 'meaning'
  matchedHint?: LangCode
}

export interface LiveTurnResponse {
  transcript: string
  verdict: VerdictResult
  prism?: PrismSummary | null
  saaras?: { text: string; languageCode?: string; scriptCode?: string; latencyMs?: number }
  dictate?: { text: string; languageCode?: string; scriptCode?: string; latencyMs?: number }
  transcriptsDiffer?: boolean
  vendorReply?: { vendor: string; reply: string; gloss?: string }
  replyAudioBase64?: string
  timingsMs?: Record<string, number>
}

export interface DialogueOption {
  index: number
  numberLabel: string
  phrase: string
  nativeText: string
  meaning: string
  isCorrect: boolean
  stepOrigin: number
}

export interface WavAnalysis {
  rateHz: number
  clipMs: number
  spanMs: number
  paddingMs: number
  startFrac: number
  endFrac: number
  peaks: number[]
}

export interface StageControllerHandle {
  rendererKind: SceneRendererKind
  paintToCanvas: (ctx: CanvasRenderingContext2D, destW: number, destH: number) => void
  getMetrics: () => {
    renderer: SceneRendererKind
    fps: number
    frameCount: number
    activeVideo: boolean
    reducedMotion: boolean
    layersLoaded: number
    particleCount: number
  }
}
