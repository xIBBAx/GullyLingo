import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { SceneAnimState, SceneRendererKind, StageControllerHandle, StageWorldId } from '../types/gullylingo'
import { getSceneMedia, resolveVideoPlate } from '../media/sceneMediaManifest'
import type { LivingSceneEngine } from './pixiSceneEngine'
import { createCanvas2dSceneEngine } from './canvas2dSceneEngine'

interface CinematicStageProps {
  sceneId: StageWorldId
  animState: SceneAnimState
  step: number
  subtitleSpeaker?: string
  subtitleText?: string
  subtitleLang?: string
  showSubtitle?: boolean
  stageVariant?: 'scene' | 'lab' | 'pocket'
  isPlayingAudio: boolean
  onToggleAudio?: () => void
  onStageHandle?: (handle: StageControllerHandle | null) => void
  headerOverlay?: React.ReactNode
}

function prefersReducedMotionNow(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function prefersSaveDataNow(): boolean {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { connection?: { saveData?: boolean } }) : null
  return Boolean(nav?.connection?.saveData)
}

function forceCanvas2DFromQuery(): boolean {
  try {
    return new URLSearchParams(location.search).get('renderer') === 'canvas2d'
  } catch {
    return false
  }
}

export const CinematicStage: React.FC<CinematicStageProps> = ({
  sceneId,
  animState,
  step,
  subtitleSpeaker = '',
  subtitleText = '',
  subtitleLang = 'hi',
  showSubtitle = true,
  stageVariant = 'scene',
  isPlayingAudio,
  onToggleAudio,
  onStageHandle,
  headerOverlay
}) => {
  const entry = getSceneMedia(sceneId)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasHostRef = useRef<HTMLDivElement | null>(null)
  const baseVideoRef = useRef<HTMLVideoElement | null>(null)
  const reactionVideoRef = useRef<HTMLVideoElement | null>(null)
  const posterImgRef = useRef<HTMLImageElement | null>(null)
  const engineRef = useRef<LivingSceneEngine | null>(null)

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 820 : false
  )
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 1280, h: 580 })
  const [systemReduced, setSystemReduced] = useState<boolean>(prefersReducedMotionNow)
  const [userPaused, setUserPaused] = useState<boolean>(false)
  const [baseVideoReady, setBaseVideoReady] = useState<boolean>(false)
  const [reactionVideoReady, setReactionVideoReady] = useState<boolean>(false)
  const [videoFailed, setVideoFailed] = useState<boolean>(false)
  const [rendererKind, setRendererKind] = useState<SceneRendererKind>('poster')

  const effectiveReduced = systemReduced || userPaused
  const saveData = prefersSaveDataNow()
  const forceCanvas2D = forceCanvas2DFromQuery()

  // Mode A dual-layer plates: stable base idle loop + zero-flicker reaction overlay when state has a dedicated clip
  const videoEligible = !videoFailed && !systemReduced && !saveData && !forceCanvas2D
  const basePlate = videoEligible ? resolveVideoPlate(entry, 'idle', isMobile) : null
  const targetPlate = videoEligible ? resolveVideoPlate(entry, animState, isMobile) : null
  const baseSrcKey = basePlate ? (basePlate.webm || basePlate.mp4 || '') : ''
  const targetSrcKey = targetPlate ? (targetPlate.webm || targetPlate.mp4 || '') : ''
  const reactionPlate = targetPlate && targetSrcKey && targetSrcKey !== baseSrcKey ? targetPlate : null

  const usingVideo = Boolean(basePlate && baseVideoReady && !videoFailed && !systemReduced)
  const usingVideoRef = useRef(usingVideo)
  usingVideoRef.current = usingVideo

  // Reset base video readiness when switching scene or breakpoint plate (preserving immediate cache-hit readyState)
  useEffect(() => {
    const v = baseVideoRef.current
    setBaseVideoReady(Boolean(v && v.readyState >= 2))
    setReactionVideoReady(false)
    setVideoFailed(false)
  }, [sceneId, baseSrcKey])

  // Reset reaction readiness only when reaction plate URL changes
  useEffect(() => {
    setReactionVideoReady(false)
  }, [targetSrcKey])

  // Track viewport breakpoint, stage box size, and reduced-motion live changes
  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotionChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches)
    mqMotion.addEventListener('change', onMotionChange)

    const onResize = () => setIsMobile(window.innerWidth <= 820)
    window.addEventListener('resize', onResize, { passive: true })

    const el = stageRef.current
    let ro: ResizeObserver | null = null
    if (el) {
      const updateBox = (w: number, h: number) => {
        if (w > 0 && h > 0) setStageSize({ w, h })
      }
      const r = el.getBoundingClientRect()
      updateBox(r.width, r.height)
      ro = new ResizeObserver(entries => {
        const cr = entries[0]?.contentRect
        if (cr) updateBox(cr.width, cr.height)
      })
      ro.observe(el)
    }

    return () => {
      mqMotion.removeEventListener('change', onMotionChange)
      window.removeEventListener('resize', onResize)
      ro?.disconnect()
    }
  }, [sceneId])

  // Mount GPU-accelerated PixiJS v8 engine (or Canvas 2D fallback) ONLY when Mode A video is ineligible or failed
  const needModeB = !basePlate || videoFailed || forceCanvas2D || systemReduced
  useEffect(() => {
    const host = canvasHostRef.current
    if (!host || !needModeB) return
    let cancelled = false
    let localEngine: LivingSceneEngine | null = null

    async function bootEngine() {
      const mobileNow = window.innerWidth <= 820
      const wantCanvas2d = forceCanvas2DFromQuery()
      try {
        if (!wantCanvas2d) {
          const { createPixiSceneEngine } = await import('./pixiSceneEngine')
          if (cancelled) return
          localEngine = await createPixiSceneEngine(host!, entry, effectiveReduced, mobileNow)
        } else {
          localEngine = await createCanvas2dSceneEngine(host!, entry, effectiveReduced, mobileNow)
        }
      } catch {
        if (cancelled) return
        try {
          localEngine = await createCanvas2dSceneEngine(host!, entry, effectiveReduced, mobileNow)
        } catch {
          localEngine = null
        }
      }

      if (cancelled) {
        localEngine?.destroy()
        return
      }
      engineRef.current = localEngine
      if (localEngine) {
        localEngine.setAnimState(animState, step)
        if (usingVideoRef.current) {
          localEngine.setPaused(true)
          setRendererKind('video')
        } else {
          setRendererKind(localEngine.kind)
        }
      } else {
        setRendererKind('poster')
      }
    }

    bootEngine()

    const ro = new ResizeObserver(entries => {
      const cr = entries[0]?.contentRect
      if (!cr || !engineRef.current) return
      engineRef.current.resize(cr.width, cr.height, window.innerWidth <= 820)
    })
    ro.observe(host)

    return () => {
      cancelled = true
      ro.disconnect()
      if (engineRef.current) {
        engineRef.current.destroy()
        engineRef.current = null
      }
      localEngine = null
    }
  }, [sceneId, needModeB])

  // Sync animState & step into running engine
  useEffect(() => {
    engineRef.current?.setAnimState(animState, step)
  }, [animState, step])

  // Sync reduced-motion / pause toggle & Mode A video pause/resume
  useEffect(() => {
    engineRef.current?.setReducedMotion(effectiveReduced)
    const vids = [baseVideoRef.current, reactionVideoRef.current]
    for (const vid of vids) {
      if (!vid) continue
      if (effectiveReduced) vid.pause()
      else if (basePlate && !document.hidden) {
        vid.play().catch(() => {})
      }
    }
  }, [effectiveReduced, basePlate, reactionPlate])

  // Pause both video & GPU loop when page hidden or video takes over
  useEffect(() => {
    const syncActive = () => {
      const hidden = document.hidden
      const activeVideo = Boolean(basePlate && baseVideoReady && !videoFailed && !systemReduced)
      engineRef.current?.setPaused(hidden || activeVideo)
      setRendererKind(activeVideo ? 'video' : (engineRef.current?.kind || 'poster'))
      const vids = [baseVideoRef.current, reactionVideoRef.current]
      for (const vid of vids) {
        if (!vid) continue
        if (hidden || effectiveReduced) vid.pause()
        else if (basePlate && !videoFailed) vid.play().catch(() => {})
      }
    }
    syncActive()
    document.addEventListener('visibilitychange', syncActive)
    return () => document.removeEventListener('visibilitychange', syncActive)
  }, [basePlate, baseVideoReady, videoFailed, systemReduced, effectiveReduced, reactionPlate])

  // Cleanly detach reaction video bytes whenever the reaction clip unmounts or swaps (prevents stale HTTP/1.1 range sockets)
  useEffect(() => {
    const vid = reactionVideoRef.current
    return () => {
      if (vid) {
        vid.pause()
        vid.removeAttribute('src')
        vid.load()
      }
    }
  }, [sceneId, targetSrcKey])

  // Cleanly detach base video element bytes on unmount / scene switch
  useEffect(() => {
    const vid = baseVideoRef.current
    return () => {
      if (vid) {
        vid.pause()
        vid.removeAttribute('src')
        vid.load()
      }
    }
  }, [sceneId, baseSrcKey])

  // Pointer parallax & optional safe DeviceOrientation tilt (Mode B)
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onPointerMove = (e: PointerEvent) => {
      if (effectiveReduced || !engineRef.current) return
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1
      engineRef.current.setPointer(nx, ny)
    }
    const onPointerLeave = () => {
      engineRef.current?.setPointer(0, 0)
    }
    el.addEventListener('pointermove', onPointerMove, { passive: true })
    el.addEventListener('pointerleave', onPointerLeave, { passive: true })

    const canAutoOrient = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window &&
      typeof (DeviceOrientationEvent as unknown as { requestPermission?: unknown }).requestPermission !== 'function'
    const onOrient = (ev: DeviceOrientationEvent) => {
      if (effectiveReduced || !engineRef.current) return
      if (typeof ev.gamma === 'number' && typeof ev.beta === 'number') {
        const tx = Math.max(-1, Math.min(1, ev.gamma / 28))
        const ty = Math.max(-1, Math.min(1, (ev.beta - 45) / 28))
        engineRef.current.setDeviceTilt(tx, ty)
      }
    }
    if (canAutoOrient) window.addEventListener('deviceorientation', onOrient, { passive: true })

    return () => {
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerleave', onPointerLeave)
      if (canAutoOrient) window.removeEventListener('deviceorientation', onOrient)
    }
  }, [effectiveReduced])

  // Expose stage handle for Share Card rendering & performance telemetry
  useEffect(() => {
    const handle: StageControllerHandle = {
      rendererKind,
      paintToCanvas: (ctx, destW, destH) => {
        const activeVid = (reactionVideoReady && reactionVideoRef.current?.readyState && reactionVideoRef.current.readyState >= 2)
          ? reactionVideoRef.current
          : (usingVideo && baseVideoRef.current && baseVideoRef.current.readyState >= 2 ? baseVideoRef.current : null)
        if (activeVid && activeVid.videoWidth > 0 && activeVid.videoHeight > 0) {
          const [ox, oy] = entry.videoObjectPos.desktop
          const scale = Math.max(destW / activeVid.videoWidth, destH / activeVid.videoHeight)
          const w = activeVid.videoWidth * scale
          const h = activeVid.videoHeight * scale
          ctx.drawImage(activeVid, (destW - w) * ox, (destH - h) * oy, w, h)
        } else if (engineRef.current) {
          engineRef.current.paintToCanvas(ctx, destW, destH)
        } else if (posterImgRef.current && posterImgRef.current.complete) {
          const img = posterImgRef.current
          const [ox, oy] = entry.videoObjectPos.desktop
          const scale = Math.max(destW / img.naturalWidth, destH / img.naturalHeight)
          const w = img.naturalWidth * scale
          const h = img.naturalHeight * scale
          ctx.drawImage(img, (destW - w) * ox, (destH - h) * oy, w, h)
        }
      },
      getMetrics: () => {
        const m = engineRef.current?.getMetrics() || { fps: 0, frameCount: 0, layersLoaded: 0, particleCount: 0 }
        return {
          renderer: rendererKind,
          fps: m.fps,
          frameCount: m.frameCount,
          activeVideo: usingVideo,
          reducedMotion: effectiveReduced,
          layersLoaded: m.layersLoaded,
          particleCount: m.particleCount
        }
      }
    }
    onStageHandle?.(handle)
    ;(window as unknown as { __GULLYLINGO_STAGE__?: StageControllerHandle }).__GULLYLINGO_STAGE__ = handle
    return () => {
      onStageHandle?.(null)
    }
  }, [rendererKind, usingVideo, reactionVideoReady, effectiveReduced, entry, onStageHandle])

  const posterAsset = isMobile ? entry.posters.mobile : entry.posters.desktop

  // Exact cover-fit geometry for the Bengaluru Auto Fare Meter LCD overlay (works in BOTH Mode A & Mode B)
  const meterBox = useMemo(() => {
    if (sceneId !== 'auto' || !entry.anchors.meterAnchor) return null
    const { w: sw, h: sh } = stageSize
    if (sw <= 0 || sh <= 0) return null

    let natW = 1344
    let natH = 756
    let ox = entry.videoObjectPos.desktop[0]
    let oy = entry.videoObjectPos.desktop[1]
    let zoom = 1
    let anchor = entry.anchors.meterAnchor

    if (usingVideo && basePlate) {
      natW = basePlate.width
      natH = basePlate.height
      ;[ox, oy] = isMobile ? entry.videoObjectPos.mobile : entry.videoObjectPos.desktop
      if (isMobile && basePlate.width < 1000 && entry.anchors.meterAnchorMobile) {
        anchor = entry.anchors.meterAnchorMobile
      }
    } else if (rendererKind === 'pixi' || rendererKind === 'canvas2d') {
      const fr = isMobile ? entry.framing.mobile : entry.framing.desktop
      ox = fr.focusX
      oy = fr.focusY
      zoom = fr.zoom
    } else {
      natW = posterAsset.width
      natH = posterAsset.height
      ;[ox, oy] = isMobile ? entry.videoObjectPos.mobile : entry.videoObjectPos.desktop
      if (isMobile && entry.anchors.meterAnchorMobile) {
        anchor = entry.anchors.meterAnchorMobile
      }
    }

    const scale = Math.max(sw / natW, sh / natH) * zoom
    const dispW = natW * scale
    const dispH = natH * scale
    const left = (sw - dispW) * ox
    const top = (sh - dispH) * oy

    const mw = Math.max(46, anchor.width * dispW)
    const mh = Math.max(18, anchor.height * dispH)
    const cx = left + anchor.x * dispW
    const cy = top + anchor.y * dispH
    return {
      left: Math.round(cx - mw * 0.5),
      top: Math.round(cy - mh * 0.5),
      width: Math.round(mw),
      height: Math.round(mh),
      fontSize: Math.max(10, Math.min(Math.round(mh * 0.62), Math.round(mw * 0.22)))
    }
  }, [sceneId, entry, stageSize, usingVideo, basePlate, isMobile, rendererKind, posterAsset])

  const autoIsWrong = sceneId === 'auto' && animState === 'wrong'
  const autoIsHired = sceneId === 'auto' && (step >= 1 || animState === 'success')
  const autoMeterValue = autoIsWrong ? '₹ 150?' : autoIsHired ? '₹ 30.00' : '₹ 00.00'
  const showPharmacySlip = sceneId === 'pharmacy' && step >= 2
  const pharmacyBillReady = sceneId === 'pharmacy' && step >= 3

  return (
    <section
      ref={stageRef}
      className={`cinema-stage stage-${sceneId} stage-variant-${stageVariant}`}
      data-renderer={rendererKind}
      data-anim-state={animState}
      aria-label={entry.ariaLabel}
    >
      {/* Instant LCP poster layer (prevents any black flash before PixiJS / video first frame) */}
      <picture className="stage-poster-picture">
        {posterAsset.avif && <source type="image/avif" srcSet={posterAsset.avif} />}
        <source type="image/webp" srcSet={posterAsset.webp} />
        <img
          ref={posterImgRef}
          className="stage-poster-img"
          src={posterAsset.fallback}
          width={posterAsset.width}
          height={posterAsset.height}
          alt=""
          fetchPriority="high"
          decoding="async"
        />
      </picture>

      {/* Mode B: GPU-accelerated PixiJS v8 (or Canvas 2D fallback) 4-layer living 2.5D world */}
      <div
        ref={canvasHostRef}
        className={`stage-canvas-host ${usingVideo ? 'is-under-video' : ''}`}
        aria-hidden="true"
      />

      {/* Mode A Base Layer: Seamless looping Omni 1.2 Flash idle plate (stays mounted across turn transitions -> zero flash) */}
      {basePlate && (
        <video
          key={`base-${sceneId}-${baseSrcKey}`}
          ref={baseVideoRef}
          className={`stage-video stage-video-base ${baseVideoReady ? 'is-ready' : ''}`}
          muted
          playsInline
          autoPlay={!effectiveReduced}
          loop
          preload="auto"
          width={basePlate.width}
          height={basePlate.height}
          poster={posterAsset.webp}
          aria-hidden="true"
          onLoadedData={() => {
            setBaseVideoReady(true)
            const v = baseVideoRef.current
            if (v && !effectiveReduced && !document.hidden) {
              v.play().catch(() => setVideoFailed(true))
            }
          }}
          onCanPlay={() => setBaseVideoReady(true)}
          onPlaying={() => setBaseVideoReady(true)}
          onError={() => {
            setBaseVideoReady(false)
            setVideoFailed(true)
          }}
        >
          {basePlate.webm && <source src={basePlate.webm} type="video/webm" />}
          {basePlate.mp4 && <source src={basePlate.mp4} type="video/mp4" />}
        </video>
      )}

      {/* Mode A Reaction Layer: Crossfades smoothly on top of base video once decoded (listening / speaking / wrong / success) */}
      {reactionPlate && (
        <video
          key={`react-${sceneId}-${targetSrcKey}`}
          ref={reactionVideoRef}
          className={`stage-video stage-video-reaction ${reactionVideoReady ? 'is-ready' : ''}`}
          muted
          playsInline
          autoPlay={!effectiveReduced}
          loop={reactionPlate.loop}
          preload="auto"
          width={reactionPlate.width}
          height={reactionPlate.height}
          aria-hidden="true"
          onLoadedData={() => {
            setReactionVideoReady(true)
            const v = reactionVideoRef.current
            if (v && !effectiveReduced && !document.hidden) {
              v.play().catch(() => setReactionVideoReady(false))
            }
          }}
          onError={() => {
            setReactionVideoReady(false)
          }}
        >
          {reactionPlate.webm && <source src={reactionPlate.webm} type="video/webm" />}
          {reactionPlate.mp4 && <source src={reactionPlate.mp4} type="video/mp4" />}
        </video>
      )}

      {/* Mode-A & Mode-B Synchronized Diegetic Overlay: Bengaluru Auto Digital Fare Meter LCD */}
      {meterBox && (
        <div
          className={`stage-meter-overlay ${autoIsWrong ? 'is-wrong' : autoIsHired ? 'is-hired' : 'is-idle'}`}
          style={{
            left: `${meterBox.left}px`,
            top: `${meterBox.top}px`,
            width: `${meterBox.width}px`,
            height: `${meterBox.height}px`,
            fontSize: `${meterBox.fontSize}px`
          }}
          aria-hidden="true"
        >
          <span className="meter-led-dot" />
          <span className="meter-digits">{autoMeterValue}</span>
        </div>
      )}

      {/* Mode-A & Mode-B Synchronized Diegetic Overlay: Pharmacy Dosage Verified & Paid GST Bill Slip */}
      {showPharmacySlip && (
        <div
          className={`stage-pharmacy-slip ${pharmacyBillReady ? 'is-bill' : 'is-dosage'}`}
          role="status"
          aria-live="polite"
        >
          <span className="slip-brand">{pharmacyBillReady ? 'MEERA MEDICALS' : 'DOSAGE VERIFIED'}</span>
          <span className="slip-detail">{pharmacyBillReady ? 'Paid · GST Bill ₹32' : '1-0-1 · After food'}</span>
        </div>
      )}

      {/* Subtle warm sky veil across upper edge so the floating desktop header stays effortless to read */}
      <div className="stage-sky-veil" aria-hidden="true" />

      {/* Integrated floating desktop header */}
      {headerOverlay}

      {/* Restrained translucent warm-ink cinematic subtitle pill (lower-left, playable scenes) */}
      {showSubtitle && subtitleText && (
        <button
          type="button"
          className={`cinema-subtitle ${isPlayingAudio ? 'is-speaking' : ''}`}
          onClick={onToggleAudio}
          aria-label={isPlayingAudio ? `Stop ${subtitleSpeaker} voice` : `Play ${subtitleSpeaker}: ${subtitleText}`}
        >
          <span className="subtitle-icon" aria-hidden="true">
            {isPlayingAudio ? (
              <svg viewBox="0 0 24 24" width="18" height="18"><rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
                <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" />
                <path d="M18.2 6.2a8.2 8.2 0 0 1 0 11.6" />
              </svg>
            )}
          </span>
          <span className="subtitle-text">
            <span className="subtitle-speaker">{subtitleSpeaker}: </span>
            <span className="subtitle-quote" lang={subtitleLang}>“{subtitleText}”</span>
          </span>
        </button>
      )}

      {/* WCAG 2.2.2 subtle pause/play scene motion button (unobtrusive, keyboard-reachable) */}
      <button
        type="button"
        className="stage-motion-toggle"
        onClick={() => setUserPaused(p => !p)}
        aria-label={effectiveReduced ? 'Resume scene animation' : 'Pause scene animation'}
        title={effectiveReduced ? 'Resume scene animation' : 'Pause scene animation'}
      >
        {effectiveReduced ? (
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 5l12 7-12 7z" fill="currentColor" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="6" y="5" width="4" height="14" fill="currentColor" /><rect x="14" y="5" width="4" height="14" fill="currentColor" /></svg>
        )}
      </button>
    </section>
  )
}
