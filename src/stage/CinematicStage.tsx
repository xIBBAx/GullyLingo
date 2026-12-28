import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SceneAnimState, SceneRendererKind, StageControllerHandle, StageWorldId, VideoPlateSource } from '../types/gullylingo'
import { posterSet } from '../media/posters.js'
import { getSceneMedia, resolveVideoPlate, wantsSharpLoop } from '../media/sceneMediaManifest'
import type { LivingSceneEngine } from './pixiSceneEngine'
import type { Lens } from './lens'
import { LENS_SCENES, depthMap, movingDepth, readPosition } from './lens-scenes.js'
import { Spoken } from '../components/Hear'
import { Steady } from '../components/Steady'

// The motion preference follows the visitor between scenes in this tab.
// A frozen video frame belongs only to the stage that produced it.
const PauseContext = React.createContext<[boolean, (paused: boolean) => void]>([false, () => {}])

export function SceneMotion({ children }: { children: React.ReactNode }) {
  const preference = useState(false)
  return <PauseContext.Provider value={preference}>{children}</PauseContext.Provider>
}

/** The same choice, offered again where the street is long. */
export function StillToggle() {
  const [paused, setPaused] = useContext(PauseContext)
  if (prefersReducedMotionNow()) return null
  return <button type="button" onClick={() => setPaused(!paused)}>{paused ? 'Let it move' : 'Hold still'}</button>
}

type HeldFrame = {
  plate: string
  engine: boolean
  baseOpacity: number
  reactionOpacity: number
  state: SceneAnimState
}

function pauseLayer(video: HTMLVideoElement | null) {
  if (!video) return 0
  video.pause()
  return video.readyState >= 2 ? Number(getComputedStyle(video).opacity) : 0
}

interface CinematicStageProps {
  sceneId: StageWorldId
  animState: SceneAnimState
  step: number
  subtitleSpeaker?: string
  subtitleText?: string
  subtitleLang?: string
  subtitleNative?: string
  nativeLang?: string
  voiceLabel?: string
  subtitleMeaning?: string
  meaningLang?: string
  subtitleControls?: React.ReactNode
  voiceDisabled?: boolean
  showSubtitle?: boolean
  stageVariant?: 'scene' | 'lab' | 'pocket'
  isPlayingAudio: boolean
  loadingVoice?: boolean
  voiceMs?: number
  onToggleAudio?: () => void
  onStageHandle?: (handle: StageControllerHandle | null) => void
  headerOverlay?: React.ReactNode
}

function releaseVideo(video: HTMLVideoElement | null) {
  // StrictMode can run cleanup while a video is still on screen.
  if (!video || video.isConnected) return
  video.pause()
  video.removeAttribute('src')
  video.load()
}

// A device that drops frames on the 1440p loop keeps the 720p one for the visit.
let sharpLoopTooHeavy = false
// The same goes for the lens, and a reload does not have to find out again.
// Once it is running, every stage shares it.
const HEAVY = 'gullylingo-lens-heavy'
const wasHeavy = () => { try { return sessionStorage.getItem(HEAVY) === '1' } catch { return false } }
const rememberHeavy = () => { try { sessionStorage.setItem(HEAVY, '1') } catch { /* Private mode. It will find out again. */ } }
let lensTooHeavy = typeof window !== 'undefined' && wasHeavy()
let sharedLens: Lens | null = null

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
  subtitleNative,
  nativeLang,
  voiceLabel = 'Play voice',
  subtitleMeaning,
  meaningLang = 'en',
  subtitleControls,
  voiceDisabled,
  showSubtitle = true,
  stageVariant = 'scene',
  isPlayingAudio,
  loadingVoice = false,
  voiceMs,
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
  const lensHostRef = useRef<HTMLDivElement | null>(null)
  const [lens, setLens] = useState<Lens | null>(sharedLens)
  const [lensOff, setLensOff] = useState(lensTooHeavy)

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 820 : false
  )
  const [systemReduced, setSystemReduced] = useState<boolean>(prefersReducedMotionNow)
  const [userPaused, setUserPaused] = useContext(PauseContext)
  const [held, setHeld] = useState<HeldFrame | null>(null)
  const [baseVideoReady, setBaseVideoReady] = useState<boolean>(false)
  const [reactionVideoReady, setReactionVideoReady] = useState<boolean>(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [failedPlate, setFailedPlate] = useState('')
  const [sharp, setSharp] = useState(() => !sharpLoopTooHeavy && wantsSharpLoop())
  const [rendererKind, setRendererKind] = useState<SceneRendererKind>('poster')

  const effectiveReduced = systemReduced || userPaused
  const saveData = prefersSaveDataNow()
  const forceCanvas2D = forceCanvas2DFromQuery()

  // Mode A dual-layer plates: stable base idle loop + zero-flicker reaction overlay when state has a dedicated clip
  const stillOnly = systemReduced || saveData || !online
  const plateKey = sceneId + (isMobile ? '-mobile' : '-desktop')
  const videoFailed = failedPlate === plateKey
  const frame = userPaused && !stillOnly && held?.plate === plateKey ? held : null
  const videoEligible = !stillOnly && !videoFailed && !forceCanvas2D
    && (!userPaused || Boolean(frame?.baseOpacity || frame?.reactionOpacity))
  // Keep the decoded frame, including its crossfade. In-flight reactions and
  // new scenes use the poster until the listener explicitly resumes motion.
  const motionState = frame ? frame.state : animState
  const basePlate = videoEligible ? resolveVideoPlate(entry, 'idle', isMobile) : null
  const targetPlate = videoEligible ? resolveVideoPlate(entry, motionState, isMobile) : null
  const sourceOf = (plate: VideoPlateSource | null) => plate ? (sharp && plate.hd) || plate.webm || plate.mp4 || '' : ''
  const baseSrcKey = sourceOf(basePlate)
  const targetSrcKey = sourceOf(targetPlate)
  const reactionPlate = targetPlate && targetSrcKey && targetSrcKey !== baseSrcKey ? targetPlate : null

  function toggleMotion() {
    if (!userPaused) {
      const baseOpacity = pauseLayer(baseVideoRef.current)
      const reactionOpacity = pauseLayer(reactionVideoRef.current)
      engineRef.current?.setPaused(true)
      setHeld({
        plate: plateKey, engine: Boolean(engineRef.current), baseOpacity, reactionOpacity,
        state: reactionOpacity ? animState : 'idle'
      })
    } else {
      setHeld(null)
    }
    setUserPaused(!userPaused)
  }

  useLayoutEffect(() => {
    if (held && !frame) setHeld(null)
  }, [held, frame])

  const usingVideo = Boolean(basePlate && baseVideoReady && !videoFailed && !systemReduced)
  const usingVideoRef = useRef(usingVideo)
  usingVideoRef.current = usingVideo

  // Reset base video readiness when switching scene or breakpoint plate (preserving immediate cache-hit readyState)
  useEffect(() => {
    const v = baseVideoRef.current
    setBaseVideoReady(Boolean(v && v.readyState >= 2))
    setReactionVideoReady(false)
  }, [sceneId, baseSrcKey])

  // Reset reaction readiness only when reaction plate URL changes
  useEffect(() => {
    setReactionVideoReady(false)
  }, [targetSrcKey])

  // Track viewport breakpoint and reduced-motion preferences
  useEffect(() => {
    const onNetwork = () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) setFailedPlate('')
    }
    window.addEventListener('online', onNetwork)
    window.addEventListener('offline', onNetwork)
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotionChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches)
    mqMotion.addEventListener('change', onMotionChange)

    const onResize = () => setIsMobile(window.innerWidth <= 820)
    window.addEventListener('resize', onResize, { passive: true })

    return () => {
      window.removeEventListener('online', onNetwork)
      window.removeEventListener('offline', onNetwork)
      mqMotion.removeEventListener('change', onMotionChange)
      window.removeEventListener('resize', onResize)
    }
  }, [sceneId])

  // Mount GPU-accelerated PixiJS v8 engine (or Canvas 2D fallback) ONLY when Mode A video is ineligible or failed
  const needModeB = !stillOnly && !basePlate && (!userPaused || Boolean(frame?.engine))
  const currentState = useRef({ animState, step, effectiveReduced })
  currentState.current = { animState, step, effectiveReduced }
  useEffect(() => {
    const host = canvasHostRef.current
    if (!host || !needModeB) return
    let cancelled = false
    let localEngine: LivingSceneEngine | null = null

    async function bootEngine() {
      const mobileNow = window.innerWidth <= 820
      if (!forceCanvas2D) {
        try {
          const { createPixiSceneEngine } = await import('./pixiSceneEngine')
          if (cancelled) return
          localEngine = await createPixiSceneEngine(host!, entry, currentState.current.effectiveReduced, mobileNow)
        } catch {
          // A blocked WebGL context can still use the original Canvas 2D stage.
        }
      }
      if (!localEngine && !cancelled) {
        try {
          const { createCanvas2dSceneEngine } = await import('./canvas2dSceneEngine')
          if (cancelled) return
          localEngine = await createCanvas2dSceneEngine(host!, entry, currentState.current.effectiveReduced, mobileNow)
        } catch {
          // Keep the optimized picture visible when neither renderer is available.
        }
      }

      if (cancelled) {
        localEngine?.destroy()
        return
      }
      engineRef.current = localEngine
      if (localEngine) {
        localEngine.setAnimState(currentState.current.animState, currentState.current.step)
        localEngine.setPaused(document.hidden || currentState.current.effectiveReduced)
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

  // A paused canvas must not redraw when a spoken turn changes the scene.
  useEffect(() => {
    if (!userPaused) engineRef.current?.setAnimState(animState, step)
  }, [animState, step, userPaused])

  // Pause both video & GPU loop when page hidden or video takes over
  useEffect(() => {
    const syncActive = () => {
      const hidden = document.hidden
      const activeVideo = Boolean(basePlate && baseVideoReady && !videoFailed && !systemReduced)
      engineRef.current?.setPaused(hidden || activeVideo || effectiveReduced)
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

  // Smooth motion matters more than a sharper picture. Watch the first loop
  // and step down once if this device cannot keep up.
  useEffect(() => {
    const video = baseVideoRef.current
    if (!sharp || !baseVideoReady || effectiveReduced || !video?.getVideoPlaybackQuality) return
    let before = video.getVideoPlaybackQuality()
    const timer = window.setInterval(() => {
      const now = video.getVideoPlaybackQuality()
      const frames = now.totalVideoFrames - before.totalVideoFrames
      const dropped = now.droppedVideoFrames - before.droppedVideoFrames
      before = now
      if (document.hidden || frames < 40 || dropped / frames < .12) return
      sharpLoopTooHeavy = true
      setSharp(false)
    }, 3000)
    return () => clearInterval(timer)
  }, [sharp, baseVideoReady, effectiveReduced, baseSrcKey])

  // The lens loads after the picture is already moving, so it can never delay it.
  const lensAllowed = !stillOnly && !forceCanvas2D && !lensOff && !videoFailed
  useEffect(() => {
    if (!lensAllowed || lens || !baseVideoReady) return
    let live = true
    const boot = () => void import('./lens').then(({ getLens }) => {
      sharedLens = getLens()
      if (live) setLens(sharedLens)
    }).catch(() => {})
    const canIdle = 'requestIdleCallback' in window
    const idle = canIdle ? requestIdleCallback(boot, { timeout: 1500 }) : window.setTimeout(boot, 400)
    return () => {
      live = false
      if (canIdle) cancelIdleCallback(idle)
      else clearTimeout(idle)
    }
  }, [lensAllowed, lens, baseVideoReady])

  useLayoutEffect(() => {
    const host = lensHostRef.current
    if (!lens || !host || !lensAllowed) return
    lens.onTooHeavy = () => { lensTooHeavy = true; rememberHeavy(); setLensOff(true) }
    lens.attach(host)
    return () => lens.release(host)
  }, [lens, lensAllowed])

  useEffect(() => {
    const still = posterImgRef.current
    if (!lens || !lensAllowed || !still) return
    lens.hold(userPaused)
    const points = LENS_SCENES[sceneId][isMobile ? 'mobile' : 'desktop']
    void lens.show({
      key: plateKey, still, depth: depthMap(sceneId, isMobile ? 'mobile' : 'desktop'), moving: movingDepth(sceneId, isMobile ? 'mobile' : 'desktop'),
      position: readPosition(getComputedStyle(still).objectPosition), ...points
    }, baseVideoReady ? baseVideoRef.current : null, reactionVideoReady ? reactionVideoRef.current : null)
  }, [lens, lensAllowed, userPaused, plateKey, sceneId, isMobile, baseSrcKey, baseVideoReady, reactionVideoReady, targetSrcKey])

  // Focus moves to whoever has the turn.
  useEffect(() => { lens?.focusTo(animState === 'listening' ? 'near' : 'face') }, [lens, animState])

  // A keyed video must release its network stream without reloading child sources.
  useEffect(() => {
    const video = baseVideoRef.current
    return () => releaseVideo(video)
  }, [baseSrcKey])

  useEffect(() => {
    const video = reactionVideoRef.current
    return () => releaseVideo(video)
  }, [targetSrcKey])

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
    const [ox, oy] = isMobile ? entry.videoObjectPos.mobile : entry.videoObjectPos.desktop
    const handle: StageControllerHandle = {
      rendererKind,
      paintToCanvas: (ctx, destW, destH) => {
        const activeVid = (reactionVideoReady && reactionVideoRef.current?.readyState && reactionVideoRef.current.readyState >= 2)
          ? reactionVideoRef.current
          : (usingVideo && baseVideoRef.current && baseVideoRef.current.readyState >= 2 ? baseVideoRef.current : null)
        if (activeVid && activeVid.videoWidth > 0 && activeVid.videoHeight > 0) {
          const scale = Math.max(destW / activeVid.videoWidth, destH / activeVid.videoHeight)
          const w = activeVid.videoWidth * scale
          const h = activeVid.videoHeight * scale
          ctx.drawImage(activeVid, (destW - w) * ox, (destH - h) * oy, w, h)
        } else if (engineRef.current) {
          engineRef.current.paintToCanvas(ctx, destW, destH)
        } else if (posterImgRef.current?.complete && posterImgRef.current.naturalWidth > 0) {
          const img = posterImgRef.current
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
  }, [rendererKind, usingVideo, reactionVideoReady, effectiveReduced, entry, isMobile, onStageHandle])

  const posterAsset = isMobile ? entry.posters.mobile : entry.posters.desktop
  const phonePoster = posterSet(sceneId, 'mobile')
  const widePoster = posterSet(sceneId, 'desktop')

  useEffect(() => {
    const retry = () => {
      const img = posterImgRef.current
      if (img?.dataset.missing) img.src = posterAsset.fallback
    }
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [posterAsset.fallback, sceneId])

  // The artwork already shows the LCD. The first reply requests the meter,
  // the second secures it. Retrying the destination leaves the fare agreed.
  const meterState = sceneId !== 'auto' ? undefined
    : step >= 2 ? 'agreed'
    : animState === 'wrong' ? 'retry'
    : step === 1 ? 'negotiating' : 'request'

  // Tap the person in the painting and they say their line, as the button does.
  const onThePerson = ({ target, clientX, clientY }: { target: EventTarget; clientX: number; clientY: number }) => {
    if (!onToggleAudio || voiceDisabled || !lens || lens.retired) return false
    if (!(target instanceof Element) || target.closest('button, a, .caption-track, .order-caption, .desktop-header-wrap')) return false
    const at = lens.under(clientX, clientY)
    const [x, y] = LENS_SCENES[sceneId][isMobile ? 'mobile' : 'desktop'].face
    return at !== null && Math.hypot(at[0] - x, (at[1] - y) * .5) < .12
  }

  return (
    <section
      ref={stageRef}
      onClick={event => { if (event.detail && onThePerson(event)) onToggleAudio?.() }}
      onPointerMove={event => { event.currentTarget.style.cursor = onThePerson(event) ? 'pointer' : '' }}
      className={`cinema-stage stage-${sceneId} stage-variant-${stageVariant}`}
      data-renderer={rendererKind}
      data-anim-state={animState}
      data-meter-state={meterState}
      aria-label={entry.ariaLabel}
    >
      {/* Instant LCP poster layer (prevents any black flash before PixiJS / video first frame) */}
      <picture className="stage-poster-picture">
        {/* The browser picks by width, so the first frame is right before any script runs. */}
        <source media="(max-width: 820px)" type="image/avif" srcSet={phonePoster.srcSet} sizes={phonePoster.sizes} />
        <source media="(max-width: 820px)" type="image/webp" srcSet={entry.posters.mobile.webp} />
        <source type="image/avif" srcSet={widePoster.srcSet} sizes={widePoster.sizes} />
        <source type="image/webp" srcSet={entry.posters.desktop.webp} />
        <img
          ref={posterImgRef}
          className="stage-poster-img"
          onError={event => {
            event.currentTarget.dataset.missing = 'true'
            event.currentTarget.style.visibility = 'hidden'
          }}
          onLoad={event => {
            delete event.currentTarget.dataset.missing
            event.currentTarget.style.removeProperty('visibility')
          }}
          src={posterAsset.fallback}
          width={posterAsset.width}
          height={posterAsset.height}
          alt=""
          fetchPriority="high"
          decoding="sync"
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
          style={frame ? { opacity: frame.baseOpacity, transition: 'none' } : undefined}
          src={baseSrcKey}
          aria-hidden="true"
          onLoadedData={() => {
            setBaseVideoReady(true)
            const v = baseVideoRef.current
            if (v && !effectiveReduced && !document.hidden) {
              v.play().catch(() => { /* Keep the first frame if autoplay is blocked. */ })
            }
          }}
          onCanPlay={() => setBaseVideoReady(true)}
          onPlaying={() => setBaseVideoReady(true)}
          onError={() => {
            setBaseVideoReady(false)
            if (sharp && basePlate.hd) setSharp(false)
            else setFailedPlate(plateKey)
          }}
        />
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
          style={frame ? { opacity: frame.reactionOpacity, transition: 'none' } : undefined}
          src={targetSrcKey}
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
        />
      )}

      {/* The lens draws the same picture with depth, above the video it reads. */}
      <div ref={lensHostRef} className="stage-lens-host" aria-hidden="true" />

      {/* Integrated floating desktop header */}
      {headerOverlay}

      {showSubtitle && subtitleText && (
        <div className="caption-track">
          <button
            type="button" id="play" disabled={voiceDisabled}
            className={`cinema-subtitle ${isPlayingAudio ? 'is-speaking' : ''}`}
            onClick={onToggleAudio}
          >
            <span className="subtitle-text">
              <span className="subtitle-quote" lang={subtitleLang}><Spoken key={subtitleText} on={isPlayingAudio} ms={voiceMs}>{subtitleText}</Spoken></span>
              {subtitleNative && <span className="subtitle-native" lang={nativeLang}>{subtitleNative}</span>}
              <span className="subtitle-credit">
                <strong>{subtitleSpeaker}</strong>
                {subtitleMeaning && <span lang={meaningLang}>{subtitleMeaning}</span>}
                <span className="hear-word" aria-hidden="true"><Steady show={isPlayingAudio || loadingVoice ? 1 : 0} of={['Hear', 'Stop']} /></span>
              </span>
            </span>
            <span className="visually-hidden">{loadingVoice ? 'Cancel loading voice' : isPlayingAudio ? 'Stop voice' : voiceLabel}</span>
          </button>
          {subtitleControls}
        </div>
      )}

      {/* WCAG 2.2.2 subtle pause/play scene motion button (unobtrusive, keyboard-reachable) */}
      <button
        type="button"
        className="stage-motion-toggle"
        hidden={stillOnly}
        onClick={toggleMotion}
        aria-label={effectiveReduced ? 'Let it move. Resume the scene.' : 'Hold still. Pause the scene.'}
      >
        {effectiveReduced ? 'Let it move' : 'Hold still'}
      </button>
    </section>
  )
}
