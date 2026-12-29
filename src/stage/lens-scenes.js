// What the pen has to know about each painting. `face` is whoever is speaking
// and `near` is the thing on your side of the counter. Positions run from 0 to 1
// across the painting. Depth runs from 0, the far end of the street, to 1, your
// own hands. `ahead` is where the street leads, and you walk towards it. The
// traveller stands so close that a big step to the side would tear his outline, so
// `reach` keeps the camera's steps small there. `glass` is the one tea that stands
// by itself, as left, top, right and foot.
export const LENS_SCENES = {
  chai: {
    desktop: { face: [.735, .25, .2], near: [.342, .755, .5], ahead: [.25, .56], glass: [.312, .674, .373, .838] },
    mobile: { face: [.81, .25, .2], near: [.25, .755, .5], ahead: [.12, .56], glass: [.207, .676, .294, .84] }
  },
  auto: {
    desktop: { face: [.715, .235, .22], near: [.485, .4, .34], ahead: [.31, .36] },
    mobile: { face: [.739, .235, .22], near: [.412, .4, .34], ahead: [.16, .36] }
  },
  pharmacy: {
    desktop: { face: [.675, .375, .25], near: [.22, .84, .68], ahead: [.17, .62] },
    mobile: { face: [.7, .375, .25], near: [.052, .84, .68], ahead: [0, .62] }
  },
  lab: {
    desktop: { face: [.65, .4, .51], near: [.45, .7, .53], ahead: [.25, .56], glass: [.427, .625, .474, .774] },
    mobile: { face: [.65, .42, .53], near: [.45, .7, .51], ahead: [.25, .56], glass: [.428, .625, .474, .773] }
  },
  pocket: {
    desktop: { face: [.64, .5, .72], near: [.09, .63, .8], ahead: [.43, .5], reach: .25 },
    mobile: { face: [.637, .5, .68], near: [.1, .63, .8], ahead: [.43, .5], reach: .25 }
  }
}

/** The first frame of a film: the painting, and under it who stands in front and how near everything is. */
export const plateStill = (scene, form) => `./scenes/${scene}/plate-${form}.avif`

/** From 0 at `a` to 1 at `b`, without a corner at either end. */
export function step(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Which part of a painting is on the page, as x, y, width and height from 0 to 1
 * of the painting. A painting may be smaller than the page. Then the part is
 * larger than the painting, and there is blank paper around it.
 * @param {{ width: number, height: number }} page
 * @param {{ width: number, height: number }} painting
 * @param {{ size: number, point: readonly number[], at: readonly number[] }} frame
 */
export function coverOf(page, painting, { size, point, at }) {
  const h = 1 / size, w = page.width / page.height / (painting.width / painting.height) / size
  return [point[0] - at[0] * w, point[1] - at[1] * h, w, h]
}

/** Move from one part to another as a camera would: by the same factor every moment, towards one fixed point. */
export function mixCovers(a, b, t) {
  if (t <= 0) return a
  if (t >= 1) return b
  const w = a[2] ** (1 - t) * b[2] ** t, h = a[3] ** (1 - t) * b[3] ** t
  const k = Math.abs(a[2] - b[2]) < 1e-3 ? t : (a[2] - w) / (a[2] - b[2])
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, w, h]
}

/** Even the far end of the street comes a little closer while you walk. */
export const AIR = .16
/**
 * Where a point of the painting has gone once you have walked `far` towards
 * `ahead`. What is near you moves most, exactly as the pen shader does it.
 * @param {readonly number[]} at
 * @param {readonly number[]} ahead
 * @param {number} far
 */
export function walkedTo([x, y, depth], ahead, far) {
  const k = 1 - far * (depth + AIR)
  return [ahead[0] + (x - ahead[0]) / k, ahead[1] + (y - ahead[1]) / k]
}

/**
 * Where a word stands in the painting, so that it fills the room it has on the
 * page. Short words may be taller than long ones.
 * @param {{ width: number, height: number }} page
 * @param {readonly number[]} cover
 * @param {number} ratio
 * @param {readonly number[]} [room] left, foot, width and height, as shares of the page
 */
export function boxForWord(page, cover, ratio, room) {
  const wide = page.width > page.height, [x, y, most, tall] = room ?? (wide ? [.045, .655, .60, .50] : [.03, .385, .94, .27])
  const w = Math.min(page.width * most, page.height * tall * ratio), h = w / ratio
  // On a narrow page a long word hangs from the top of its room, over the shoulders of whoever is there.
  const left = page.width * (wide ? x : x + most / 2) - (wide ? 0 : w / 2), foot = page.height * y - (wide ? 0 : page.height * tall - h)
  return [cover[0] + left / page.width * cover[2], cover[1] + (foot - h) / page.height * cover[3], w / page.width * cover[2], h / page.height * cover[3]]
}

/**
 * How `object-fit: cover` places a picture in a box, as the part of the picture
 * that shows: x, y, width and height from 0 to 1.
 * @param {{ width: number, height: number }} box
 * @param {{ width: number, height: number }} picture
 * @param {readonly number[]} position
 */
export function coverWindow(box, picture, [x, y]) {
  const a = box.width / box.height, b = picture.width / picture.height
  const w = Math.min(1, a / b), h = Math.min(1, b / a)
  return [(1 - w) * x, (1 - h) * y, w, h]
}

/**
 * A place in the wide painting, in the phone's. That one is cut out of the same painting.
 * @param {string} scene
 * @param {readonly number[]} place
 */
export function onPhone(scene, place) {
  const [x, ...rest] = place
  const { desktop, mobile } = LENS_SCENES[scene]
  const by = (mobile.face[0] - mobile.near[0]) / (desktop.face[0] - desktop.near[0])
  return [Math.max(.04, Math.min(.96, mobile.near[0] + (x - desktop.near[0]) * by)), ...rest]
}

/** "80% 16%" as two numbers from 0 to 1. */
export function readPosition(value) {
  const parts = String(value).split(' ').map(part => part.endsWith('%') ? parseFloat(part) / 100 : NaN)
  return parts.length === 2 && parts.every(Number.isFinite) ? parts : [.5, .5]
}

/**
 * How finely to draw next, from how long a usual frame takes. 1 is full size and
 * 0 means this device is better off with the finished drawings. It answers in
 * time, not in frames, because a very slow device takes minutes to draw a hundred
 * frames.
 * @param {number} scale
 * @param {number} seconds
 */
export function steadyScale(scale, seconds) {
  if (seconds <= 1 / 40) return scale
  if (seconds > .085 || scale <= .56) return 0
  return Math.max(.55, Math.min(scale - .12, scale * Math.sqrt(.017 / seconds)))
}

/** Drawing in software is never worth it, whatever the browser says about it. */
export const drawnInSoftware = name => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)

/** Move towards a target at a rate that does not depend on the frame rate. */
export const ease = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt)
