import { MOODS as LIST, filmFile } from './moods.js'
import type { SceneAnimState, StageWorldId } from '../types/gullylingo'

/**
 * Every film carries three pictures: the painting on top, and under it who
 * stands in front and how near everything is. Nobody ever sees a film as it is.
 * The lens reads it, so the video elements live here and not on the page.
 */
export type Form = 'desktop' | 'mobile'
const MOODS = LIST as Record<StageWorldId, readonly SceneAnimState[]>
const films = new Map<string, HTMLVideoElement>()

/** Large films only where a small one would look soft and the device can spare the work. */
function wantsSharp() {
  if (innerWidth <= 820) return false
  const nav = navigator as Navigator & { connection?: { effectiveType?: string }; deviceMemory?: number }
  if (/2g|3g/.test(nav.connection?.effectiveType ?? '') || (nav.hardwareConcurrency ?? 8) < 4 || (nav.deviceMemory ?? 8) < 4) return false
  return innerHeight * devicePixelRatio > 860
}
let sharp: boolean | undefined
/** This device drops frames on the large films. It keeps the small ones for the visit. */
export function useSmallFilms() {
  if (sharp === false) return false
  sharp = false
  for (const [key, video] of films) if (video.src.endsWith('-1440.mp4')) { drop(video); films.delete(key) }
  return true
}
function drop(video: HTMLVideoElement) { video.pause(); video.removeAttribute('src'); video.load() }

/** Whether somebody asked for less data. Then the drawing is made from one still picture. */
const saving = () => Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)

/** The film for a mood, or null when that person has no film of it. */
export function film(scene: StageWorldId, mood: SceneAnimState, form: Form) {
  if (!MOODS[scene].includes(mood) || saving()) return null
  sharp ??= wantsSharp()
  const key = [scene, mood, form].join('-')
  let video = films.get(key)
  if (!video) {
    video = document.createElement('video')
    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto', disablePictureInPicture: true })
    video.src = './' + filmFile(scene, mood, form === 'desktop' && sharp ? 'desktop-1440' : form)
    films.set(key, video)
  }
  return video
}

/** Which mood to show for a state. Somebody who speaks looks at you, as when they listen. */
export const moodFor = (scene: StageWorldId, state: SceneAnimState): SceneAnimState =>
  MOODS[scene].includes(state) ? state : state === 'speaking' && MOODS[scene].includes('listening') ? 'listening' : 'idle'

/** Only the films that are on the page run. */
export function run(seen: ReadonlySet<HTMLVideoElement | null>) {
  for (const video of films.values()) {
    if (seen.has(video) && !document.hidden) { if (video.paused) void video.play().catch(() => {}) }
    else if (!video.paused) video.pause()
  }
}

/** Forget films of a painting that has left the graphics card. */
export function forget(scene: StageWorldId, form: Form) {
  for (const [key, video] of films) if (key.startsWith(scene + '-') && key.endsWith('-' + form)) { drop(video); films.delete(key) }
}
