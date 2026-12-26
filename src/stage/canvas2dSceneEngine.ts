import gsap from 'gsap'
import type { SceneAnimState, SceneMediaEntry } from '../types/gullylingo'
import type { LivingSceneEngine } from './pixiSceneEngine'
import {
  computeCoverRect,
  computeLayerTransform,
  createMotionState,
  stepMotionState,
  type MotionEngineState
} from './sceneMotion'

function loadHtmlImage(url: string, fallback?: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => {
      if (fallback && fallback !== url) {
        const img2 = new Image()
        img2.decoding = 'async'
        img2.onload = () => resolve(img2)
        img2.onerror = () => resolve(null)
        img2.src = fallback
      } else {
        resolve(null)
      }
    }
    img.src = url
  })
}

/**
 * Lightweight HTML5 Canvas 2D renderer fallback for constrained devices or disabled WebGL.
 * Shares the exact same 4-layer depth composition, GSAP timelines, steam, dust,
 * chai pour, digital auto fare meter, and pharmacy counter interactions as PixiJS.
 */
export async function createCanvas2dSceneEngine(
  container: HTMLElement,
  entry: SceneMediaEntry,
  reducedMotion: boolean,
  isMobileInit: boolean
): Promise<LivingSceneEngine> {
  const canvas = document.createElement('canvas')
  canvas.style.position = 'absolute'
  canvas.style.inset = '0'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.display = 'block'
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const ctx = canvas.getContext('2d', { alpha: true })
  if (!ctx) throw new Error('Canvas 2D unavailable')

  let isMobile = isMobileInit
  let stageW = Math.max(300, Math.round(container.clientWidth || 1280))
  let stageH = Math.max(200, Math.round(container.clientHeight || 585))
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  let paused = false
  let destroyed = false
  let rafId = 0
  let lastTs = 0

  const motion: MotionEngineState = createMotionState(entry, reducedMotion, isMobile)
  const gsapCtx = gsap.context(() => {})

  const layerDefs = [entry.layers.bg, entry.layers.mid, entry.layers.char, entry.layers.fg]
  const images = await Promise.all(layerDefs.map(l => loadHtmlImage(l.webp, l.fallback)))
  const layersLoaded = images.filter(Boolean).length

  if (destroyed) {
    canvas.remove()
    throw new Error('Destroyed before Canvas2D ready')
  }

  function applySize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(stageW * dpr)
    canvas.height = Math.round(stageH * dpr)
  }
  applySize()

  function applyStateChoreography(nextState: SceneAnimState, nextStep: number) {
    motion.animState = nextState
    motion.step = nextStep
    gsapCtx.add(() => {
      gsap.killTweensOf(motion.rig)
      if (motion.reducedMotion) {
        motion.rig.camZoom = 1.055
        motion.rig.meterFlagDown = nextStep >= 1 ? 1 : 0
        motion.rig.meterValue = nextStep >= 1 ? 30 : 0
        motion.rig.dosageGlow = nextStep >= 2 ? 1 : 0
        motion.rig.receiptSlide = nextStep >= 3 ? 1 : 0
        return
      }
      if (nextState === 'listening') {
        gsap.to(motion.rig, { camZoom: 1.085, charLeanX: -4, charTiltDeg: -0.9, pourSpeed: 0.72, duration: 0.6, ease: 'power2.out' })
      } else if (nextState === 'speaking') {
        gsap.to(motion.rig, { camZoom: 1.07, charLeanX: -2, charTiltDeg: 0.5, pourSpeed: 1.08, duration: 0.45, ease: 'power2.out' })
      } else if (nextState === 'success') {
        const tl = gsap.timeline()
        tl.to(motion.rig, { camZoom: 1.08, charNodY: 6, charTiltDeg: 1.3, pourSpeed: 1.35, reactionFlash: 1, duration: 0.24, ease: 'power2.out' })
          .to(motion.rig, { charNodY: -2, charTiltDeg: -0.4, duration: 0.2, ease: 'power2.inOut' })
          .to(motion.rig, { camZoom: 1.055, charNodY: 0, charTiltDeg: 0, pourSpeed: 1.0, reactionFlash: 0, duration: 0.65, ease: 'power2.out' })
      } else if (nextState === 'wrong') {
        const tl = gsap.timeline()
        tl.to(motion.rig, { pourSpeed: 0.25, charTiltDeg: -2.2, wrongShake: -1, duration: 0.12 })
          .to(motion.rig, { wrongShake: 0.8, charTiltDeg: 1.7, duration: 0.14 })
          .to(motion.rig, { wrongShake: 0, charTiltDeg: 0, pourSpeed: 0.92, duration: 0.4 })
      } else {
        gsap.to(motion.rig, { camZoom: 1.055, charNodY: 0, charTiltDeg: 0, charLeanX: 0, pourSpeed: 1, duration: 0.7 })
      }

      if (entry.id === 'auto') {
        if (nextStep >= 1) gsap.to(motion.rig, { meterFlagDown: 1, meterValue: Math.max(30, motion.rig.meterValue), duration: 0.5, ease: 'back.out(1.6)' })
        else gsap.to(motion.rig, { meterFlagDown: 0, meterValue: 0, duration: 0.3 })
      } else if (entry.id === 'pharmacy') {
        gsap.to(motion.rig, {
          dosageGlow: nextStep >= 2 ? 1 : 0,
          receiptSlide: nextStep >= 3 ? 1 : 0,
          duration: 0.45
        })
      }
    })
  }

  function renderFrame(dtSec: number) {
    if (destroyed) return
    stepMotionState(motion, entry, dtSec)

    const frame = isMobile ? entry.framing.mobile : entry.framing.desktop
    const t = motion.elapsed
    const imgW = 1344
    const imgH = 756

    ctx!.save()
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx!.clearRect(0, 0, stageW, stageH)

    let charRect = computeCoverRect(imgW, imgH, stageW, stageH, frame.focusX, frame.focusY, frame.zoom, frame.zoom)
    let fgRect = charRect
    let midRect = charRect

    for (let i = 0; i < layerDefs.length; i++) {
      const def = layerDefs[i]
      const img = images[i]
      if (!img) continue
      const tf = computeLayerTransform(def.id, def.depth, motion, entry, stageW, stageH, isMobile)
      const cover = computeCoverRect(imgW, imgH, stageW, stageH, frame.focusX, frame.focusY, tf.scaleX, tf.scaleY)
      const cx = cover.x + cover.w * 0.5 + tf.tx
      const cy = cover.y + cover.h * 0.5 + tf.ty
      ctx!.save()
      ctx!.translate(cx, cy)
      if (tf.rotationRad) ctx!.rotate(tf.rotationRad)
      ctx!.drawImage(img, -cover.w * 0.5, -cover.h * 0.5, cover.w, cover.h)
      ctx!.restore()
      if (def.id === 'char') charRect = { x: cover.x + tf.tx, y: cover.y + tf.ty, w: cover.w, h: cover.h }
      if (def.id === 'fg') fgRect = { x: cover.x + tf.tx, y: cover.y + tf.ty, w: cover.w, h: cover.h }
      if (def.id === 'mid') midRect = { x: cover.x + tf.tx, y: cover.y + tf.ty, w: cover.w, h: cover.h }
    }

    const toStage = (r: { x: number; y: number; w: number; h: number }, nx: number, ny: number) => ({
      x: r.x + nx * r.w,
      y: r.y + ny * r.h
    })

    // Scene 1: Flowing golden chai pour
    if (entry.id === 'chai') {
      const spout = toStage(charRect, 0.671, 0.556)
      const cup = toStage(charRect, 0.686, 0.654)
      const wave = motion.reducedMotion ? 0 : Math.sin(t * 10.5) * 1.1
      ctx!.save()
      ctx!.strokeStyle = `rgba(244, 185, 88, ${(0.24 + motion.rig.pourGlow * 0.34).toFixed(2)})`
      ctx!.lineWidth = 3.2
      ctx!.lineCap = 'round'
      ctx!.beginPath()
      ctx!.moveTo(spout.x, spout.y)
      ctx!.quadraticCurveTo((spout.x + cup.x) * 0.5 + 3 + wave, (spout.y + cup.y) * 0.5 - 2, cup.x, cup.y)
      ctx!.stroke()
      ctx!.restore()
    }

    // Multi-ribbon curling steam puffs
    for (let i = 0; i < motion.steam.length; i++) {
      const p = motion.steam[i]
      const refRect = entry.anchors.steamEmitters[p.emitterIdx].kind === 'pour' ? charRect : fgRect
      const pt = toStage(refRect, p.x, p.y)
      const prog = p.age / p.life
      const alpha = Math.min(1, prog * 4.5) * Math.pow(1 - prog, 1.35) * p.opacity
      if (alpha <= 0.01) continue
      const rad = (p.size * refRect.w) * (0.42 + prog * 0.9)
      const g = ctx!.createRadialGradient(pt.x, pt.y, rad * 0.1, pt.x, pt.y, rad)
      g.addColorStop(0, `rgba(255, 250, 240, ${(alpha * 0.65).toFixed(3)})`)
      g.addColorStop(1, 'rgba(255, 250, 240, 0)')
      ctx!.fillStyle = g
      ctx!.beginPath()
      ctx!.ellipse(pt.x, pt.y, rad, rad * 1.35, Math.sin(t + p.phase) * 0.25, 0, Math.PI * 2)
      ctx!.fill()
    }

    // Floating sunlit dust motes
    for (let i = 0; i < motion.dust.length; i++) {
      const m = motion.dust[i]
      const pt = toStage(midRect, m.x, m.y)
      const alpha = m.alpha * (0.55 + Math.sin(t * 2.1 + m.phase) * 0.45)
      ctx!.fillStyle = `rgba(255, 240, 194, ${alpha.toFixed(3)})`
      ctx!.beginPath()
      ctx!.arc(pt.x, pt.y, m.radius, 0, Math.PI * 2)
      ctx!.fill()
    }

    // Scene 2 & 3 interactive meter and GST slip overlays render in CinematicStage above both Mode A video and Mode B canvas.

    ctx!.restore()
  }

  function loop(ts: number) {
    if (destroyed || paused || motion.reducedMotion) return
    const dt = lastTs ? (ts - lastTs) / 1000 : 0.016
    lastTs = ts
    renderFrame(dt)
    rafId = requestAnimationFrame(loop)
  }

  renderFrame(0.016)
  if (!reducedMotion) {
    rafId = requestAnimationFrame(loop)
  }

  return {
    kind: 'canvas2d',
    setAnimState(state, step) {
      applyStateChoreography(state, step)
      if (motion.reducedMotion) renderFrame(0.016)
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
      if (paused) {
        cancelAnimationFrame(rafId)
      } else if (!motion.reducedMotion && !destroyed) {
        lastTs = 0
        rafId = requestAnimationFrame(loop)
      }
    },
    setReducedMotion(reduced) {
      motion.reducedMotion = reduced
      if (reduced) {
        cancelAnimationFrame(rafId)
        renderFrame(0.016)
      } else if (!paused && !destroyed) {
        lastTs = 0
        rafId = requestAnimationFrame(loop)
      }
    },
    resize(w, h, nextMobile) {
      if (destroyed) return
      stageW = Math.max(240, Math.round(w))
      stageH = Math.max(180, Math.round(h))
      isMobile = nextMobile
      applySize()
      renderFrame(0.016)
    },
    paintToCanvas(destCtx, destW, destH) {
      const frame = entry.framing.desktop
      const cover = computeCoverRect(1344, 756, destW, destH, frame.focusX, frame.focusY, 1.0, 1.0)
      for (const img of images) {
        if (img) destCtx.drawImage(img, cover.x, cover.y, cover.w, cover.h)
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
      cancelAnimationFrame(rafId)
      gsapCtx.revert()
      canvas.remove()
    }
  }
}
