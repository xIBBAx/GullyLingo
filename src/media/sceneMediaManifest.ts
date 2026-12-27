import type { SceneMediaEntry, StageWorldId } from '../types/gullylingo'
import videoPlates from './video-plates.json'

type VideoPlateRegistry = Partial<Record<StageWorldId, SceneMediaEntry['videos']>>
const plates = videoPlates as VideoPlateRegistry

export const SCENE_MEDIA_MANIFEST: Record<StageWorldId, SceneMediaEntry> = {
  chai: {
    id: 'chai',
    kicker: 'MUMBAI · SCENE 01',
    city: 'Mumbai',
    sceneNumber: '01',
    characterName: 'Mohan',
    ariaLabel: 'Mohan pouring steaming cutting chai behind a weathered teal wood counter in a sunlit Mumbai lane.',
    posters: {
      desktop: {
        avif: './scenes/chai/poster-desktop.avif',
        webp: './scenes/chai/poster-desktop.webp',
        fallback: './scenes/chai/poster-desktop.jpg',
        width: 1344,
        height: 756
      },
      mobile: {
        avif: './scenes/chai/poster-mobile.avif',
        webp: './scenes/chai/poster-mobile.webp',
        fallback: './scenes/chai/poster-mobile.jpg',
        width: 780,
        height: 624
      }
    },
    layers: {
      bg: { id: 'bg', webp: './scenes/chai/layer-bg.webp', fallback: './scenes/chai/poster-desktop.jpg', depth: 0.14 },
      mid: { id: 'mid', webp: './scenes/chai/layer-mid.webp', fallback: './scenes/chai/layer-mid.webp', depth: 0.42 },
      char: { id: 'char', webp: './scenes/chai/layer-char.webp', fallback: './scenes/chai/layer-char.webp', depth: 0.72, breathe: true, pivot: { x: 0.67, y: 0.75 } },
      fg: { id: 'fg', webp: './scenes/chai/layer-fg.webp', fallback: './scenes/chai/layer-fg.webp', depth: 1.0, sway: true }
    },
    videos: plates.chai || {},
    anchors: {
      steamEmitters: [
        { x: 0.342, y: 0.682, scale: 1.05, driftX: 0.008, opacity: 0.62, kind: 'glass' },
        { x: 0.688, y: 0.628, scale: 0.74, driftX: 0.006, opacity: 0.52, kind: 'pour' }
      ],
      dustRegion: { x0: 0.04, y0: 0.08, x1: 0.62, y1: 0.78, count: 24, color: '#FFF0C4' },
      sunbeam: { x: 0.24, y: 0.22, angleDeg: 32, width: 0.42, color: '#FFE8B0' },
      characterPivot: { x: 0.68, y: 0.76 },
      reactionAnchor: { x: 0.34, y: 0.70 }
    },
    framing: {
      desktop: { focusX: 0.50, focusY: 0.34, zoom: 1.055, driftX: 0.28, driftY: 0.16 },
      mobile: { focusX: 0.68, focusY: 0.42, zoom: 1.06, driftX: 0.22, driftY: 0.14 }
    },
    videoObjectPos: {
      desktop: [0.50, 0.34],
      mobile: [0.50, 0.40]
    },
    defaultAmbientColor: '#E8DAC2'
  },

  auto: {
    id: 'auto',
    kicker: 'BENGALURU · SCENE 02',
    city: 'Bengaluru',
    sceneNumber: '02',
    characterName: 'Driver',
    ariaLabel: 'Ravi smiles beside the fare meter in a sunlit yellow-and-black auto-rickshaw.',
    posters: {
      desktop: {
        avif: './scenes/auto/poster-desktop.avif',
        webp: './scenes/auto/poster-desktop.webp',
        fallback: './scenes/auto/poster-desktop.jpg',
        width: 1344,
        height: 756
      },
      mobile: {
        avif: './scenes/auto/poster-mobile.avif',
        webp: './scenes/auto/poster-mobile.webp',
        fallback: './scenes/auto/poster-mobile.jpg',
        width: 780,
        height: 624
      }
    },
    layers: {
      bg: { id: 'bg', webp: './scenes/auto/layer-bg.webp', fallback: './scenes/auto/poster-desktop.jpg', depth: 0.14 },
      mid: { id: 'mid', webp: './scenes/auto/layer-mid.webp', fallback: './scenes/auto/layer-mid.webp', depth: 0.44 },
      char: { id: 'char', webp: './scenes/auto/layer-char.webp', fallback: './scenes/auto/layer-char.webp', depth: 0.74, breathe: true, pivot: { x: 0.74, y: 0.68 } },
      fg: { id: 'fg', webp: './scenes/auto/layer-fg.webp', fallback: './scenes/auto/layer-fg.webp', depth: 1.0, sway: true }
    },
    videos: plates.auto || {},
    anchors: {
      steamEmitters: [],
      dustRegion: { x0: 0.04, y0: 0.10, x1: 0.56, y1: 0.72, count: 22, color: '#FFF0C2' },
      sunbeam: { x: 0.26, y: 0.20, angleDeg: 28, width: 0.38, color: '#FFE7AE' },
      characterPivot: { x: 0.73, y: 0.66 },
      reactionAnchor: { x: 0.72, y: 0.20 }
    },
    framing: {
      desktop: { focusX: 0.50, focusY: 0.22, zoom: 1.055, driftX: 0.24, driftY: 0.14 },
      mobile: { focusX: 0.68, focusY: 0.36, zoom: 1.06, driftX: 0.18, driftY: 0.12 }
    },
    videoObjectPos: {
      desktop: [0.50, 0.16],
      mobile: [0.50, 0.12]
    },
    defaultAmbientColor: '#E5D8BF'
  },

  pharmacy: {
    id: 'pharmacy',
    kicker: 'PHARMACY · SCENE 03',
    city: 'Local Chemist',
    sceneNumber: '03',
    characterName: 'Pharmacist',
    ariaLabel: 'Pharmacist Meera examining a medicine box and prescription slip behind a sunlit glass-top counter lined with apothecary shelves.',
    posters: {
      desktop: {
        avif: './scenes/pharmacy/poster-desktop.avif',
        webp: './scenes/pharmacy/poster-desktop.webp',
        fallback: './scenes/pharmacy/poster-desktop.jpg',
        width: 1344,
        height: 756
      },
      mobile: {
        avif: './scenes/pharmacy/poster-mobile.avif',
        webp: './scenes/pharmacy/poster-mobile.webp',
        fallback: './scenes/pharmacy/poster-mobile.jpg',
        width: 780,
        height: 624
      }
    },
    layers: {
      bg: { id: 'bg', webp: './scenes/pharmacy/layer-bg.webp', fallback: './scenes/pharmacy/poster-desktop.jpg', depth: 0.14 },
      mid: { id: 'mid', webp: './scenes/pharmacy/layer-mid.webp', fallback: './scenes/pharmacy/layer-mid.webp', depth: 0.42 },
      char: { id: 'char', webp: './scenes/pharmacy/layer-char.webp', fallback: './scenes/pharmacy/layer-char.webp', depth: 0.72, breathe: true, pivot: { x: 0.68, y: 0.72 } },
      fg: { id: 'fg', webp: './scenes/pharmacy/layer-fg.webp', fallback: './scenes/pharmacy/layer-fg.webp', depth: 1.0 }
    },
    videos: plates.pharmacy || {},
    anchors: {
      steamEmitters: [],
      dustRegion: { x0: 0.02, y0: 0.10, x1: 0.50, y1: 0.80, count: 24, color: '#FFF4CE' },
      sunbeam: { x: 0.18, y: 0.24, angleDeg: 36, width: 0.44, color: '#FFECB8' },
      characterPivot: { x: 0.68, y: 0.72 },
      reactionAnchor: { x: 0.43, y: 0.81 }
    },
    framing: {
      desktop: { focusX: 0.50, focusY: 0.34, zoom: 1.055, driftX: 0.22, driftY: 0.14 },
      mobile: { focusX: 0.64, focusY: 0.42, zoom: 1.06, driftX: 0.18, driftY: 0.12 }
    },
    videoObjectPos: {
      desktop: [0.50, 0.34],
      mobile: [0.50, 0.38]
    },
    defaultAmbientColor: '#E7DCC6'
  },

  lab: {
    id: 'lab',
    kicker: 'VOICE LAB',
    city: 'Mumbai Studio',
    sceneNumber: '04',
    characterName: 'Studio',
    ariaLabel: 'Sunlit Mumbai studio desk by an open teal casement window with a steaming chai glass, brass condenser microphone, headphones, and notebook.',
    posters: {
      desktop: {
        avif: './scenes/lab/poster-desktop.avif',
        webp: './scenes/lab/poster-desktop.webp',
        fallback: './scenes/lab/poster-desktop.jpg',
        width: 1344,
        height: 756
      },
      mobile: {
        avif: './scenes/lab/poster-mobile.avif',
        webp: './scenes/lab/poster-mobile.webp',
        fallback: './scenes/lab/poster-mobile.jpg',
        width: 780,
        height: 520
      }
    },
    layers: {
      bg: { id: 'bg', webp: './scenes/lab/layer-bg.webp', fallback: './scenes/lab/poster-desktop.jpg', depth: 0.14 },
      mid: { id: 'mid', webp: './scenes/lab/layer-mid.webp', fallback: './scenes/lab/layer-mid.webp', depth: 0.42 },
      char: { id: 'char', webp: './scenes/lab/layer-char.webp', fallback: './scenes/lab/layer-char.webp', depth: 0.72 },
      fg: { id: 'fg', webp: './scenes/lab/layer-fg.webp', fallback: './scenes/lab/layer-fg.webp', depth: 1.0, sway: true }
    },
    videos: plates.lab || {},
    anchors: {
      steamEmitters: [
        { x: 0.451, y: 0.625, scale: 0.92, driftX: 0.008, opacity: 0.58, kind: 'glass' }
      ],
      dustRegion: { x0: 0.06, y0: 0.08, x1: 0.66, y1: 0.72, count: 24, color: '#FFF2C8' },
      sunbeam: { x: 0.28, y: 0.24, angleDeg: 30, width: 0.42, color: '#FFEBB4' },
      characterPivot: { x: 0.648, y: 0.50 },
      reactionAnchor: { x: 0.648, y: 0.445 }
    },
    framing: {
      desktop: { focusX: 0.50, focusY: 0.50, zoom: 1.05, driftX: 0.24, driftY: 0.13 },
      mobile: { focusX: 0.52, focusY: 0.48, zoom: 1.055, driftX: 0.18, driftY: 0.11 }
    },
    videoObjectPos: {
      desktop: [0.50, 0.54],
      mobile: [0.50, 0.50]
    },
    defaultAmbientColor: '#E8DAC2'
  },

  pocket: {
    id: 'pocket',
    kicker: 'POCKET',
    city: 'Mumbai Terminus',
    sceneNumber: '05',
    characterName: 'Traveler',
    ariaLabel: 'Sunlit Mumbai heritage railway terminus plaza at golden hour with a backpack traveler, dappled banyan canopy, folded street map on a stone ledge, and yellow-black auto-rickshaw.',
    posters: {
      desktop: {
        avif: './scenes/pocket/poster-desktop.avif',
        webp: './scenes/pocket/poster-desktop.webp',
        fallback: './scenes/pocket/poster-desktop.jpg',
        width: 1344,
        height: 756
      },
      mobile: {
        avif: './scenes/pocket/poster-mobile.avif',
        webp: './scenes/pocket/poster-mobile.webp',
        fallback: './scenes/pocket/poster-mobile.jpg',
        width: 780,
        height: 520
      }
    },
    layers: {
      bg: { id: 'bg', webp: './scenes/pocket/layer-bg.webp', fallback: './scenes/pocket/poster-desktop.jpg', depth: 0.14 },
      mid: { id: 'mid', webp: './scenes/pocket/layer-mid.webp', fallback: './scenes/pocket/layer-mid.webp', depth: 0.42 },
      char: { id: 'char', webp: './scenes/pocket/layer-char.webp', fallback: './scenes/pocket/layer-char.webp', depth: 0.74, breathe: true },
      fg: { id: 'fg', webp: './scenes/pocket/layer-fg.webp', fallback: './scenes/pocket/layer-fg.webp', depth: 1.0, sway: true }
    },
    videos: plates.pocket || {},
    anchors: {
      steamEmitters: [],
      dustRegion: { x0: 0.04, y0: 0.08, x1: 0.94, y1: 0.72, count: 26, color: '#FFF0C4' },
      sunbeam: { x: 0.42, y: 0.18, angleDeg: 26, width: 0.48, color: '#FFE9B2' },
      characterPivot: { x: 0.63, y: 0.66 },
      reactionAnchor: { x: 0.16, y: 0.78 }
    },
    framing: {
      desktop: { focusX: 0.50, focusY: 0.46, zoom: 1.05, driftX: 0.26, driftY: 0.14 },
      mobile: { focusX: 0.54, focusY: 0.45, zoom: 1.055, driftX: 0.20, driftY: 0.12 }
    },
    videoObjectPos: {
      desktop: [0.50, 0.46],
      mobile: [0.50, 0.44]
    },
    defaultAmbientColor: '#E7DAC3'
  }
}

const SHARP_LOOP = 1440
/** Use the 1440p loop only where a 720p one would look soft and the device can spare the work. */
export function wantsSharpLoop() {
  if (typeof window === 'undefined' || window.innerWidth <= 820) return false
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number }
  if (nav.connection?.saveData || /2g|3g/.test(nav.connection?.effectiveType ?? '')) return false
  if ((nav.hardwareConcurrency ?? 8) < 4 || (nav.deviceMemory ?? 8) < 4) return false
  const pixels = Math.max(window.innerWidth * .35, window.innerHeight - 64) * (window.devicePixelRatio || 1)
  return pixels > SHARP_LOOP * .62
}

export function getSceneMedia(sceneId: StageWorldId): SceneMediaEntry {
  return SCENE_MEDIA_MANIFEST[sceneId]
}

/**
 * Resolves an eligible video plate source for Mode A (with strict same-origin safety for test overrides).
 */
export function resolveVideoPlate(
  entry: SceneMediaEntry,
  animState: keyof SceneMediaEntry['videos'],
  isMobile: boolean,
  search = typeof location !== 'undefined' ? location.search : ''
) {
  try {
    const override = new URLSearchParams(search).get('videoPlate')
    if (override && /^\.\/scenes\/[\w/-]+\.(?:webm|mp4)$/.test(override)) {
      return {
        webm: override.endsWith('.webm') ? override : undefined,
        mp4: override.endsWith('.mp4') ? override : undefined,
        width: isMobile ? 780 : 1344,
        height: isMobile ? 624 : 756,
        loop: true
      }
    }
  } catch {}
  const stateBucket =
    entry.videos[animState]
    || (animState === 'speaking' ? entry.videos.listening : undefined)
    || entry.videos.idle
  if (!stateBucket) return null
  return isMobile ? (stateBucket.mobile || stateBucket.desktop || null) : (stateBucket.desktop || stateBucket.mobile || null)
}
