import type { SceneAnimState, SceneMediaEntry, StageWorldId } from '../types/gullylingo'

export interface SteamParticle {
  emitterIdx: number
  x: number
  y: number
  age: number
  life: number
  size: number
  phase: number
  speedY: number
  driftX: number
  opacity: number
}

export interface DustMote {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  phase: number
  alpha: number
  depth: number
}

export interface PourDrop {
  t: number
  speed: number
  size: number
  wobble: number
}

export interface MotionRig {
  // GSAP-tweenable choreography values
  camZoom: number
  camOffsetX: number
  camOffsetY: number
  charNodY: number
  charTiltDeg: number
  charLeanX: number
  pourSpeed: number
  pourGlow: number
  reactionFlash: number
  meterValue: number
  meterFlagDown: number // 0 = up (standby), 1 = down (hired)
  receiptSlide: number // 0 = hidden, 1 = slid onto counter
  dosageGlow: number // 0..1
  wrongShake: number // -1..1
}

export interface MotionEngineState {
  sceneId: StageWorldId
  elapsed: number
  animState: SceneAnimState
  step: number
  reducedMotion: boolean
  pointerTargetX: number
  pointerTargetY: number
  pointerX: number
  pointerY: number
  tiltX: number
  tiltY: number
  blinkProgress: number // 0 = open, 1 = closed
  nextBlinkAt: number
  rig: MotionRig
  steam: SteamParticle[]
  dust: DustMote[]
  pourDrops: PourDrop[]
  fpsSamples: number[]
  fps: number
  frameCount: number
}

export function createDefaultRig(): MotionRig {
  return {
    camZoom: 1.055,
    camOffsetX: 0,
    camOffsetY: 0,
    charNodY: 0,
    charTiltDeg: 0,
    charLeanX: 0,
    pourSpeed: 1,
    pourGlow: 0.72,
    reactionFlash: 0,
    meterValue: 0,
    meterFlagDown: 0,
    receiptSlide: 0,
    dosageGlow: 0,
    wrongShake: 0
  }
}

export function createMotionState(
  entry: SceneMediaEntry,
  reducedMotion: boolean,
  isMobile: boolean
): MotionEngineState {
  const steam: SteamParticle[] = []
  const perEmitter = isMobile ? 11 : 17
  entry.anchors.steamEmitters.forEach((em, idx) => {
    for (let i = 0; i < perEmitter; i++) {
      const life = 2.6 + (i % 5) * 0.45
      steam.push({
        emitterIdx: idx,
        x: em.x,
        y: em.y,
        age: (i / perEmitter) * life,
        life,
        size: (0.018 + (i % 4) * 0.0055) * em.scale,
        phase: i * 1.37 + idx * 2.1,
        speedY: (0.044 + (i % 3) * 0.009) * em.scale,
        driftX: em.driftX,
        opacity: em.opacity
      })
    }
  })

  const dust: DustMote[] = []
  const dr = entry.anchors.dustRegion
  const dustCount = isMobile ? Math.min(14, dr.count) : dr.count
  for (let i = 0; i < dustCount; i++) {
    const seed = (i + 1) * 1.6180339
    const fx = (seed * 13.37) % 1
    const fy = (seed * 29.73) % 1
    dust.push({
      x: dr.x0 + fx * (dr.x1 - dr.x0),
      y: dr.y0 + fy * (dr.y1 - dr.y0),
      vx: 0.0038 + (i % 5) * 0.0012,
      vy: 0.0014 + (i % 3) * 0.0007,
      radius: 1.1 + (i % 4) * 0.55,
      phase: seed * 6.28,
      alpha: 0.22 + (i % 4) * 0.11,
      depth: 0.35 + (i % 3) * 0.3
    })
  }

  const pourDrops: PourDrop[] = []
  if (entry.id === 'chai') {
    for (let i = 0; i < 16; i++) {
      pourDrops.push({
        t: i / 16,
        speed: 1.55 + (i % 4) * 0.18,
        size: 0.65 + (i % 3) * 0.28,
        wobble: (i % 2 === 0 ? 1 : -1) * 0.0012
      })
    }
  }

  return {
    sceneId: entry.id,
    elapsed: 0,
    animState: 'idle',
    step: 0,
    reducedMotion,
    pointerTargetX: 0,
    pointerTargetY: 0,
    pointerX: 0,
    pointerY: 0,
    tiltX: 0,
    tiltY: 0,
    blinkProgress: 0,
    nextBlinkAt: 2.6,
    rig: createDefaultRig(),
    steam,
    dust,
    pourDrops,
    fpsSamples: [],
    fps: 60,
    frameCount: 0
  }
}

export function stepMotionState(
  state: MotionEngineState,
  entry: SceneMediaEntry,
  dtSec: number
): void {
  const dt = Math.min(Math.max(dtSec, 0.001), 0.05)
  state.frameCount++
  if (dtSec > 0 && dtSec < 0.5) {
    state.fpsSamples.push(1 / dtSec)
    if (state.fpsSamples.length > 30) state.fpsSamples.shift()
    const sum = state.fpsSamples.reduce((a, b) => a + b, 0)
    state.fps = Math.round(sum / state.fpsSamples.length)
  }

  if (state.reducedMotion) {
    state.pointerX += (0 - state.pointerX) * 0.15
    state.pointerY += (0 - state.pointerY) * 0.15
    state.blinkProgress = 0
    return
  }

  state.elapsed += dt
  const t = state.elapsed

  // Smooth spring-like damping toward pointer + optional device tilt
  const targetX = Math.max(-1, Math.min(1, state.pointerTargetX + state.tiltX * 0.55))
  const targetY = Math.max(-1, Math.min(1, state.pointerTargetY + state.tiltY * 0.45))
  const damp = 1 - Math.exp(-5.2 * dt)
  state.pointerX += (targetX - state.pointerX) * damp
  state.pointerY += (targetY - state.pointerY) * damp

  // Natural irregular anime eye blinking (145ms crisp close/open)
  if (t >= state.nextBlinkAt) {
    const blinkAge = t - state.nextBlinkAt
    const blinkDur = 0.155
    if (blinkAge >= blinkDur) {
      state.blinkProgress = 0
      // Pseudo-organic interval between 2.8s and 5.4s
      const jitter = Math.abs(Math.sin(t * 7.13 + state.frameCount * 0.11))
      state.nextBlinkAt = t + 2.8 + jitter * 2.6
    } else {
      state.blinkProgress = Math.sin((blinkAge / blinkDur) * Math.PI)
    }
  } else {
    state.blinkProgress = 0
  }

  // Update curling steam ribbons
  const emitters = entry.anchors.steamEmitters
  for (let i = 0; i < state.steam.length; i++) {
    const p = state.steam[i]
    p.age += dt
    if (p.age >= p.life) {
      const em = emitters[p.emitterIdx]
      p.age -= p.life
      p.x = em.x + (Math.sin(t * 3.1 + p.phase) * 0.008)
      p.y = em.y
    } else {
      const progress = p.age / p.life
      const curl = Math.sin(t * 2.1 + p.phase + progress * 4.8) * 0.016
      p.x += (p.driftX + curl) * dt
      p.y -= p.speedY * (0.72 + progress * 0.45) * dt
    }
  }

  // Update sunlit dust motes
  const dr = entry.anchors.dustRegion
  for (let i = 0; i < state.dust.length; i++) {
    const m = state.dust[i]
    m.x += (m.vx + Math.sin(t * 0.9 + m.phase) * 0.0022) * dt
    m.y += (m.vy + Math.cos(t * 0.7 + m.phase) * 0.0018) * dt
    if (m.x > dr.x1) m.x = dr.x0
    if (m.x < dr.x0) m.x = dr.x1
    if (m.y > dr.y1) m.y = dr.y0
    if (m.y < dr.y0) m.y = dr.y1
  }

  // Update flowing chai stream droplets (Scene 1)
  if (state.pourDrops.length > 0) {
    const mult = state.rig.pourSpeed
    for (let i = 0; i < state.pourDrops.length; i++) {
      const d = state.pourDrops[i]
      d.t = (d.t + d.speed * mult * dt) % 1
    }
  }

  // Live auto fare meter subtle rolling tick when ride is moving (Scene 2 step >= 2)
  if (state.sceneId === 'auto' && state.step >= 2 && state.rig.meterFlagDown > 0.85) {
    const tick = Math.floor((t * 0.42) % 8) * 1.5
    state.rig.meterValue = 30 + tick
  }
}

export interface ComputedLayerTransform {
  tx: number
  ty: number
  scaleX: number
  scaleY: number
  rotationRad: number
}

/**
 * Computes physically ordered per-layer 2.5D transforms (bg -> mid -> char -> fg)
 * combining continuous cinematic camera breathing, pointer parallax, engine vibration,
 * foliage breeze, and GSAP character reactions.
 */
export function computeLayerTransform(
  layerId: 'bg' | 'mid' | 'char' | 'fg',
  depth: number,
  state: MotionEngineState,
  entry: SceneMediaEntry,
  stageW: number,
  stageH: number,
  isMobile: boolean
): ComputedLayerTransform {
  const frame = isMobile ? entry.framing.mobile : entry.framing.desktop
  const t = state.elapsed
  const reduced = state.reducedMotion

  // Continuous slow cinema camera drift (keeps the scene gently alive with zero input)
  const driftX = reduced ? 0 : Math.sin(t * 0.34) * frame.driftX + Math.sin(t * 0.71) * (frame.driftX * 0.28)
  const driftY = reduced ? 0 : Math.cos(t * 0.27) * frame.driftY
  const breatheZoom = reduced ? 0 : Math.sin(t * 0.29) * 0.0085

  // Parallax excursion proportional to layer depth (bg moves least, fg moves most!)
  const maxParallaxX = (isMobile ? 14 : 26) * depth
  const maxParallaxY = (isMobile ? 7 : 13) * depth

  let tx = (driftX - state.pointerX) * maxParallaxX + state.rig.camOffsetX * depth + state.rig.wrongShake * (layerId === 'char' ? 9 : 4 * depth)
  let ty = (driftY - state.pointerY) * maxParallaxY + state.rig.camOffsetY * depth
  let scaleX = frame.zoom * (state.rig.camZoom / 1.055) + breatheZoom * depth
  let scaleY = scaleX
  let rotationRad = 0

  // Scene-specific organic physical micro-dynamics
  if (!reduced) {
    if (layerId === 'char') {
      // Continuous organic breathing + conversational speaking cadence
      const breath = Math.sin(t * 1.75) * 0.5 + 0.5
      const speakCadence = state.animState === 'speaking' ? Math.sin(t * 7.8) * 1.6 : 0
      const listenLean = state.animState === 'listening' ? -3.5 : 0
      ty += -breath * 2.2 + state.rig.charNodY + speakCadence
      tx += state.rig.charLeanX + listenLean
      scaleY += breath * 0.0085
      scaleX += breath * 0.0022
      rotationRad += ((state.rig.charTiltDeg + (state.animState === 'speaking' ? Math.sin(t * 5.2) * 0.55 : Math.sin(t * 0.85) * 0.28)) * Math.PI) / 180
    } else if (layerId === 'fg') {
      if (state.sceneId === 'auto') {
        // Authentic subtle auto-rickshaw engine idle thrum on cabin frame
        const idleRumble = Math.sin(t * 32) * 0.55 + Math.cos(t * 19) * 0.35
        ty += idleRumble
        tx += Math.sin(t * 14) * 0.25
      } else if (state.sceneId === 'chai') {
        // Gentle banyan breeze counter/foliage micro-sway
        rotationRad += (Math.sin(t * 1.15) * 0.14 * Math.PI) / 180
      } else if (state.sceneId === 'pharmacy') {
        // Subtle calm interior breathing
        tx += Math.sin(t * 0.6) * 0.6
      }
    } else if (layerId === 'mid' && state.sceneId === 'auto') {
      // Auto frame + meter shares gentle engine idle rumble
      ty += Math.sin(t * 32 + 0.4) * 0.48
    }
  }

  // Clamp shift so layer edges never expose gaps (we overscan by scale >= 1.055)
  const maxSafeX = Math.max(8, stageW * 0.042)
  const maxSafeY = Math.max(6, stageH * 0.042)
  tx = Math.max(-maxSafeX, Math.min(maxSafeX, tx))
  ty = Math.max(-maxSafeY, Math.min(maxSafeY, ty))

  return { tx, ty, scaleX, scaleY, rotationRad }
}

/**
 * Computes cover-fit drawing rect preserving art-directed focal points across
 * 16:9 desktop, ultrawide, tablet, and 390px mobile stages without awkward cropping.
 */
export function computeCoverRect(
  imgW: number,
  imgH: number,
  stageW: number,
  stageH: number,
  focusX: number,
  focusY: number,
  scaleX: number,
  scaleY: number
): { x: number; y: number; w: number; h: number } {
  const baseScale = Math.max(stageW / imgW, stageH / imgH)
  const w = imgW * baseScale * scaleX
  const h = imgH * baseScale * scaleY
  const extraW = w - stageW
  const extraH = h - stageH
  const x = -extraW * focusX
  const y = -extraH * focusY
  return { x, y, w, h }
}
