import { useEffect, useRef, type RefObject } from 'react'
import type { Lens, LensView } from '../../stage/lens'
import { whenLens } from '../../stage/lens-door.js'
import { LENS_SCENES, depthMap } from '../../stage/lens-scenes.js'
import { getSceneMedia, resolveVideoPlate, wantsSharpLoop } from '../../media/sceneMediaManifest'
import type { StageWorldId } from '../../types/gullylingo'

const clamp = (n: number) => Math.max(0, Math.min(1, n))

/**
 * Scrolling walks the lens from stop to stop. Between two stops there is only
 * street. Each stop says which painting it stands in and how dark it is there.
 * A stop can also darken the street itself, by setting `mood`.
 */
export function useWalk(root: RefObject<HTMLElement | null>) {
  const mood = useRef<number | null>(null)
  useEffect(() => {
    const walk = root.current
    if (!walk) return
    let lens: Lens | null = null
    let frame = 0
    const form = () => innerWidth <= 820 ? 'mobile' : 'desktop'
    const keyOf = (scene: string) => scene + '-' + form()
    const stops = [...walk.querySelectorAll<HTMLElement>('[data-stop]')]
    const films = new Map<string, HTMLVideoElement>()

    function film(scene: StageWorldId) {
      const key = keyOf(scene)
      let video = films.get(key)
      if (!video) {
        const plate = resolveVideoPlate(getSceneMedia(scene), 'idle', form() === 'mobile')
        if (!plate) return null
        video = document.createElement('video')
        Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto' })
        video.src = (wantsSharpLoop() && plate.hd) || plate.mp4 || plate.webm || ''
        films.set(key, video)
      }
      return video
    }

    // Have the next painting on the card about a screen and a half before it is needed.
    function prepare(stop: HTMLElement) {
      const scene = stop.dataset.scene as StageWorldId
      const still = stop.querySelector<HTMLImageElement>('.stop-still img')
      if (!lens || !still || stop.dataset.ready === form()) return
      stop.dataset.ready = form()
      still.loading = 'eager'
      const view: LensView = { key: keyOf(scene), still, depth: depthMap(scene, form()), position: null, ...LENS_SCENES[scene][form()] }
      void lens.prepare(view, scene === 'chai' ? null : film(scene)).catch(() => { delete stop.dataset.ready })
    }

    function update() {
      frame = 0
      if (!lens || !walk) return
      const high = innerHeight
      const top = walk.getBoundingClientRect().top
      const out = top < high * .97
      lens.goOutside(out)
      document.documentElement.toggleAttribute('data-walking', out)
      if (!out) {
        if (lens.walking) { lens.walking = false; lens.place(keyOf('chai'), keyOf('chai'), 1); lens.dim(0) }
        for (const video of films.values()) video.pause()
        return
      }
      lens.walking = true
      let from = 'chai', to = 'chai', at = 1, dark = 0, before = 0
      for (const stop of stops) {
        const box = stop.getBoundingClientRect()
        if (box.top < high * 2.4 && box.bottom > -high) prepare(stop)
        const body = (stop.querySelector('.stop-body') ?? stop).getBoundingClientRect()
        const t = clamp((high * .7 - box.top) / Math.max(1, body.top - box.top - high * .1))
        const night = Number(stop.dataset.dark)
        if (t > 0) { from = to; to = stop.dataset.scene!; at = t; dark = before + (night - before) * t }
        before = night
      }
      lens.dim(mood.current ?? dark)
      lens.place(keyOf(from), keyOf(to), from === to ? 1 : at)
      for (const [key, video] of films) {
        const seen = !document.hidden && (key === keyOf(to) || (key === keyOf(from) && at < 1))
        if (seen && video.paused) void video.play().catch(() => {})
        else if (!seen && !video.paused) video.pause()
      }
    }
    const ask = () => { frame ||= requestAnimationFrame(update) }
    // A painting that finishes loading while nobody scrolls still has to appear.
    const beat = window.setInterval(ask, 400)
    const cancel = whenLens((next: Lens) => { lens = next; ask() })
    window.addEventListener('scroll', ask, { passive: true })
    window.addEventListener('resize', ask)
    document.addEventListener('visibilitychange', ask)
    return () => {
      cancel()
      clearInterval(beat)
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', ask)
      window.removeEventListener('resize', ask)
      document.removeEventListener('visibilitychange', ask)
      for (const video of films.values()) { video.pause(); video.removeAttribute('src'); video.load() }
      document.documentElement.removeAttribute('data-walking')
      if (lens) { lens.walking = false; lens.goOutside(false); lens.dim(0) }
    }
  }, [root])
  return mood
}
