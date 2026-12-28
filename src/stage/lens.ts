import { MOVING, coverWindow, drawnInSoftware, ease, mapsAt, steadyScale } from './lens-scenes.js'
import { voiceLevel } from '../voice-level.js'
import { openDoor } from './lens-door.js'

/**
 * The lens turns each painting into a place. It reads the depth of the picture
 * and draws it through a moving camera, so near things pass in front of far
 * things. Focus moves to whoever has the turn, a lamp follows the pointer, and
 * the light on a face swells with the voice.
 *
 * It draws over the ordinary video. If anything here fails, the video is simply
 * still there. One lens serves every page, so it can walk from one painting into
 * the next.
 */
const VERTEX = `#version 300 es
in vec2 at; out vec2 v;
void main() { v = vec2(at.x * .5 + .5, .5 - at.y * .5); gl_Position = vec4(at, 0., 1.); }`

// The street is drawn twice. First at half size: where each line of sight meets
// the painting, and what a wide aperture sees there. Both are soft by nature, so
// half size loses nothing. Then at full size, with the painting's own detail.
// An ordinary laptop can keep up with that. One pass at full size, it cannot.
const SHARED = `#version 300 es
precision highp float;
uniform sampler2D uPicture, uReaction, uDepth;
uniform vec4 uCover;
uniform vec2 uCamera, uView, uCentre;
uniform float uMix, uFocus, uAperture, uZoom, uTime, uTexels;
in vec2 v;

float depth(vec2 p) { return texture(uDepth, p).r; }
vec3 picture(vec2 p, float lod) {
  vec3 a = textureLod(uPicture, p, lod).rgb;
  return uMix > .002 ? mix(a, textureLod(uReaction, p, lod).rgb, uMix) : a;
}
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 straight() { return uCover.xy + ((v - .5) / uZoom + uCentre) * uCover.zw; }
float softness(float d) { return max(0., abs(d - uFocus) - .05) * uAperture; }
`

const GROUND = SHARED + `
layout(location = 0) out vec2 oSlide;
layout(location = 1) out vec4 oSoft;

// Walk a ray from the near side until it meets the painting's surface.
vec2 march(vec2 p, vec2 shift, out float d) {
  const int STEPS = 14;
  float dz = 1. / float(STEPS), z = 1.;
  vec2 q = p;
  for (int i = 0; i < STEPS; i++) { q = p + shift * (z - uFocus); d = depth(q); if (d >= z) break; z -= dz; }
  float a = max(z, 0.), b = z + dz;
  for (int i = 0; i < 5; i++) { float m = .5 * (a + b); q = p + shift * (m - uFocus); if (depth(q) >= m) a = m; else b = m; }
  q = p + shift * (a - uFocus); d = depth(q); return q;
}

vec3 aperture(vec2 p, float d, float turn) {
  float blur = softness(d);
  if (blur < .35) return picture(p, 0.);
  vec2 px = uCover.zw / uView;
  float lod = max(0., log2(blur * uTexels * .5));
  vec3 sum = picture(p, lod); float all = 1.;
  float a = turn * 6.2831853;
  for (int i = 0; i < 14; i++) {
    a += 2.39996323;
    float r = sqrt((float(i) + .6) / 14.);
    vec2 q = p + vec2(cos(a), sin(a)) * r * blur * px;
    float e = depth(q);
    // Something sharp in front must not smear into the soft part behind it.
    float w = e > d + .06 ? smoothstep(0., 1., softness(e) / blur) : 1.;
    vec3 t = picture(q, lod);
    // Bright spots stay bright when they go soft, as they do in a real lens.
    w *= 1. + 1.6 * smoothstep(.72, 1., t.g);
    sum += t * w; all += w;
  }
  return sum / all;
}

void main() {
  vec2 p = straight(); float d;
  vec2 q = march(p, uCamera * uCover.zw, d);
  oSlide = q - p;
  oSoft = vec4(aperture(q, d, noise(gl_FragCoord.xy)), d);
}`

const GLASS = SHARED + `
uniform sampler2D uSlide, uSoft, uBefore, uBeforeDepth;
uniform vec4 uBeforeCover;
uniform float uWalk, uFade;
uniform vec3 uTap;
uniform vec3 uLamp, uFace;
out vec4 o;

// Four soft points around this one, and only those at the same distance count.
// Otherwise every sleeve would wear a halo of the street behind it.
vec3 soft(vec2 at, float d) {
  vec2 px = .5 / vec2(textureSize(uSoft, 0));
  vec3 sum = vec3(0.); float all = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 t = texture(uSoft, at + px * vec2(i & 1, i >> 1) * 2. - px);
    float w = 1. / (.006 + abs(t.a - d));
    sum += t.rgb * w; all += w;
  }
  return sum / all;
}

// Where something near meets something far, the half-size drawing jumps. Four
// looks at it, half a point apart, or the outline of a sleeve would show steps.
vec2 slide(vec2 at) {
  vec2 px = .5 / vec2(textureSize(uSlide, 0));
  return .25 * (texture(uSlide, at + px).xy + texture(uSlide, at - px).xy
    + texture(uSlide, at + vec2(px.x, -px.y)).xy + texture(uSlide, at + vec2(-px.x, px.y)).xy);
}

float near(vec2 s, float d, vec3 light, float reach, out vec3 to) {
  to = vec3((light.xy - s) * vec2(uView.x / uView.y, 1.), .2 + .34 * (1. - d));
  return 1. / (1. + reach * dot(to, to));
}

void main() {
  float grain = noise(gl_FragCoord.xy + fract(uTime) * 61.);
  vec2 back = vec2(v.x, 1. - v.y);
  vec2 p = straight() + slide(back);
  float d = depth(p), wave = 0.;
  if (uTap.z < 2.6) {
    // A tap sends light down the street. It reaches what is close by first, in
    // depth as well as across, and everything it passes gives a little.
    vec2 from = v - uTap.xy;
    float there = depth(uCover.xy + ((uTap.xy - .5) / uZoom + uCentre) * uCover.zw);
    float far = length(vec3(from * vec2(uView.x / uView.y, 1.), (d - there) * 1.5));
    wave = exp(-pow((far - uTap.z * .95) * 8., 2.)) * exp(-uTap.z * 1.5);
    p -= normalize(from + 1e-5) * wave * .014 * uCover.zw;
    d = depth(p);
  }
  float blur = softness(d);
  vec3 c = blur < 1.7 ? picture(p, 0.) : vec3(0.);
  if (blur > .45) c = mix(c, soft(back, d), smoothstep(.45, 1.7, blur));

  if (uLamp.z + uFace.z > .004) {
    vec2 e = vec2(2.6 / 1280., 2.6 / 720.);
    vec2 g = vec2(depth(p + vec2(e.x, 0.)) - depth(p - vec2(e.x, 0.)), depth(p + vec2(0., e.y)) - depth(p - vec2(0., e.y)));
    // The brushwork itself catches the light too.
    float l = dot(picture(p, 1.), vec3(.333));
    g += .17 * vec2(dot(picture(p + vec2(e.x, 0.), 1.), vec3(.333)) - l, dot(picture(p + vec2(0., e.y), 1.), vec3(.333)) - l);
    vec3 n = normalize(vec3(-g * 8., 1.));
    vec3 to;
    // The pointer is a lantern and a voice lights the face it comes from. They
    // only ever add light. Nothing on this street gets darker.
    float pool = near(v, d, uLamp, 8., to);
    c += c * (1.2 - c) * uLamp.z * pool * 1.5 * max(dot(n, normalize(to)), 0.);
    pool = near(v, d, uFace, 6., to);
    c += c * (1.15 - c) * uFace.z * pool * 1.7 * max(dot(n, normalize(to)), 0.);
  }
  c += c * (1.4 - c) * wave * 1.5 + wave * .05;
  // The street can empty out into blank paper, the far end first.
  c = mix(c, vec3(.957, .961, .961), smoothstep(0., 1., uFade * 1.3 - .3 * d));

  if (uWalk < 1.) {
    // Walk through the old painting. What is near goes past first.
    float t = uWalk;
    float was = texture(uBeforeDepth, uBeforeCover.xy + v * uBeforeCover.zw).r;
    vec2 centre = vec2(.5, .54);
    vec2 q = centre + (v - centre) / (1. + t * t * (.3 + 3.4 * was));
    float wide = 1. + 34. * t * t * was;
    vec3 old = vec3(0.); float turn = grain * 6.2831853;
    for (int i = 0; i < 8; i++) { turn += .78539816; old += texture(uBefore, vec2(q.x, 1. - q.y) + vec2(cos(turn), sin(turn)) * wide / uView).rgb; }
    old /= 8.;
    // The new one arrives from its far end, and what is near you comes last.
    float order = .1 + .5 * d + .14 * was + (grain - .5) * .05;
    float come = smoothstep(order, order + .28, t);
    c = mix(old, c, come) + come * (1. - come) * .26;
  }
  o = vec4(c + (grain - .5) * .016, 1.);
}`

// Depth for this very frame of the film. The small maps are blended in time, then
// each point asks its neighbours and trusts those with its own brightness, so an
// outline follows the picture and not the coarse map.
const FOLLOW = `#version 300 es
precision highp float;
uniform sampler2D uSheet, uPicture;
uniform vec2 uGrid, uSmall, uSize; uniform float uFrom, uTo, uBlend;
out vec4 o;
float map(vec2 p, float n) { return texture(uSheet, (vec2(mod(n, uGrid.x), floor(n / uGrid.x)) + clamp(p, .5 / uSmall, 1. - .5 / uSmall)) / uGrid).r; }
float light(vec2 p, float lod) { return dot(textureLod(uPicture, p, lod).rgb, vec3(.333)); }
void main() {
  vec2 p = gl_FragCoord.xy / uSize;
  float here = light(p, 0.), sum = 0., all = 0.;
  for (int i = 0; i < 25; i++) {
    vec2 step = vec2(i % 5 - 2, i / 5 - 2);
    vec2 q = p + step * .8 / uSmall;
    float unlike = light(q, 1.) - here;
    float w = exp(-dot(step, step) * .28 - unlike * unlike * 90.) + 1e-4;
    sum += mix(map(q, uFrom), map(q, uTo), uBlend) * w; all += w;
  }
  o = vec4(sum / all);
}`

const DUST_VERTEX = `#version 300 es
in vec4 seed;
uniform vec2 uCamera, uView, uCentre, uClear; uniform float uTime, uFocus, uZoom, uPixel;
out float vZ; out vec2 vAt; out float vGlow;
void main() {
  float z = .08 + .9 * seed.z;
  vec2 drift = vec2(sin(uTime * .11 + seed.w * 6.28) * .03 + uTime * .0035 * (seed.w - .35), -uTime * .0045 * (.4 + seed.w) + cos(uTime * .17 + seed.x * 9.) * .012);
  vec2 at = fract(seed.xy + drift) * 1.12 - .06;
  vAt = at; at -= uCamera * 1.1 * (z - uFocus); at = (at - uCentre) * uZoom + .5;
  float off = abs(z - uFocus);
  gl_PointSize = uPixel * (1.6 + 2.4 * z + 13. * off * off) * uView.y / 760.;
  vGlow = (.55 + .45 * sin(uTime * (.4 + seed.w) + seed.x * 20.)) / (1. + 9. * off) * (.35 + .65 * smoothstep(.0, .12, off));
  // Nothing drifts across a face. There it would only look like a fault.
  vGlow *= smoothstep(.1, .26, length((at - uClear) * vec2(uView.x / uView.y, 1.)));
  vZ = z; gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.);
}`

const DUST_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uDepth, uPicture; uniform vec4 uCover; uniform vec2 uView; uniform float uStrength, uPixel;
in float vZ; in vec2 vAt; in float vGlow; out vec4 o;
void main() {
  vec2 p = uCover.xy + vAt * uCover.zw;
  // A speck behind the counter is hidden by the counter.
  if (texture(uDepth, p).r > vZ + .02) discard;
  float r = length(gl_PointCoord - .5) * 2.;
  float dark = 1. - textureLod(uPicture, p, 5.).r;
  float a = smoothstep(1., .1, r) * vGlow * uStrength * (.25 + dark);
  o = vec4(vec3(a), a);
}`

type Source = HTMLVideoElement | HTMLImageElement
export interface LensView {
  /** Changes whenever the painting changes. */
  key: string
  still: HTMLImageElement
  depth: string
  /** A sheet of maps that follow the loop, where one still map is not enough. */
  moving?: string | null
  /** How the page crops the picture, or null to frame the person in it. */
  position: readonly number[] | null
  face: readonly number[]
  near: readonly number[]
  /** How far the camera may step in this painting, and how soft it may go. Both 1 unless given. */
  reach?: number
  soft?: number
}

/** One painting on the lens: its picture, its depth and what is in focus. */
interface Plate {
  view: LensView
  video: HTMLVideoElement | null
  reaction: HTMLVideoElement | null
  picture: WebGLTexture
  react: WebGLTexture
  depth: WebGLTexture
  hasDepth: boolean
  sheet: WebGLTexture | null
  follow: { texture: WebGLTexture; buffer: WebGLFramebuffer } | null
  source: Source | null
  stamp: { picture: string; react: string }
  mix: number
  focus: number
  cover: number[]
  used: number
}

const size = (source: Source) => source instanceof HTMLVideoElement
  ? { width: source.videoWidth, height: source.videoHeight } : { width: source.naturalWidth, height: source.naturalHeight }
const ready = (source: Source | null): source is Source => Boolean(source) && size(source!).width > 0
  && (source instanceof HTMLVideoElement ? source.readyState >= 2 : (source as HTMLImageElement).complete)

/** The depth that belongs to the picture on this plate right now. */
const distances = (plate: Plate) => plate.follow?.texture ?? plate.depth

const depths = new Map<string, Promise<HTMLImageElement>>()
/** Fetch a depth map early, for a painting somebody is about to walk to. */
export function loadDepth(url: string) {
  let image = depths.get(url)
  if (!image) {
    image = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => { depths.delete(url); reject(Error('No depth for this painting')) }
      img.src = url
    })
    depths.set(url, image)
  }
  return image
}
const WALK = 1250

export class Lens {
  readonly canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private sight: WebGLProgram
  private trace: WebGLProgram
  private main: WebGLProgram
  private dust: WebGLProgram
  private uniforms = new Map<string, WebGLUniformLocation | null>()
  private quad: WebGLVertexArrayObject
  private specks: WebGLVertexArrayObject
  private behind: { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number }
  /** One for the painting you walk into, one for the painting you leave. */
  private grounds: { slide: WebGLTexture; soft: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number }[]
  private host: HTMLElement | null = null
  private plates = new Map<string, Plate>()
  private now: Plate | null = null
  private before: Plate | null = null
  private walk = 1
  private walkFrom = 0
  private scrubbing = false
  private walkAim = 1
  private ticket = 0
  private frame = 0
  private last = 0
  private time = Math.random() * 40
  private settled = 0
  private camera = [0, 0]
  private aim = [0, 0]
  private focusOn: 'face' | 'near' = 'face'
  private aperture = 0
  private lamp = [.5, .4, 0]
  private lampAim = [.5, .4]
  private lampOn = 0
  private voice = 0
  private pale = 0
  private paleAim = 0
  private tapped = { x: .5, y: .5, at: -1e6 }
  private running = false
  private visible = true
  private scale = 1
  private beats: number[] = []
  private warm = 0
  private drawn = 0
  private livelyUntil = 0
  /** This device could not keep up. The film and the stills have taken over. */
  retired = false
  private watcher: IntersectionObserver
  private resizer: ResizeObserver
  /** Called when this device cannot keep up, so the page can go back to the video. */
  onTooHeavy = () => {}

  constructor() {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !location.search.includes('renderer=lens')
    })
    if (!gl) throw Error('No fast WebGL2 on this device')
    const card = gl.getExtension('WEBGL_debug_renderer_info')
    const names = [gl.getParameter(gl.RENDERER), card && gl.getParameter(card.UNMASKED_RENDERER_WEBGL)].join(' ')
    if (drawnInSoftware(names) && !location.search.includes('renderer=lens')) {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      throw Error('No graphics card behind WebGL2')
    }
    this.gl = gl
    this.canvas.className = 'stage-lens'
    this.canvas.setAttribute('aria-hidden', 'true')
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('Cannot draw distances on this device')
    this.sight = this.program(VERTEX, GROUND, 'at')
    this.trace = this.program(VERTEX, FOLLOW, 'at')
    this.main = this.program(VERTEX, GLASS, 'at')
    this.dust = this.program(DUST_VERTEX, DUST_FRAGMENT, 'seed')
    this.quad = this.buffer(new Float32Array([-1, -1, 3, -1, -1, 3]), 2)
    const seeds = new Float32Array(130 * 4)
    // A fixed scatter. The same specks drift through every painting.
    for (let i = 0, n = .5; i < seeds.length; i++) { n = (n * 16807.13 + .3719) % 1; seeds[i] = n }
    this.specks = this.buffer(seeds, 4)
    this.behind = { texture: this.texture(false), buffer: gl.createFramebuffer()!, width: 0, height: 0 }
    this.grounds = [0, 1].map(() => ({ slide: this.texture(false), soft: this.texture(false), buffer: gl.createFramebuffer()!, width: 0, height: 0 }))
    this.watcher = new IntersectionObserver(entries => { this.visible = entries.at(-1)!.isIntersecting; this.wake() })
    this.resizer = new ResizeObserver(() => { this.fit(); if (!this.running) this.draw(0) })
    this.canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.retire() })
    document.addEventListener('visibilitychange', () => this.wake())
    window.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return
      const box = this.canvas.getBoundingClientRect()
      this.look(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1)
      const x = (event.clientX - box.left) / box.width
      const y = (event.clientY - box.top) / box.height
      // Over a sheet of paper the lantern is put down.
      const onStreet = event.target instanceof Element && Boolean(event.target.closest('.cinema-stage, .desktop-header-wrap')) && !event.target.closest('button, a')
      this.lampOn = onStreet && x > 0 && x < 1 && y > 0 && y < 1 ? 1 : 0
      if (this.lampOn) { if (this.lamp[2] < .02) { this.lamp[0] = x; this.lamp[1] = y } this.lampAim = [x, y] }
    }, { passive: true })
    // Every tap or click on the page reaches the street behind it.
    window.addEventListener('click', event => {
      if (!this.host || !event.detail) return
      this.touchAt(event.clientX, event.clientY)
    }, { passive: true })
    document.documentElement.addEventListener('pointerleave', () => { this.lampOn = 0; this.look(0, 0) })
    window.addEventListener('deviceorientation', event => {
      if (typeof event.gamma !== 'number' || typeof event.beta !== 'number') return
      this.look(Math.max(-1, Math.min(1, event.gamma / 24)), Math.max(-1, Math.min(1, (event.beta - 48) / 26)))
    }, { passive: true })
  }

  look(x: number, y: number) { this.aim = [x, y]; this.livelyUntil = performance.now() + 1500 }
  focusTo(on: 'face' | 'near') { this.focusOn = on }
  /** 0 is the street, 1 is blank paper. */
  fade(to: number) { this.paleAim = to; if (!this.running) this.pale = to }
  /** Somebody touched the window here. Light runs down the street from that point. */
  touchAt(left: number, top: number) {
    const box = this.canvas.getBoundingClientRect(), x = (left - box.left) / box.width, y = (top - box.top) / box.height
    if (!(x > 0 && x < 1 && y > 0 && y < 1)) return
    this.tapped = { x, y, at: performance.now() }
    this.look((x - .5) * 1.7, (y - .5) * 1.7)
    this.livelyUntil = performance.now() + 2600
  }
  get showing() { return this.now?.view.key ?? '' }
  /** What part of the painting is under this point of the window, as x and y. */
  under(left: number, top: number) {
    if (!this.now || !this.host) return null
    const box = this.canvas.getBoundingClientRect(), [x, y, w, h] = this.window(this.now), z = this.zoom(this.settled)
    return [x + (((left - box.left) / box.width - .5) / z + this.centre[0]) * w, y + (((top - box.top) / box.height - .5) / z + this.centre[1]) * h]
  }
  /** Where a point of the painting is in the window right now, in pixels. */
  spot(at: readonly number[]) {
    if (!this.now?.source || !this.host) return null
    const box = this.canvas.getBoundingClientRect(), [x, y] = this.onGlass(this.now, at)
    return [box.left + x * box.width, box.top + y * box.height]
  }
  /** The page moved by this many pixels. What is near you moves further than what is far. */
  step(by: number) {
    this.camera[1] = Math.max(-2.6, Math.min(2.6, this.camera[1] + by * .012))
    this.livelyUntil = performance.now() + 900
  }
  /**
   * Look at one thing in the painting, given as x, y and depth. The camera moves
   * in, focus goes to it and a light falls on it. Null looks up again.
   */
  gaze(at: readonly number[] | null) { this.gazing = at }
  private gazing: readonly number[] | null = null
  private closeness = 0
  private centre = [.5, .5]
  private pan = [0, 0]

  /** Motion stops, but scrolling still walks. For anyone who asked for a still street. */
  hold(still: boolean) {
    this.held = still
    if (still) this.pause()
    else if (this.host) this.start()
  }
  private held = false

  /** The stage that wants the lens, and the full-screen street behind the page. */
  private home: HTMLElement | null = null
  private street: HTMLElement | null = null
  private outside = false
  /** While a visitor is walking, the lesson may not pull the street back. */
  walking = false

  attach(host: HTMLElement) { this.home = host; this.choose() }
  /** Offer the street behind the page. On a wide screen the lens lives there. */
  offer(street: HTMLElement | null) { this.street = street; if (!street) this.walking = false; this.choose() }
  /** On a phone the lens follows the visitor out of the lesson and back. */
  goOutside(out: boolean) { if (this.outside !== out) { this.outside = out; this.choose() } }

  private choose() {
    if (this.retired) return
    const street = this.street?.isConnected ? this.street : null
    const next = street && (street.clientWidth > 820 || this.outside || !this.home) ? street : this.home
    // The lesson's own picture steps aside when the street behind it is alive.
    document.documentElement.toggleAttribute('data-street', Boolean(next && next === street))
    if (next) this.enter(next)
  }

  /** Put the lens into a stage. It keeps its last picture until the next one is ready. */
  private enter(host: HTMLElement) {
    if (this.host === host) return
    this.host = host
    host.append(this.canvas)
    this.watcher.disconnect(); this.watcher.observe(host)
    this.resizer.disconnect(); this.resizer.observe(host)
    this.fit()
  }

  /** Leave a stage, but remember what was on it. */
  release(host?: HTMLElement) {
    if (host && host === this.home) this.home = null
    else if (host) return
    if (host && this.street?.isConnected && this.walking) return
    this.host = null
    document.documentElement.removeAttribute('data-street')
    this.pause()
    this.watcher.disconnect(); this.resizer.disconnect()
    this.canvas.remove()
    this.leftAt = performance.now()
  }
  private leftAt = 0

  /** Have a painting ready before it is needed. */
  async prepare(view: LensView, video: HTMLVideoElement | null = null, reaction: HTMLVideoElement | null = null) {
    let plate = this.plates.get(view.key)
    if (!plate) {
      plate = {
        view, video, reaction, picture: this.texture(true), react: this.texture(true), depth: this.texture(false), hasDepth: false, sheet: null, follow: null,
        source: null, stamp: { picture: '', react: '' }, mix: 0, focus: view.face[2], cover: [0, 0, 1, 1], used: performance.now()
      }
      this.plates.set(view.key, plate)
      this.forget()
    }
    plate.view = view
    plate.used = performance.now()
    if (video && plate.video !== video) { plate.video = video; plate.stamp.picture = '' }
    if (plate.reaction !== reaction) { plate.reaction = reaction; if (reaction) plate.stamp.react = '' }
    const [depth] = await Promise.all([loadDepth(view.depth), view.still.decode().catch(() => {})])
    if (!plate.hasDepth) { this.upload(plate.depth, depth, true); plate.hasDepth = true }
    // The moving maps are heavier and only matter once the film runs.
    if (view.moving && !plate.sheet) void loadDepth(view.moving).then(sheet => {
      if (plate!.sheet || !this.plates.has(view.key)) return
      this.upload(plate!.sheet = this.texture(false), sheet, true)
      plate!.stamp.picture = ''
    }).catch(() => {})
    return plate
  }

  /** Show a painting. If another one is on the glass, walk from it to this one. */
  async show(view: LensView, video: HTMLVideoElement | null, reaction: HTMLVideoElement | null) {
    const ticket = ++this.ticket
    let plate: Plate
    try { plate = await this.prepare(view, video, reaction) } catch { if (ticket === this.ticket) this.release(); return }
    if (ticket !== this.ticket || !this.host || this.walking) return
    this.scrubbing = false
    if (this.now !== plate) {
      const recent = this.now?.source && performance.now() - Math.max(this.leftAt, this.last) < 4000
      this.before = recent ? this.now : null
      this.walk = this.before ? 0 : 1
      this.walkFrom = performance.now()
      if (!this.before) { this.settled = 0; this.aperture = 0; this.camera = [0, 0] }
      this.now = plate
    } else if (this.before && this.walk < 1) { this.walk = 1 }
    this.fit()
    this.start()
  }

  /** Stand somewhere between two paintings. The page's scroll position decides where. */
  place(from: string, to: string, at: number) {
    if (this.retired) return false
    const a = this.plates.get(from), b = this.plates.get(to)
    if (!a?.hasDepth || !b?.hasDepth || !this.host || !(a.source || this.feed(a)) || !(b.source || this.feed(b))) return false
    this.ticket++
    this.scrubbing = true
    const changed = this.now !== b || this.before !== a
    // Going on, start at the beginning of the next stretch. Going back, at its end.
    if (changed) this.walk = from === to ? 1 : this.now === a ? 0 : this.now === b ? this.walk : at
    if (this.before && this.now !== a && this.before === b) this.walk = 1
    this.before = a; this.now = b
    this.walkAim = from === to ? 1 : at
    a.used = b.used = performance.now()
    if (changed) this.fit()
    if (this.held) { this.walk = this.walkAim; this.draw(0) } else if (!this.running) this.start()
    return true
  }

  pause() { this.running = false; cancelAnimationFrame(this.frame) }
  start() {
    if (this.held) { this.draw(0); return }
    this.running = true; this.warm = 0; this.beats.length = 0; this.wake()
  }

  private wake() {
    cancelAnimationFrame(this.frame)
    this.last = 0
    if (this.running && this.visible && !document.hidden && this.host) this.frame = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    if (this.last) this.pace((now - this.last) / 1000)
    this.last = now
    if (!this.running) return
    this.frame = requestAnimationFrame(this.tick)
    // When nobody is moving anything, a fast screen gets every second frame.
    const lively = this.scrubbing || this.walk < 1 || this.settled < 1 || this.gazing || this.voice > .02 || now < this.livelyUntil
    const dt = this.drawn ? (now - this.drawn) / 1000 : 1 / 60
    if (!lively && dt < .013) return
    this.drawn = now
    this.draw(Math.min(.1, dt))
  }

  // Smooth motion matters more than a fine grid. Draw a smaller picture first,
  // and hand the stage back to the film if that is not enough.
  private pace(seconds: number) {
    // The first two frames pay for compiling and for the first upload.
    if (++this.warm < 3) return
    this.beats.push(seconds)
    if (this.beats.length < 3 || this.beats.reduce((a, b) => a + b, 0) < .7) return
    const usual = this.beats.sort((a, b) => a - b)[this.beats.length >> 1]
    this.beats = []
    const next = steadyScale(this.scale, usual)
    if (!next) this.retire()
    else if (next !== this.scale) { this.scale = next; this.warm = 0; this.fit() }
  }

  /** Step aside for good. Everything on the page also works without the lens. */
  private retire() {
    this.retired = true
    this.walking = false
    this.release()
    this.onTooHeavy()
  }

  // A handful of paintings stay on the card. The one seen longest ago goes first.
  private forget() {
    while (this.plates.size > 6) {
      const old = [...this.plates.values()].filter(p => p !== this.now && p !== this.before).sort((a, b) => a.used - b.used)[0]
      if (!old) return
      for (const texture of [old.picture, old.react, old.depth, old.sheet, old.follow?.texture]) if (texture) this.gl.deleteTexture(texture)
      if (old.follow) this.gl.deleteFramebuffer(old.follow.buffer)
      this.plates.delete(old.view.key)
    }
  }

  private fit() {
    if (!this.host) return
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    const wide = w / h > 1.2
    const dense = Math.min(devicePixelRatio || 1, 2) * this.scale
    const k = Math.min(dense, 2560 / w, 1600 / h)
    const W = Math.round(w * k), H = Math.round(h * k)
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H }
    for (const plate of [this.now, this.before]) if (plate?.source) plate.cover = coverWindow({ width: w, height: h }, size(plate.source), this.host === this.home ? plate.view.position : wide ? plate.view.position : null, plate.view.face)
  }

  private draw(dt: number) {
    const { gl, now, host } = this
    if (!now || !host || gl.isContextLost() || !this.feed(now)) return
    const wide = host.clientWidth, high = host.clientHeight
    if (!wide || !high) return
    this.time += dt
    if (!this.scrubbing && this.walk < 1) {
      const t = Math.min(1, (performance.now() - this.walkFrom) / WALK)
      this.walk = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2
    }
    if (this.scrubbing) this.walk = Math.abs(this.walkAim - this.walk) < .0008 ? this.walkAim : ease(this.walk, this.walkAim, 9, dt)
    const walking = this.walk < 1 && this.before && this.before !== now && (this.feed(this.before) || this.before.source)
    this.settled = Math.min(1, this.settled + dt * .75)
    const gaze = this.gazing
    this.closeness = ease(this.closeness, gaze ? 1 : 0, 2.1, dt)
    const sway = [Math.sin(this.time * .23) * .34 + Math.sin(this.time * .11 + 1) * .2, Math.cos(this.time * .19) * .3]
    this.camera[0] = ease(this.camera[0], this.aim[0] + sway[0], 3.2, dt)
    this.camera[1] = ease(this.camera[1], this.aim[1] * .75 + sway[1], 3.2, dt)
    const level = voiceLevel()
    this.voice = ease(this.voice, level, level > this.voice ? 24 : 6, dt)
    this.pale = ease(this.pale, this.paleAim, this.paleAim > this.pale ? 28 : 7, dt)
    this.aperture = ease(this.aperture, (gaze ? 26 : this.focusOn === 'near' || level > .02 ? 11 : 7) * high / 760, 1.4, dt)
    // While the camera looks at something, the lantern goes there with it.
    const lit = gaze ? this.onGlass(now, gaze) : this.lampAim
    this.lamp[0] = ease(this.lamp[0], lit[0], gaze ? 2.6 : 7, dt)
    this.lamp[1] = ease(this.lamp[1], lit[1], gaze ? 2.6 : 7, dt)
    this.lamp[2] = ease(this.lamp[2], gaze ? 1.55 : this.lampOn, gaze ? 1.8 : 3.4, dt)
    for (const plate of walking ? [now, this.before!] : [now]) {
      plate.mix = ease(plate.mix, ready(plate.reaction) ? 1 : 0, 9, dt)
      plate.focus = ease(plate.focus, gaze ? gaze[2] : this.focusOn === 'near' ? plate.view.near[2] : plate.view.face[2], gaze ? 2.4 : 3, dt)
    }
    this.follow(now, gaze, dt)
    if (walking) {
      // Once it starts to blur past you, half its size is plenty.
      const part = this.walk > .12 ? 2 : 1
      this.target(part)
      this.paint(this.before!, wide, high, 1, this.behind.buffer, part)
    }
    this.paint(now, wide, high, walking ? this.walk : 1, null)
    this.scatter(now, wide, high, walking ? Math.abs(this.walk * 2 - 1) : 1)
  }

  private zoom(settled: number) { return 1 + .075 * settled + .34 * this.closeness }

  /** The part of the picture on show. On a narrow screen the gaze slides it along. */
  private window(plate: Plate) {
    const [x, y, w, h] = plate.cover
    return [Math.max(0, Math.min(1 - w, x + this.pan[0])), Math.max(0, Math.min(1 - h, y + this.pan[1])), w, h]
  }

  /** Where a point of the painting falls on the glass, from 0 to 1. */
  private onGlass(plate: Plate, at: readonly number[]) {
    const [x, y, w, h] = this.window(plate)
    const z = this.zoom(this.settled)
    return [((at[0] - x) / w - this.centre[0]) * z + .5, ((at[1] - y) / h - this.centre[1]) * z + .5]
  }

  // Slide and push in until the thing is near the middle, but never past the edge.
  private follow(plate: Plate, gaze: readonly number[] | null, dt: number) {
    const [x, y, w, h] = plate.cover
    const want = gaze ? [Math.max(0, Math.min(1 - w, gaze[0] - w / 2)) - x, Math.max(0, Math.min(1 - h, gaze[1] - h / 2)) - y] : [0, 0]
    this.pan[0] = ease(this.pan[0], want[0], 1.9, dt)
    this.pan[1] = ease(this.pan[1], want[1], 1.9, dt)
    const room = .5 - .5 / this.zoom(this.settled)
    const middle = gaze ? [(gaze[0] - x - want[0]) / w, (gaze[1] - y - want[1]) / h] : [.5, .5]
    for (const i of [0, 1]) {
      const to = .5 + Math.max(-room, Math.min(room, (middle[i] - .5) * .9))
      this.centre[i] = .5 + Math.max(-room, Math.min(room, ease(this.centre[i], to, 2.1, dt) - .5))
    }
  }

  private paint(plate: Plate, wide: number, high: number, walk: number, onto: WebGLFramebuffer | null, part = 1) {
    const { gl } = this
    const across = Math.ceil(this.canvas.width / part), down = Math.ceil(this.canvas.height / part)
    // The camera only moves once the picture has settled into place.
    const s = this.settled * this.settled * (3 - 2 * this.settled)
    const [x, y, w, h] = this.window(plate)
    const spot = this.onGlass(plate, this.focusOn === 'near' ? plate.view.near : plate.view.face)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(this.quad)
    const before = this.before ?? plate
    const { reach = 1, soft = 1 } = plate.view
    const use = (program: WebGLProgram, textures: readonly (readonly [string, WebGLTexture])[]) => {
      gl.useProgram(program)
      textures.forEach(([name, texture], i) => {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform1i(this.where(program, name), i)
      })
      gl.activeTexture(gl.TEXTURE0)
      const set = (name: string, ...n: number[]) => this.set(program, name, n)
      set('uCover', x, y, w, h)
      set('uCamera', this.camera[0] * .036 * s * reach, this.camera[1] * .024 * s * reach)
      set('uView', wide, high)
      set('uMix', plate.mix)
      set('uFocus', plate.focus)
      set('uAperture', this.aperture * s * soft)
      // A new street starts a step further away and walks up to you.
      set('uZoom', this.zoom(s) - .06 * (1 - walk) * s)
      set('uCentre', this.centre[0], this.centre[1])
      set('uTime', this.time)
      set('uTexels', w * size(plate.source!).width / wide)
      return set
    }
    const painting = [['uPicture', plate.picture], ['uReaction', plate.react], ['uDepth', distances(plate)]] as const
    const ground = this.lay(this.grounds[onto ? 1 : 0], Math.ceil(across / 2), Math.ceil(down / 2))
    use(this.sight, painting)
    gl.viewport(0, 0, ground.width, ground.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, onto)
    const set = use(this.main, [...painting, ['uSlide', ground.slide], ['uSoft', ground.soft],
      ['uBefore', walk < 1 ? this.behind.texture : plate.picture], ['uBeforeDepth', distances(before)]])
    set('uBeforeCover', ...this.window(before))
    set('uWalk', walk)
    set('uFade', this.pale)
    set('uTap', this.tapped.x, this.tapped.y, (performance.now() - this.tapped.at) / 1000)
    set('uLamp', this.lamp[0], this.lamp[1], this.lamp[2] * s)
    set('uFace', spot[0], spot[1], this.gazing ? 0 : this.voice)
    gl.viewport(0, 0, across, down)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindVertexArray(null)
  }

  /** The half-size drawing under every frame. Resized with the canvas. */
  private lay(ground: Lens['grounds'][number], width: number, height: number) {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, ground.buffer)
    if (ground.width === width && ground.height === height) return ground
    ground.width = width; ground.height = height
    gl.bindTexture(gl.TEXTURE_2D, ground.slide)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, width, height, 0, gl.RG, gl.HALF_FLOAT, null)
    gl.bindTexture(gl.TEXTURE_2D, ground.soft)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ground.slide, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, ground.soft, 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    return ground
  }

  private scatter(plate: Plate, wide: number, high: number, strength: number) {
    const { gl } = this
    const s = this.settled * this.settled
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.useProgram(this.dust)
    gl.bindVertexArray(this.specks)
    ;([['uPicture', plate.picture], ['uDepth', distances(plate)]] as const).forEach(([name, texture], i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1i(this.where(this.dust, name), i)
    })
    gl.activeTexture(gl.TEXTURE0)
    const set = (name: string, ...n: number[]) => this.set(this.dust, name, n)
    set('uCover', ...this.window(plate))
    set('uCentre', this.centre[0], this.centre[1])
    set('uCamera', this.camera[0] * .036 * s * (plate.view.reach ?? 1), this.camera[1] * .024 * s * (plate.view.reach ?? 1))
    set('uView', wide, high)
    set('uClear', ...this.onGlass(plate, plate.view.face) as [number, number])
    set('uTime', this.time); set('uFocus', plate.focus); set('uZoom', this.zoom(s))
    set('uPixel', this.canvas.width / wide)
    set('uStrength', .5 * s * strength * (1 - this.pale))
    gl.drawArrays(gl.POINTS, 0, 130)
    gl.bindVertexArray(null)
  }

  // Send a video frame to the graphics card only when there is a new one.
  private feed(plate: Plate) {
    const source = ready(plate.video) ? plate.video : ready(plate.view.still) ? plate.view.still : null
    if (!source) return false
    if (source !== plate.source) { plate.source = source; plate.stamp.picture = ''; this.fit() }
    const stamp = (from: Source) => from instanceof HTMLVideoElement ? from.src + from.currentTime : from.currentSrc
    if (plate.stamp.picture !== stamp(source)) {
      plate.stamp.picture = stamp(source)
      this.upload(plate.picture, source)
      if (plate.sheet && source instanceof HTMLVideoElement) this.measure(plate, source.currentTime)
    }
    if (ready(plate.reaction) && plate.stamp.react !== stamp(plate.reaction)) {
      plate.stamp.react = stamp(plate.reaction)
      this.upload(plate.react, plate.reaction)
    }
    return true
  }

  /** Work out the depth of the frame that was just uploaded. */
  private measure(plate: Plate, time: number) {
    const { gl } = this
    const width = 960, height = 540, { from, to, blend } = mapsAt(time)
    if (!plate.follow) {
      plate.follow = { texture: this.texture(false), buffer: gl.createFramebuffer()! }
      gl.bindTexture(gl.TEXTURE_2D, plate.follow.texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, plate.follow.buffer)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plate.follow.texture, 0)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, plate.follow.buffer)
    gl.disable(gl.BLEND)
    gl.useProgram(this.trace)
    gl.bindVertexArray(this.quad)
    ;([['uSheet', plate.sheet!], ['uPicture', plate.picture]] as const).forEach(([name, texture], i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1i(this.where(this.trace, name), i)
    })
    gl.activeTexture(gl.TEXTURE0)
    const rows = MOVING.frames / MOVING.columns
    this.set(this.trace, 'uGrid', [MOVING.columns, rows])
    this.set(this.trace, 'uSmall', [320, 180])
    this.set(this.trace, 'uSize', [width, height])
    this.set(this.trace, 'uFrom', [from]); this.set(this.trace, 'uTo', [to]); this.set(this.trace, 'uBlend', [blend])
    gl.viewport(0, 0, width, height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  private upload(texture: WebGLTexture, source: Source, depth = false) {
    const { gl } = this
    gl.bindTexture(gl.TEXTURE_2D, texture)
    if (depth) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, source)
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D) }
  }

  // The painting being left is drawn off screen first, still alive.
  private target(part: number) {
    const { gl, behind, canvas } = this
    const width = Math.ceil(canvas.width / part), height = Math.ceil(canvas.height / part)
    if (behind.width === width && behind.height === height) return
    behind.width = width; behind.height = height
    gl.bindTexture(gl.TEXTURE_2D, behind.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, behind.buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, behind.texture, 0)
  }

  private where(program: WebGLProgram, name: string) {
    const key = (program === this.main ? 'm' : program === this.sight ? 's' : program === this.trace ? 't' : 'd') + name
    if (!this.uniforms.has(key)) this.uniforms.set(key, this.gl.getUniformLocation(program, name))
    return this.uniforms.get(key)!
  }
  private set(program: WebGLProgram, name: string, n: number[]) {
    const at = this.where(program, name)
    if (n.length === 1) this.gl.uniform1f(at, n[0])
    else if (n.length === 2) this.gl.uniform2f(at, n[0], n[1])
    else if (n.length === 3) this.gl.uniform3f(at, n[0], n[1], n[2])
    else this.gl.uniform4f(at, n[0], n[1], n[2], n[3])
  }
  private program(vertex: string, fragment: string, input: string) {
    const { gl } = this
    const program = gl.createProgram()!
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, text); gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Lens: ' + gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, input)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Lens: ' + gl.getProgramInfoLog(program))
    return program
  }
  private buffer(data: Float32Array, width: number) {
    const { gl } = this
    const array = gl.createVertexArray()!
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, width, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    return array
  }
  private texture(mips: boolean) {
    const { gl } = this
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([12, 14, 16]))
    if (mips) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
    return texture
  }
}

let shared: Lens | null | undefined
/** The one lens, or null where the device has no fast graphics. */
export function getLens(): Lens | null {
  if (shared === undefined) {
    try { shared = new Lens() } catch { shared = null }
    if (shared) openDoor(shared)
  }
  return shared?.retired ? null : shared
}
