// Where to look in each painting. `face` is whoever is speaking and `near` is
// the thing on your side of the counter. Positions run from 0 to 1 across the
// picture. Depth runs from 0, the far end of the street, to 1, your own hands.
// Measured on the depth maps beside each poster. The traveller stands so close,
// against a street that is already painted soft, that a step to the side would
// tear his outline. `reach` keeps the camera's steps small there, and `soft` at 0
// leaves the focus to the painting.
export const LENS_SCENES = {
  chai: { desktop: { face: [.735, .33, .18], near: [.345, .77, .52] }, mobile: { face: [.81, .33, .18], near: [.255, .77, .52] } },
  auto: { desktop: { face: [.715, .235, .22], near: [.485, .4, .34] }, mobile: { face: [.739, .235, .22], near: [.412, .4, .34] } },
  pharmacy: { desktop: { face: [.675, .375, .25], near: [.22, .84, .68] }, mobile: { face: [.7, .375, .25], near: [.052, .84, .68] } },
  lab: { desktop: { face: [.65, .4, .51], near: [.45, .7, .53] }, mobile: { face: [.65, .42, .53], near: [.45, .7, .51] } },
  pocket: { desktop: { face: [.64, .5, .72], near: [.09, .63, .8], reach: .25, soft: 0 }, mobile: { face: [.637, .5, .68], near: [.1, .63, .8], reach: .25, soft: 0 } }
}

export const depthMap = (scene, form) => './scenes/' + scene + '/depth-' + form + '.webp'

// The traveller stands close and turns his head, with the whole street soft
// behind him. One still map would keep a patch of leaves sharp wherever his head
// has been. So his loop has a sheet of small maps, one for every fifth frame.
export const MOVING = { frames: 48, columns: 8, seconds: 5 / 24 }
export const movingDepth = (scene, form) => scene === 'pocket' ? './scenes/' + scene + '/depth-moving-' + form + '.webp' : null

/** Which two maps to blend at a moment in the loop, and how far along we are. */
export function mapsAt(time, { frames, seconds } = MOVING) {
  const at = ((time / seconds) % frames + frames) % frames, from = Math.floor(at)
  return { from, to: (from + 1) % frames, blend: at - from }
}

/**
 * How `object-fit: cover` places a picture in a box, as the part of the picture
 * that shows: x, y, width and height from 0 to 1. The lens must agree with the
 * browser to the pixel, or the painting would jump when the lens takes over.
 * @param {{ width: number, height: number }} box
 * @param {{ width: number, height: number }} picture
 * @param {readonly number[] | null} position
 * @param {readonly number[]} [face]
 */
export function coverWindow(box, picture, position, face = [.5, .5]) {
  const a = box.width / box.height
  const b = picture.width / picture.height
  const w = Math.min(1, a / b), h = Math.min(1, b / a)
  // Without a fixed position, frame the person. A tall phone keeps the face in view.
  const [x, y] = position ?? [
    w < 1 ? Math.max(0, Math.min(1, (face[0] - w * .5) / (1 - w))) : .5,
    h < 1 ? Math.max(0, Math.min(1, (face[1] - h * .4) / (1 - h))) : .5
  ]
  return [(1 - w) * x, (1 - h) * y, w, h]
}

/** "80% 16%" as two numbers from 0 to 1. */
export function readPosition(value) {
  const parts = String(value).split(' ').map(part => part.endsWith('%') ? parseFloat(part) / 100 : NaN)
  return parts.length === 2 && parts.every(Number.isFinite) ? parts : [.5, .5]
}

/**
 * How finely to draw next, from how long a usual frame takes. 1 is full size and
 * 0 means this device is better off with the plain film. It answers in time, not
 * in frames, because a very slow device takes minutes to draw a hundred frames.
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
