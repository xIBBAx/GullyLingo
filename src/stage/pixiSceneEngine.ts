import { Application, Assets, Container, DisplacementFilter, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js'
import type { SceneAnimState, SceneMediaEntry } from '../types/gullylingo'
import {
  computeCoverRect,
  computeLayerTransform,
  createMotionState,
  stepMotionState,
  type MotionEngineState
} from './sceneMotion'
import gsap from 'gsap'

function createRadialTexture(size: number, innerColor: string, midColor: string, outerColor: string): Texture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const r = size / 2
  const g = ctx.createRadialGradient(r, r, size * 0.04, r, r, r)
  g.addColorStop(0, innerColor)
  g.addColorStop(0.45, midColor)
  g.addColorStop(1, outerColor)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return Texture.from(c)
}

function createDisplacementMapTexture(size = 256): Texture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const data = img.data
  // Tileable smooth multi-octave sinusoidal wind wave map (zero harsh noise seams)
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2
      const vx = 0.5 + 0.28 * Math.sin(nx * 2 + ny) + 0.16 * Math.cos(nx * 3 - ny * 2)
      const vy = 0.5 + 0.28 * Math.cos(nx - ny * 2) + 0.16 * Math.sin(nx * 2 + ny * 3)
      const idx = (y * size + x) * 4
      data[idx] = Math.round(vx * 255)
      data[idx + 1] = Math.round(vy * 255)
      data[idx + 2] = 128
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = Texture.from(c)
  tex.source.addressMode = 'repeat'
  return tex
}

export interface LivingSceneEngine {
  readonly kind: 'pixi' | 'canvas2d'
  setAnimState(state: SceneAnimState, step: number): void
  setPointer(nx: number, ny: number): void
  setDeviceTilt(nx: number, ny: number): void
  setPaused(paused: boolean): void
  setReducedMotion(reduced: boolean): void
  resize(width: number, height: number, isMobile: boolean): void
  paintToCanvas(ctx: CanvasRenderingContext2D, destW: number, destH: number): void
  getMetrics(): { fps: number; frameCount: number; layersLoaded: number; particleCount: number }
  destroy(): void
}

async function loadTextureSafe(url: string, fallbackUrl?: string): Promise<Texture | null> {
  try {
    return await Assets.load<Texture>(url)
  } catch {
    if (fallbackUrl && fallbackUrl !== url) {
      try {
        return await Assets.load<Texture>(fallbackUrl)
      } catch {
        return null
      }
    }
    return null
  }
}

export async function createPixiSceneEngine(
  container: HTMLElement,
  entry: SceneMediaEntry,
  reducedMotion: boolean,
  isMobileInit: boolean
): Promise<LivingSceneEngine> {
  const app = new Application()
  const rect = container.getBoundingClientRect()
  const initW = Math.max(300, Math.round(rect.width || container.clientWidth || 1280))
  const initH = Math.max(200, Math.round(rect.height || container.clientHeight || 585))

  await app.init({
    width: initW,
    height: initH,
    preference: 'webgl',
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    backgroundAlpha: 0,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false
  })

  app.canvas.style.position = 'absolute'
  app.canvas.style.inset = '0'
  app.canvas.style.width = '100%'
  app.canvas.style.height = '100%'
  app.canvas.style.display = 'block'
  app.canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(app.canvas)

  let isMobile = isMobileInit
  let stageW = initW
  let stageH = initH
  let paused = false
  let destroyed = false

  const motion: MotionEngineState = createMotionState(entry, reducedMotion, isMobile)
  const gsapCtx = gsap.context(() => {})

  // Load 4 true depth layers in parallel (with fallback to desktop poster if any layer fails)
  const layerDefs = [entry.layers.bg, entry.layers.mid, entry.layers.char, entry.layers.fg]
  const loadedTextures = await Promise.all(
    layerDefs.map(l => loadTextureSafe(l.webp, l.fallback))
  )

  if (destroyed) {
    app.destroy({ removeView: true }, { children: true, texture: false })
    throw new Error('Destroyed before init completed')
  }

  const root = new Container()
  app.stage.addChild(root)

  const layerOrder: Array<'bg' | 'mid' | 'char' | 'fg'> = ['bg', 'mid', 'char', 'fg']
  const layerContainers: Partial<Record<'bg' | 'mid' | 'char' | 'fg', Container>> = {}
  const layerSprites: Partial<Record<'bg' | 'mid' | 'char' | 'fg', Sprite>> = {}
  let layersLoaded = 0

  layerOrder.forEach((id, idx) => {
    const tex = loadedTextures[idx]
    if (!tex) return
    layersLoaded++
    const wrap = new Container()
    const sp = new Sprite(tex)
    sp.anchor.set(0.5, 0.5)
    wrap.addChild(sp)
    root.addChild(wrap)
    layerContainers[id] = wrap
    layerSprites[id] = sp
  })

  // Procedural GPU textures (owned by this engine, destroyed on teardown)
  const steamTex = createRadialTexture(96, 'rgba(255,250,240,0.44)', 'rgba(250,243,230,0.18)', 'rgba(250,243,230,0)')
  const dustTex = createRadialTexture(32, 'rgba(255,244,205,0.92)', 'rgba(255,224,150,0.35)', 'rgba(255,224,150,0)')
  const glowTex = createRadialTexture(128, 'rgba(255,228,162,0.34)', 'rgba(255,204,112,0.10)', 'rgba(255,204,112,0)')
  const dropTex = createRadialTexture(24, 'rgba(255,232,174,0.95)', 'rgba(218,140,46,0.75)', 'rgba(180,96,24,0)')
  const dispTex = createDisplacementMapTexture(256)
  const ownedTextures = [steamTex, dustTex, glowTex, dropTex, dispTex]

  // Subtle GPU wind displacement on environmental atmospheric layer (never distorts character face!)
  const dispSprite = new Sprite(dispTex)
  dispSprite.width = 512
  dispSprite.height = 512
  dispSprite.visible = false
  app.stage.addChild(dispSprite)

  const windLayer = new Container()
  const fxOverlay = new Container()
  const steamLayer = new Container()
  const dustLayer = new Container()
  const diegeticLayer = new Container()

  // Apply gentle fluid wind displacement filter to steam plumes for organic curling motion
  const steamDispFilter = new DisplacementFilter({ sprite: dispSprite, scale: { x: 10, y: 6 } })
  steamLayer.filters = reducedMotion ? [] : [steamDispFilter]

  root.addChild(windLayer)
  root.addChild(fxOverlay)
  root.addChild(steamLayer)
  root.addChild(dustLayer)
  root.addChild(diegeticLayer)

  // Warm sunlight shaft + dappled leaf-shadow overlay
  const sunGlow = new Sprite(glowTex)
  sunGlow.anchor.set(0.5, 0.5)
  sunGlow.blendMode = 'screen'
  fxOverlay.addChild(sunGlow)

  const dappledOverlay = new Graphics()
  fxOverlay.addChild(dappledOverlay)

  // Flowing golden chai stream graphics + droplets (Scene 1)
  const pourGraphics = new Graphics()
  const pourDropSprites: Sprite[] = []
  if (entry.id === 'chai') {
    fxOverlay.addChild(pourGraphics)
    for (let i = 0; i < motion.pourDrops.length; i++) {
      const s = new Sprite(dropTex)
      s.anchor.set(0.5, 0.5)
      fxOverlay.addChild(s)
      pourDropSprites.push(s)
    }
  }

  // Steam particle sprites
  const steamSprites: Sprite[] = motion.steam.map(() => {
    const s = new Sprite(steamTex)
    s.anchor.set(0.5, 0.5)
    steamLayer.addChild(s)
    return s
  })

  // Dust mote sprites
  const dustSprites: Sprite[] = motion.dust.map(() => {
    const s = new Sprite(dustTex)
    s.anchor.set(0.5, 0.5)
    dustLayer.addChild(s)
    return s
  })

  // Character natural eye-blink graphic (soft curved eyelid tint over eyes when blinking)
  const blinkGfx = new Graphics()
  diegeticLayer.addChild(blinkGfx)

  // Scene-specific diegetic animated elements
  let meterBg: Graphics | null = null
  let meterText: Text | null = null
  let meterLed: Graphics | null = null
  let pharmacyFx: Graphics | null = null
  let pharmacySlipText: Text | null = null

  if (entry.id === 'auto') {
    meterBg = new Graphics()
    meterLed = new Graphics()
    meterText = new Text({
      text: '₹ 00.00',
      style: new TextStyle({
        fontFamily: '"Atkinson Hyperlegible Next", ui-monospace, monospace',
        fontSize: 13,
        fontWeight: '600',
        fill: '#F3D89A',
        letterSpacing: 0.5
      })
    })
    meterText.anchor.set(0.5, 0.5)
    diegeticLayer.addChild(meterBg, meterText, meterLed)
  } else if (entry.id === 'pharmacy') {
    pharmacyFx = new Graphics()
    pharmacySlipText = new Text({
      text: 'MEERA MEDICALS\n1-0-1 After Food · ₹32',
      style: new TextStyle({
        fontFamily: '"Atkinson Hyperlegible Next", sans-serif',
        fontSize: 11,
        fontWeight: '600',
        fill: '#244634',
        lineHeight: 15
      })
    })
    pharmacySlipText.alpha = 0
    diegeticLayer.addChild(pharmacyFx, pharmacySlipText)
  }

  function applyStateChoreography(nextState: SceneAnimState, nextStep: number) {
    motion.animState = nextState
    motion.step = nextStep
    gsapCtx.add(() => {
      gsap.killTweensOf(motion.rig)
      if (motion.reducedMotion) {
        motion.rig.camZoom = 1.055
        motion.rig.charNodY = 0
        motion.rig.charTiltDeg = 0
        motion.rig.charLeanX = 0
        motion.rig.wrongShake = 0
        motion.rig.meterFlagDown = nextStep >= 1 ? 1 : 0
        motion.rig.meterValue = nextStep >= 1 ? 30 : 0
        motion.rig.dosageGlow = nextStep >= 2 ? 1 : 0
        motion.rig.receiptSlide = nextStep >= 3 ? 1 : 0
        return
      }

      if (nextState === 'listening') {
        gsap.to(motion.rig, { camZoom: 1.088, charLeanX: -4, charTiltDeg: -0.9, pourSpeed: 0.72, duration: 0.65, ease: 'power2.out' })
      } else if (nextState === 'speaking') {
        gsap.to(motion.rig, { camZoom: 1.072, charLeanX: -2, charTiltDeg: 0.5, pourSpeed: 1.08, pourGlow: 0.92, duration: 0.5, ease: 'power2.out' })
      } else if (nextState === 'success') {
        const tl = gsap.timeline()
        tl.to(motion.rig, { camZoom: 1.082, charNodY: 6, charTiltDeg: 1.4, pourSpeed: 1.35, pourGlow: 1.0, reactionFlash: 1, duration: 0.24, ease: 'power2.out' })
          .to(motion.rig, { charNodY: -2, charTiltDeg: -0.4, duration: 0.22, ease: 'power2.inOut' })
          .to(motion.rig, { charNodY: 4, charTiltDeg: 0.8, duration: 0.2, ease: 'power2.inOut' })
          .to(motion.rig, { camZoom: 1.058, charNodY: 0, charTiltDeg: 0, pourSpeed: 1.0, reactionFlash: 0, duration: 0.7, ease: 'power2.out' })
      } else if (nextState === 'wrong') {
        const tl = gsap.timeline()
        tl.to(motion.rig, { pourSpeed: 0.25, charTiltDeg: -2.4, wrongShake: -1, duration: 0.12, ease: 'power2.out' })
          .to(motion.rig, { wrongShake: 0.85, charTiltDeg: 1.9, duration: 0.14, ease: 'power1.inOut' })
          .to(motion.rig, { wrongShake: -0.45, charTiltDeg: -1.1, duration: 0.14, ease: 'power1.inOut' })
          .to(motion.rig, { wrongShake: 0, charTiltDeg: 0, pourSpeed: 0.92, duration: 0.45, ease: 'power2.out' })
      } else {
        gsap.to(motion.rig, { camZoom: 1.055, camOffsetX: 0, camOffsetY: 0, charNodY: 0, charTiltDeg: 0, charLeanX: 0, pourSpeed: 1, pourGlow: 0.72, duration: 0.75, ease: 'power2.out' })
      }

      // Diegetic scene milestones persist cleanly across speaking / idle transitions
      if (entry.id === 'auto') {
        if (nextStep >= 1) {
          gsap.to(motion.rig, { meterFlagDown: 1, meterValue: Math.max(30, motion.rig.meterValue), duration: 0.55, ease: 'back.out(1.6)' })
        } else {
          gsap.to(motion.rig, { meterFlagDown: 0, meterValue: 0, duration: 0.35 })
        }
      } else if (entry.id === 'pharmacy') {
        gsap.to(motion.rig, {
          dosageGlow: nextStep >= 2 ? 1 : 0,
          receiptSlide: nextStep >= 3 ? 1 : 0,
          duration: 0.5,
          ease: 'power3.out'
        })
      }
    })
  }

  function layoutAndRender(dtSec: number) {
    if (destroyed || paused) return
    stepMotionState(motion, entry, dtSec)

    const frame = isMobile ? entry.framing.mobile : entry.framing.desktop
    const t = motion.elapsed
    const imgW = 1344
    const imgH = 756

    // Scroll subtle GPU wind displacement map
    if (!motion.reducedMotion) {
      dispSprite.x = (t * 24) % 256
      dispSprite.y = (t * -32) % 256
    }

    // Position all 4 independent depth layers (bg -> mid -> char -> fg)
    let charRect = computeCoverRect(imgW, imgH, stageW, stageH, frame.focusX, frame.focusY, frame.zoom, frame.zoom)
    let fgRect = charRect
    let midRect = charRect

    for (let i = 0; i < layerDefs.length; i++) {
      const def = layerDefs[i]
      const sp = layerSprites[def.id]
      if (!sp) continue
      const tf = computeLayerTransform(def.id, def.depth, motion, entry, stageW, stageH, isMobile)
      const cover = computeCoverRect(imgW, imgH, stageW, stageH, frame.focusX, frame.focusY, tf.scaleX, tf.scaleY)
      sp.width = cover.w
      sp.height = cover.h
      sp.x = cover.x + cover.w * 0.5 + tf.tx
      sp.y = cover.y + cover.h * 0.5 + tf.ty
      sp.rotation = tf.rotationRad
      if (def.id === 'char') charRect = { x: cover.x + tf.tx, y: cover.y + tf.ty, w: cover.w, h: cover.h }
      if (def.id === 'fg') fgRect = { x: cover.x + tf.tx, y: cover.y + tf.ty, w: cover.w, h: cover.h }
      if (def.id === 'mid') midRect = { x: cover.x + tf.tx, y: cover.y + tf.ty, w: cover.w, h: cover.h }
    }

    const toStage = (rectRef: { x: number; y: number; w: number; h: number }, nx: number, ny: number) => ({
      x: rectRef.x + nx * rectRef.w,
      y: rectRef.y + ny * rectRef.h
    })

    // Warm sunlit breathing atmospheric glow
    const sunPos = toStage(midRect, entry.anchors.sunbeam.x, entry.anchors.sunbeam.y)
    sunGlow.x = sunPos.x + (motion.reducedMotion ? 0 : Math.sin(t * 0.55) * 14)
    sunGlow.y = sunPos.y + (motion.reducedMotion ? 0 : Math.cos(t * 0.41) * 8)
    sunGlow.width = stageW * 0.62
    sunGlow.height = stageH * 0.72
    sunGlow.alpha = 0.22 + (motion.reducedMotion ? 0 : Math.sin(t * 0.65) * 0.06) + motion.rig.reactionFlash * 0.14

    // Moving dappled morning sunlight patches across counter / auto seat / pharmacy glass
    dappledOverlay.clear()
    if (!motion.reducedMotion) {
      if (entry.id === 'chai') {
        for (let k = 0; k < 5; k++) {
          const sway = Math.sin(t * 0.95 + k * 1.4) * 10
          const pt = toStage(fgRect, 0.18 + k * 0.085, 0.76 - k * 0.025)
          dappledOverlay.ellipse(pt.x + sway, pt.y + Math.cos(t * 0.8 + k) * 3, 26 + (k % 2) * 10, 8, )
          dappledOverlay.fill({ color: 0xffe49e, alpha: 0.065 + Math.sin(t * 1.1 + k) * 0.025 })
        }
      } else if (entry.id === 'auto') {
        // Side mirror sun-glint shimmer + dappled rain-tree light across leather backrest
        const mirrorPt = toStage(midRect, 0.552, 0.278)
        const glint = 0.18 + Math.max(0, Math.sin(t * 1.6)) * 0.24
        dappledOverlay.circle(mirrorPt.x, mirrorPt.y, 16)
        dappledOverlay.fill({ color: 0xfff3cc, alpha: glint * 0.5 })
        for (let k = 0; k < 3; k++) {
          const pt = toStage(fgRect, 0.09 + k * 0.08, 0.74 + k * 0.03)
          dappledOverlay.ellipse(pt.x + Math.sin(t * 1.1 + k) * 9, pt.y, 28, 9)
          dappledOverlay.fill({ color: 0xffe39a, alpha: 0.06 })
        }
      } else if (entry.id === 'pharmacy') {
        // Specular sunlight shimmer sweeping gently across the polished glass counter & blister strip
        const sweepFrac = (Math.sin(t * 0.62) * 0.5 + 0.5)
        const sheenPt = toStage(fgRect, 0.28 + sweepFrac * 0.24, 0.80)
        dappledOverlay.ellipse(sheenPt.x, sheenPt.y, 58, 12)
        dappledOverlay.fill({ color: 0xfff6dc, alpha: 0.085 })
      } else if (entry.id === 'lab') {
        // Warm sunlit dappled patches moving across the studio wooden desk + acoustic mic aura when speaking
        for (let k = 0; k < 4; k++) {
          const pt = toStage(fgRect, 0.34 + k * 0.14, 0.78 + (k % 2) * 0.04)
          dappledOverlay.ellipse(pt.x + Math.sin(t * 0.9 + k * 1.5) * 11, pt.y, 32, 9)
          dappledOverlay.fill({ color: 0xffe7a6, alpha: 0.07 })
        }
        const micPt = toStage(charRect, 0.642, 0.42)
        const pulse = motion.animState === 'speaking' ? (0.45 + Math.sin(t * 7.5) * 0.35) : (0.14 + Math.sin(t * 1.6) * 0.06)
        const ringR = (motion.animState === 'speaking' ? 28 + Math.sin(t * 6.2) * 10 : 20 + Math.sin(t * 1.6) * 4) * (stageW / 1280)
        dappledOverlay.circle(micPt.x, micPt.y, ringR)
        dappledOverlay.stroke({ width: 1.5, color: 0xffe49a, alpha: pulse })
        if (motion.animState === 'speaking') {
          dappledOverlay.circle(micPt.x, micPt.y, ringR * 1.48)
          dappledOverlay.stroke({ width: 1.1, color: 0xd8eadb, alpha: pulse * 0.65 })
        }
      } else if (entry.id === 'pocket') {
        // Moving dappled banyan-leaf shadows across the sunlit stone ledge, folded map, and terminus cobblestones
        for (let k = 0; k < 5; k++) {
          const pt = toStage(fgRect, 0.06 + k * 0.09, 0.76 + (k % 2) * 0.05)
          dappledOverlay.ellipse(pt.x + Math.sin(t * 1.05 + k * 1.3) * 10, pt.y, 30, 10)
          dappledOverlay.fill({ color: 0xffe6a4, alpha: 0.065 })
        }
      }
    }

    // Scene 1: Continuous flowing golden chai stream from kettle spout -> held glass
    if (entry.id === 'chai') {
      pourGraphics.clear()
      const spout = toStage(charRect, 0.671, 0.556)
      const cup = toStage(charRect, 0.686, 0.654)
      const wave = motion.reducedMotion ? 0 : Math.sin(t * 10.5) * 1.1
      const streamAlpha = 0.24 + motion.rig.pourGlow * 0.34
      // Inner luminous golden tea ribbon
      pourGraphics.moveTo(spout.x, spout.y)
      pourGraphics.quadraticCurveTo((spout.x + cup.x) * 0.5 + 3 + wave, (spout.y + cup.y) * 0.5 - 2, cup.x, cup.y)
      pourGraphics.stroke({ width: 3.2, color: 0xf4b958, alpha: streamAlpha, cap: 'round' })
      // Rippling tea surface highlight inside Mohan's held glass
      const rippleR = 5 + (motion.reducedMotion ? 0 : (Math.sin(t * 9.2) * 0.5 + 0.5) * 4.2)
      pourGraphics.ellipse(cup.x, cup.y + 1, rippleR, rippleR * 0.34)
      pourGraphics.stroke({ width: 1.4, color: 0xfff2cf, alpha: 0.45 * motion.rig.pourSpeed })

      // Travelling luminous golden droplets along the arched pour curve
      for (let i = 0; i < motion.pourDrops.length; i++) {
        const d = motion.pourDrops[i]
        const sp = pourDropSprites[i]
        const u = d.t
        const inv = 1 - u
        const ctrlX = (spout.x + cup.x) * 0.5 + 3 + wave
        const ctrlY = (spout.y + cup.y) * 0.5 - 2
        sp.x = inv * inv * spout.x + 2 * inv * u * ctrlX + u * u * cup.x + Math.sin(t * 14 + i) * 0.8
        sp.y = inv * inv * spout.y + 2 * inv * u * ctrlY + u * u * cup.y
        sp.scale.set((0.18 + d.size * 0.16) * (stageW / 1280))
        sp.alpha = Math.sin(u * Math.PI) * 0.55 * motion.rig.pourSpeed
      }
    }

    // Dynamic multi-ribbon curling steam particles (anchored to cutting chai glass + kettle)
    for (let i = 0; i < motion.steam.length; i++) {
      const p = motion.steam[i]
      const sp = steamSprites[i]
      const refRect = entry.anchors.steamEmitters[p.emitterIdx].kind === 'pour' ? charRect : fgRect
      const pt = toStage(refRect, p.x, p.y)
      const prog = p.age / p.life
      const fadeIn = Math.min(1, prog * 4.5)
      const fadeOut = Math.pow(1 - prog, 1.35)
      const sizePx = (p.size * refRect.w) * (0.65 + prog * 1.55)
      sp.x = pt.x
      sp.y = pt.y
      sp.width = sizePx * (1 + Math.sin(t * 1.8 + p.phase) * 0.16)
      sp.height = sizePx * 1.45
      sp.rotation = Math.sin(t * 1.4 + p.phase) * 0.35
      sp.alpha = fadeIn * fadeOut * p.opacity * (1 + motion.rig.reactionFlash * 0.35)
    }

    // Floating sunlit dust motes
    for (let i = 0; i < motion.dust.length; i++) {
      const m = motion.dust[i]
      const sp = dustSprites[i]
      const pt = toStage(midRect, m.x, m.y)
      const twinkle = 0.55 + Math.sin(t * 2.1 + m.phase) * 0.45
      sp.x = pt.x + (motion.reducedMotion ? 0 : -motion.pointerX * 16 * m.depth)
      sp.y = pt.y + (motion.reducedMotion ? 0 : -motion.pointerY * 10 * m.depth)
      const sz = m.radius * 3.8 * (isMobile ? 0.85 : 1)
      sp.width = sz
      sp.height = sz
      sp.alpha = m.alpha * twinkle
    }

    // Subtle organic eye blink animation anchored to character eye region
    blinkGfx.clear()
    if (!motion.reducedMotion && motion.blinkProgress > 0.08) {
      const eyeCoords: Record<string, Array<[number, number, number]>> = {
        chai: [[0.720, 0.326, 0.0085], [0.742, 0.340, 0.008]],
        auto: [[0.695, 0.214, 0.0095], [0.728, 0.197, 0.009]],
        pharmacy: [[0.648, 0.404, 0.009], [0.671, 0.396, 0.008]]
      }
      const eyes = eyeCoords[entry.id] || []
      for (const [ex, ey, er] of eyes) {
        const ep = toStage(charRect, ex, ey)
        const rx = er * charRect.w
        const ry = Math.max(1.5, rx * 0.52 * motion.blinkProgress)
        blinkGfx.ellipse(ep.x, ep.y, rx, ry)
        blinkGfx.fill({ color: 0xc98b5b, alpha: 0.72 * motion.blinkProgress })
        blinkGfx.moveTo(ep.x - rx * 0.9, ep.y + ry * 0.35)
        blinkGfx.lineTo(ep.x + rx * 0.9, ep.y + ry * 0.35)
        blinkGfx.stroke({ width: 1.5, color: 0x2a1c14, alpha: 0.78 * motion.blinkProgress })
      }
    }

    // Scene 2: Digital auto fare meter is rendered as a crisp Mode-A/Mode-B synchronized overlay in CinematicStage
    if (meterBg && meterText && meterLed) {
      meterBg.clear()
      meterLed.clear()
      meterText.alpha = 0
    }

    // Scene 3: Subtle counter blister ring in Mode B; dosage/GST receipt card renders in CinematicStage above video
    if (entry.id === 'pharmacy' && pharmacyFx && pharmacySlipText) {
      pharmacyFx.clear()
      pharmacySlipText.alpha = 0
      const blisterPt = toStage(fgRect, 0.432, 0.818)
      if (motion.step >= 1 || motion.animState === 'success') {
        const ringAlpha = 0.25 + (motion.reducedMotion ? 0.1 : Math.sin(t * 3.1) * 0.12)
        pharmacyFx.ellipse(blisterPt.x, blisterPt.y, 42, 16)
        pharmacyFx.stroke({ width: 1.8, color: 0x3a845e, alpha: ringAlpha })
      }
    }
  }

  const onTick = (ticker: { deltaMS: number }) => {
    layoutAndRender(ticker.deltaMS / 1000)
  }

  // Paint initial frame immediately so first render is never blank
  layoutAndRender(0.016)
  if (!reducedMotion) {
    app.ticker.add(onTick)
  }

  return {
    kind: 'pixi',
    setAnimState(state, step) {
      applyStateChoreography(state, step)
      if (motion.reducedMotion) layoutAndRender(0.016)
    },
    setPointer(nx, ny) {
      motion.pointerTargetX = nx
      motion.pointerTargetY = ny
    },
    setDeviceTilt(nx, ny) {
      motion.tiltX = nx
      motion.tiltY = ny
    },
    setPaused(nextPaused) {
      paused = nextPaused
      if (destroyed) return
      if (paused) {
        app.ticker.stop()
      } else if (!motion.reducedMotion) {
        app.ticker.start()
      }
    },
    setReducedMotion(reduced) {
      motion.reducedMotion = reduced
      steamLayer.filters = reduced ? [] : [steamDispFilter]
      if (reduced) {
        app.ticker.remove(onTick)
        layoutAndRender(0.016)
      } else if (!paused) {
        app.ticker.remove(onTick)
        app.ticker.add(onTick)
        app.ticker.start()
      }
    },
    resize(w, h, nextMobile) {
      if (destroyed) return
      stageW = Math.max(240, Math.round(w))
      stageH = Math.max(180, Math.round(h))
      isMobile = nextMobile
      app.renderer.resize(stageW, stageH, Math.min(window.devicePixelRatio || 1, 2))
      layoutAndRender(0.016)
    },
    paintToCanvas(ctx, destW, destH) {
      // Composite directly from loaded HTML image/source for crisp share-card export
      const bgTex = loadedTextures[0]
      const res = bgTex?.source?.resource as CanvasImageSource | undefined
      if (res) {
        const frame = entry.framing.desktop
        const cover = computeCoverRect(1344, 756, destW, destH, frame.focusX, frame.focusY, 1.0, 1.0)
        for (const tex of loadedTextures) {
          const r = tex?.source?.resource as CanvasImageSource | undefined
          if (r) ctx.drawImage(r, cover.x, cover.y, cover.w, cover.h)
        }
      }
    },
    getMetrics() {
      return {
        fps: motion.reducedMotion ? 0 : motion.fps,
        frameCount: motion.frameCount,
        layersLoaded,
        particleCount: motion.steam.length + motion.dust.length + motion.pourDrops.length
      }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      gsapCtx.revert()
      app.ticker.remove(onTick)
      app.ticker.stop()
      ownedTextures.forEach(tex => tex.destroy(true))
      app.destroy({ removeView: true }, { children: true, texture: false })
    }
  }
}
