import { BRUSH, GROUND, PAGE, UNPACK, VERTEX, ZONES } from './pen'
import { isWide } from './frames.js'
import { LENS_SCENES, boxForWord, coverOf, drawnInSoftware, ease, mixCovers, plateStill, steadyScale, step, walkedTo } from './lens-scenes.js'
import { notOnFrame, onFrame } from './clock'
import { film, forget, moodFor, run, useSmallFilms, type Form } from './films'
import { microphoneLevel, voiceLevel } from '../voice-level.js'
import { theme } from '../theme.js'
import { teaSigns } from '../tea-signs.js'
import { openDoor } from './lens-door.js'
import type { SceneAnimState, StageWorldId } from '../types/gullylingo'

/**
 * The lens draws the street on the page. One canvas lies behind everything, and
 * the words of the page lie on the same sheet, so the drawing makes room for
 * them. Scrolling carries the lens from one drawing to the next: the old one is
 * taken off the paper, stroke by stroke, and the new one is drawn.
 *
 * If anything here fails, the finished drawings are ordinary pictures on the
 * page and everything still works.
 */
type Still = ImageBitmap | HTMLImageElement
type Source = HTMLVideoElement | Still
/**
 * How tall a drawing is, and which of its points lies where on the page. 1 is as
 * tall as the page. `word` is the room for a word in it: left, foot, width, height. Null has no room for one.
 */
export interface Frame { size: number; point: readonly number[]; at: readonly number[]; word?: readonly number[] | null }
/** One place on the page: which painting, how it lies there, and the word that stands in it. */
export interface Stand { scene: StageWorldId; form: Form; frame: Frame; word?: string; /** How much of the street is coloured in, from 0 to 1. */ colour?: number }
interface Points { face: readonly number[]; near: readonly number[]; ahead: readonly number[]; reach?: number; glass?: readonly number[] }
/** Blank paper for one block of words. The insets say how much smaller than their box the words are. */
interface Room { words: HTMLElement; pad: number; aim: number[]; inset: number[]; /** Nothing is drawn beside these words or under them. */ hem: boolean }
/** What takes up room without being words. */
const SOLID = 'button, input, textarea, select, img, svg, canvas, [role="img"]'
interface Sheet { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number }
/** One drawing on the paper. While you walk from one street into the next there are two. */
interface Layer { plate: Plate; cover: number[]; walked: number; /** Still on the way here, when nobody scrolled. */ way: number; draw: number; body: number; fill: number; tea: number; seconds: number }
/** What a layer should become: on its way from one place to another in the same painting, and how much of it is there. */
interface Want { a: Stand; b: Stand; t: number; draw: number; body: number; walked: number; colour: number }
interface Plate {
  key: string; scene: StageWorldId; form: Form; points: Points
  /** The painting on its way to the graphics card. Once it is there nobody keeps it here. */
  still: Still | null
  /** Another mood of the same person, while it is on or on its way out. */
  other: HTMLVideoElement | null
  mix: number
  picture: Sheet; map: Sheet
  stamp: string
  used: number
}

const keyOf = ({ scene, form }: Stand) => scene + '-' + form
const size = (source: Source) => source instanceof HTMLVideoElement ? { width: source.videoWidth, height: source.videoHeight } : source
const ready = (video: HTMLVideoElement | null): video is HTMLVideoElement => video !== null && video.videoWidth > 0 && video.readyState >= 2
/** The browser unpacks a painting beside the page. Left to the first drawing of it, a scroll would stop for a tenth of a second. */
const unpacked = (address: string): Promise<Still> => fetch(address)
  .then(file => file.ok ? file.blob() : Promise.reject(Error(address + ' ' + file.status)))
  .then(file => createImageBitmap(file))
  .catch(async () => {
    const image = new Image()
    image.src = address
    await image.decode()
    return image
  })
const parts = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
const PAPER = parts(theme.paper), PEN = parts(theme.pen)
// How far you walk through a street before it is gone, and how far off you first see the next one.
// Within one street you only take a step.
const PAST = .62, AWAY = .5, STEP = .12
const toward = (from: number, to: number, by: number) => Math.abs(to - from) <= by ? to : from + Math.sign(to - from) * by

export class Lens {
  readonly canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private programs: Record<'unpack' | 'ground' | 'page' | 'brush', WebGLProgram>
  private uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private quad: WebGLVertexArrayObject
  private films: [WebGLTexture, WebGLTexture]
  private loaded = ['', '']
  private lay: Sheet
  private colour: Sheet
  private letters: WebGLTexture

  private host: HTMLElement | null = null
  private plates = new Map<string, Plate>()
  /** Every drawing that is on the paper, and the one you are standing in. */
  private layers = new Map<string, Layer>()
  private on: Layer | null = null
  private busy = false
  private single: Stand | null = null
  private stands: readonly Stand[] | null = null
  private along = 0
  private aim = 0
  /** How far through each stop you are, from 0 to 1. */
  private deep: readonly number[] = []
  private feeling: { scene: StageWorldId; mood: SceneAnimState } | null = null
  /** Somebody already looked at the finished drawing, so it is not drawn again. */
  seen = false

  private last = 0
  private drawn = 0
  private time = Math.random() * 40
  private camera = [0, 0]
  private eye = [0, 0]
  /** How fast the words are moving over the paper, in pixels a frame. */
  private speed = 0
  private pale = 0
  private paleAim = 0
  private voice = 0
  private wet = 0
  private dry = 0
  private gazing: readonly number[] | null = null
  private gazed: readonly number[] = [.5, .5, .3]
  private closeness = 0
  private word: { text: string; frame: Frame | null; done: number; undo: number; ratio: number; busy: boolean } = { text: '', frame: null, done: 0, undo: 0, ratio: 1, busy: false }
  private rooms = new Map<HTMLElement, Room>()
  private counted = 0

  private held = false
  private scale = 1
  private strikes = 0
  private beats: number[] = []
  private warm = 0
  private livelyUntil = 0
  /** This device could not keep up. The finished drawings have taken over. */
  retired = false
  private resizer: ResizeObserver
  /** Called when this device cannot keep up, so the page can go back to its pictures. */
  onTooHeavy = () => {}

  constructor() {
    const forced = location.search.includes('renderer=lens')
    const gl = this.canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !forced
    })
    if (!gl) throw Error('No fast WebGL2 on this device')
    const card = gl.getExtension('WEBGL_debug_renderer_info')
    const names = [gl.getParameter(gl.RENDERER), card && gl.getParameter(card.UNMASKED_RENDERER_WEBGL)].join(' ')
    if (drawnInSoftware(names) && !forced) {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      throw Error('No graphics card behind WebGL2')
    }
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('Cannot draw distances on this device')
    this.gl = gl
    this.canvas.className = 'stage-lens'
    this.canvas.setAttribute('aria-hidden', 'true')
    this.programs = { unpack: this.program(UNPACK), ground: this.program(GROUND), page: this.program(PAGE), brush: this.program(BRUSH) }
    this.quad = gl.createVertexArray()!
    gl.bindVertexArray(this.quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.films = [this.texture(), this.texture()]; this.letters = this.texture(true)
    this.lay = this.sheet(); this.colour = this.sheet()

    this.resizer = new ResizeObserver(() => { this.fit(); this.redraw() })
    this.canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.retire() })
    document.addEventListener('visibilitychange', () => this.wake())
    let passed = scrollY
    window.addEventListener('scroll', () => {
      const by = scrollY - passed
      passed = scrollY
      if (by) this.moved(by)
    }, { passive: true })
    window.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return
      this.look(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1)
    }, { passive: true })
    document.documentElement.addEventListener('pointerleave', () => this.look(0, 0))
  }

  look(x: number, y: number) { this.eye = [x, y]; this.lively(1500) }
  private lively(ms: number) { this.livelyUntil = Math.max(this.livelyUntil, performance.now() + ms) }

  /** 0 is the street, 1 is blank paper. */
  fade(to: number) { this.paleAim = to; this.redraw() }
  get showing() { return this.host && this.on && this.on.draw > .5 ? this.on.plate.key : '' }
  /** What part of the painting is under this point of the window, as x and y. */
  under(left: number, top: number) {
    if (!this.showing) return null
    const box = this.canvas.getBoundingClientRect(), [x, y, w, h] = this.on!.cover
    return [x + (left - box.left) / box.width * w, y + (top - box.top) / box.height * h]
  }
  /** Where a point of the painting is in the window right now, in pixels. */
  spot(at: readonly number[]) {
    if (!this.showing) return null
    const box = this.canvas.getBoundingClientRect(), [x, y, w, h] = this.on!.cover
    return [box.left + (at[0] - x) / w * box.width, box.top + (at[1] - y) / h * box.height]
  }
  /** The page moved by this many pixels. What is near you moves further than what is far. */
  private moved(by: number) {
    this.speed = Math.max(-90, Math.min(90, by))
    this.camera[1] = Math.max(-2.2, Math.min(2.2, this.camera[1] + this.speed * .008))
    this.lively(900)
    this.redraw()
  }
  /** Look at one thing, given as x, y and depth. It comes closer and gets its colour. Null looks up again. */
  gaze(at: readonly number[] | null) { this.gazing = at; if (at) this.gazed = at; this.lively(3000); this.redraw() }
  /** How the person in this painting looks at you. */
  feel(scene: StageWorldId, mood: SceneAnimState) { this.feeling = { scene, mood }; this.lively(600) }

  /** Motion stops, but scrolling still walks. For anyone who asked for a still street. */
  hold(still: boolean) {
    this.held = still
    if (still) run(new Set())
    this.wake(); this.redraw()
  }
  /** One canvas behind the whole page. */
  attach(host: HTMLElement) {
    if (this.retired || this.host === host) return
    this.host = host
    host.append(this.canvas)
    this.resizer.disconnect(); this.resizer.observe(host)
    this.fit(); this.wake()
  }
  release(host: HTMLElement) { if (host === this.host) this.leave() }
  private leave() {
    this.host = null
    document.documentElement.removeAttribute('data-street')
    this.wake(); run(new Set())
    this.resizer.disconnect()
    this.canvas.remove()
  }

  /** The drawing of a page without a walk. Null leaves the paper blank. */
  show(stand: Stand | null) { this.single = stand; if (stand) this.plate(stand); this.lively(1200); this.redraw() }
  /** The places a visitor will scroll through, or null where there is no walk. */
  route(stands: readonly Stand[] | null) { this.stands = stands?.length ? stands : null; this.lively(1200); this.redraw() }
  /** Walk to a place on the route. 2.5 is halfway between the third and the fourth. */
  go(to: number, deep: readonly number[]) {
    this.deep = deep
    if (Math.abs(to - this.aim) < 1e-5 && this.stands) return
    this.aim = to
    // A link can jump the whole street. Nobody wants to be dragged through all of it.
    if (Math.abs(to - this.along) > 1.6) this.along = to
    this.lively(1200)
    this.redraw()
  }

  /** Have a painting on the card before it is needed. */
  private plate(stand: Stand) {
    const key = keyOf(stand), { scene, form } = stand
    let plate = this.plates.get(key)
    if (!plate) {
      const fresh: Plate = { key, scene, form, points: LENS_SCENES[scene][form], still: null, other: null, mix: 0, picture: this.sheet(true), map: this.sheet(), stamp: '', used: 0 }
      plate = fresh
      this.plates.set(key, plate)
      void unpacked(plateStill(scene, form)).then(still => {
        // It may have left the card before it arrived, or its film was faster.
        if (this.plates.get(key) !== fresh || fresh.stamp) return void (still instanceof HTMLImageElement || still.close())
        fresh.still = still
        this.lively(200); this.redraw()
      }).catch(() => {})
      this.tidy()
    }
    plate.used = performance.now()
    return plate
  }
  // A handful of paintings stay on the card. The one seen longest ago goes first.
  private tidy() {
    while (this.plates.size > 5) {
      const old: Plate | undefined = [...this.plates.values()].filter(plate => !this.layers.has(plate.key)).sort((a, b) => a.used - b.used)[0]
      if (!old) return
      for (const { texture, buffer } of [old.picture, old.map]) { this.gl.deleteTexture(texture); this.gl.deleteFramebuffer(buffer) }
      this.plates.delete(old.key)
      forget(old.scene, old.form)
    }
  }

  private get running() { return !this.held && !document.hidden && Boolean(this.host) && !this.retired }
  private wake() {
    notOnFrame('draw', this.tick)
    this.last = this.warm = this.beats.length = 0
    if (this.running) onFrame('draw', this.tick)
    else run(new Set())
  }
  // A street that moves draws itself. One that is held still is drawn again when something changed.
  private redraw() { if (!this.running) onFrame('draw', this.still) }
  private still = () => { if (!this.running) this.draw(0) }
  private tick = (now: number) => {
    if (this.last) this.pace((now - this.last) / 1000)
    this.last = now
    if (!this.running) return
    onFrame('draw', this.tick)
    // When nobody is moving anything, a fast screen gets every second frame.
    const lively = now < this.livelyUntil || this.voice > .02 || this.wet > 0 || Math.abs(this.aim - this.along) > .0005 || this.busy
    const dt = this.drawn ? (now - this.drawn) / 1000 : 1 / 60
    if (!lively && dt < .013) return
    this.drawn = now
    this.draw(Math.min(.1, dt))
  }

  // Smooth motion matters more than a fine grid. Draw a smaller picture first,
  // then read a smaller film, and hand the page back to its pictures if even that
  // is not enough.
  private pace(seconds: number) {
    // The first two frames pay for compiling and for the first upload.
    if (++this.warm < 3) return
    this.beats.push(seconds)
    if (this.beats.length < 3 || this.beats.reduce((a, b) => a + b, 0) < .7) return
    const usual = this.beats.sort((a, b) => a - b)[this.beats.length >> 1]
    this.beats = []
    const next = steadyScale(this.scale, usual)
    if (next) this.strikes = 0
    if (next === this.scale) return
    if (next) this.scale = next
    // A device that is only busy for a moment gets three more chances with a small picture.
    else if (!useSmallFilms() && ++this.strikes > 3) return this.retire()
    else this.scale = Math.min(this.scale, .56)
    this.warm = 0; this.fit()
  }
  /** Step aside for good. Everything on the page also works without the lens. */
  private retire() {
    this.retired = true
    this.leave()
    this.onTooHeavy()
  }
  private fit() {
    if (!this.host) return
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    const k = Math.min(Math.min(devicePixelRatio || 1, 2) * this.scale, 2560 / w, 1600 / h)
    const W = Math.round(w * k), H = Math.round(h * k)
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H }
  }

  /** Which drawings belong on the page now, how they lie there and how much of them. The one you stand in comes last. */
  private wanted(still: boolean): { layers: Want[]; word: string; at: Frame } | null {
    const { stands, single } = this, whole = { draw: 1, body: 1, walked: 0 }
    if (!stands) return single && { layers: [{ a: single, b: single, t: 0, ...whole, colour: single.colour ?? 0 }], word: single.frame.word === null ? '' : single.word ?? '', at: single.frame }
    const at = Math.max(0, Math.min(stands.length - 1, this.along)), i = Math.floor(at)
    // Without motion there is no way between two places, only the nearer one.
    const t = still ? Math.round(at - i) : at - i, a = stands[i], b = stands[i + 1] ?? a, here = t < .5 ? a : b
    const told = { word: here.frame.word === null ? '' : (t < .34 ? a.word : t > .66 ? b.word : '') ?? '', at: here.frame }
    // While a stop holds still you still come a little closer with every turn of the wheel.
    const near = still ? 0 : STEP * (this.deep[i] ?? 0), on = step(0, 1, t)
    if (keyOf(a) === keyOf(b)) return { layers: [{ a, b, t: on, ...whole, walked: near * (1 - on) + STEP * Math.sin(Math.PI * t), colour: here.colour ?? 0 }], ...told }
    // You walk out of one street while it is taken off the paper. The next one is
    // already being drawn, and you walk up to it.
    const past: Want = { a, b: a, t: 0, draw: 1 - step(.24, .74, t), body: 1 - step(.06, .42, t), walked: near + (PAST - near) * Math.min(1, t / .74) ** 1.6, colour: a.colour ?? 0 }
    const next: Want = { a: b, b, t: 0, draw: step(.26, .78, t), body: step(.60, 1, t), walked: -AWAY * Math.min(1, (1 - t) / .74) ** 1.6, colour: b.colour ?? 0 }
    return { layers: t < .5 ? [next, past] : [past, next], ...told }
  }

  private draw(dt: number) {
    const { gl, host, layers } = this
    if (!host || gl.isContextLost()) return
    const wide = host.clientWidth, high = host.clientHeight
    if (!wide || !high) return
    this.time += dt
    const still = !dt, page = { width: wide, height: high }
    this.along = still || Math.abs(this.aim - this.along) < .0004 ? this.aim : ease(this.along, this.aim, 8, dt)
    const want = this.wanted(still), gone = new Set(layers.keys()), films = new Set<HTMLVideoElement | null>()
    this.pale = still ? this.paleAim : ease(this.pale, this.paleAim, this.paleAim > this.pale ? 26 : 9, dt)
    this.closeness = still ? this.gazing ? 1 : 0 : ease(this.closeness, this.gazing ? 1 : 0, 2.4, dt)
    this.busy = false
    this.on = null
    for (const w of want?.layers ?? []) {
      const plate = this.plate(w.a)
      let layer = layers.get(plate.key)
      if (!layer) {
        // A street is drawn while you watch. One you walk up to is drawn faster.
        if (!w.draw || !this.feed(plate, dt, films)) continue
        // Nobody scrolled here, so the way to this street is walked while it is drawn.
        const way = still || this.seen || w.draw < 1 ? 0 : -AWAY * .8
        layer = { plate, cover: [0, 0, 1, 1], walked: 0, way, draw: this.seen || still ? w.draw : 0, body: this.seen || still ? w.body : 0, fill: w.colour, tea: 1, seconds: this.stands && w.draw < 1 ? 1 : 2 }
        this.seen = false
        layers.set(plate.key, layer)
      } else if (!this.feed(plate, dt, films)) continue
      gone.delete(plate.key)
      this.on = layer
      layer.draw = still ? w.draw : toward(layer.draw, w.draw, dt / (w.draw > layer.draw ? layer.seconds : .5))
      layer.body = still ? w.body : toward(layer.body, Math.min(w.body, step(.45, .95, layer.draw)), dt / (layer.body < w.body ? .8 : .4))
      layer.fill = still ? w.colour : ease(layer.fill, w.colour, 1.3, dt)
      if (Math.abs(layer.draw - w.draw) + Math.abs(layer.body - w.body) + Math.abs(layer.fill - w.colour) > .004) this.busy = true
      layer.way = still ? 0 : ease(layer.way, 0, 1.7, dt)
      if (layer.way < -.004) this.busy = true
      layer.walked = w.walked + layer.way
      let cover = mixCovers(coverOf(page, plate.picture, w.a.frame), coverOf(page, plate.picture, w.b.frame), w.t)
      if (this.closeness > .001) {
        // Between the words of a narrow page there is only room to lean in. The hair stays where it is, so no title
        // covers a face. Only something that hangs higher pulls the drawing down. The view stops where the painting ends.
        const { size, point, at } = w.b.frame, [x, y] = this.gazed
        const close = coverOf(page, plate.picture, isWide() ? { size: size * 1.38, point: this.gazed, at: [.67, .47] } : { size: size * 1.12, point: [x, Math.min(point[1], y - .12)], at: [.5, at[1]] })
        close[0] = Math.max(isWide() ? -1 : 0, Math.min(1 - close[2], close[0]))
        cover = mixCovers(cover, close, step(0, 1, this.closeness))
      }
      layer.cover = cover
    }
    // What nobody asked for any more is taken off the paper, stroke by stroke.
    for (const key of gone) {
      const layer = layers.get(key)!
      layer.draw = still ? 0 : toward(layer.draw, 0, dt / .7)
      layer.walked = ease(layer.walked, PAST, 2.4, dt)
      layer.body = Math.min(layer.body, step(.35, 1, layer.draw))
      if (layer.draw <= .01 || !this.feed(layer.plate, dt, films)) layers.delete(key)
      else this.busy = true
    }
    if (dt) run(films)
    // Two drawings at most. When somebody rushes through three streets, the faintest one goes at once.
    const order = [...layers.values()].filter(layer => layer.draw > 0).sort((a, b) => (a === this.on ? 9 : a.draw) - (b === this.on ? 9 : b.draw)).slice(-2)
    const { on } = this
    // The neighbours on the walk come on the card while this one is looked at.
    if (on && this.stands && !this.busy) for (const i of [Math.floor(this.along) + 1, Math.ceil(this.along) - 1]) {
      const next = this.stands[i] && this.plate(this.stands[i])
      // The first look at a painting costs a frame. Pay for it while nobody is moving.
      if (next && !next.stamp && next.still && performance.now() > this.livelyUntil) { this.feed(next, 0, new Set()); break }
    }

    const sway = still ? [0, 0] : [Math.sin(this.time * .23) * .3 + Math.sin(this.time * .11 + 1) * .18, Math.cos(this.time * .19) * .26]
    this.camera[0] = still ? 0 : ease(this.camera[0], this.eye[0] + sway[0], 3.2, dt)
    this.camera[1] = still ? 0 : ease(this.camera[1], this.eye[1] * .75 + sway[1], 3.2, dt)
    this.speed = still ? 0 : ease(this.speed, 0, 9, dt)
    const level = voiceLevel()
    this.voice = still ? 0 : ease(this.voice, level, level > this.voice ? 22 : 5, dt)
    if (!order.length) return this.blank()
    document.documentElement.setAttribute('data-street', '')
    this.spell(on ? want!.word : '', want?.at ?? null, dt, still)

    gl.disable(gl.BLEND)
    gl.bindVertexArray(this.quad)
    if (on) this.crayon(on, wide, high, dt)
    const zones = this.blanks(high, dt)
    for (const layer of order) this.paint(layer, zones, wide, high, layer !== order[0], dt)
    gl.bindVertexArray(null)
  }

  private blank() {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clearColor(PAPER[0], PAPER[1], PAPER[2], 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  // Colour on the street always means something: somebody is speaking there, or it
  // is what a sentence is about. What has been learnt stays coloured, see `uFill`.
  private crayon({ plate, cover }: Layer, wide: number, high: number, dt: number) {
    const { gl, colour } = this, narrow = wide > high ? 1 : .6
    const W = Math.ceil(wide / 4), H = Math.ceil(high / 4)
    if (colour.width !== W || colour.height !== H) {
      this.size(colour, W, H, gl.R8, gl.RED, gl.UNSIGNED_BYTE)
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT)
      this.wet = 0
    }
    const lines: number[][] = []
    const put = (at: readonly number[], radius: number, strength: number) => {
      const [x, y, w, h] = cover, a = (at[0] - x) / w * wide / high * 1000, b = (at[1] - y) / h * 1000
      lines.push([a, b, a, b, radius * narrow, strength])
    }
    if (this.voice > .03) put(microphoneLevel() > 0 ? plate.points.near : plate.points.face, 110 + 240 * this.voice, .5 + .5 * Math.min(1, this.voice * 2))
    if (this.closeness > .05) put(this.gazed, 340 * this.closeness, this.closeness)
    if (!lines.length && this.wet <= 0) return
    const { brush } = this.programs
    gl.useProgram(brush)
    gl.bindFramebuffer(gl.FRAMEBUFFER, colour.buffer)
    gl.viewport(0, 0, W, H)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    // Eight bits a point, so it dries in whole steps.
    this.dry += dt ? dt * 255 / 2.1 : 255
    const steps = Math.floor(this.dry)
    if (steps > 0) {
      this.dry -= steps; this.wet -= steps / 255
      gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT)
      this.set(brush, 'uDry', steps / 255)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    if (lines.length) {
      this.wet = 1.05
      gl.blendEquation(gl.MAX)
      this.set(brush, 'uDry', 0); this.set(brush, 'uLines', lines.length); this.set(brush, 'uView', wide, high)
      gl.uniform4fv(this.where(brush, 'uLine[0]'), lines.flatMap(line => line.slice(0, 4)))
      gl.uniform2fv(this.where(brush, 'uWidth[0]'), lines.flatMap(line => line.slice(4)))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.blendEquation(gl.FUNC_ADD)
    gl.disable(gl.BLEND)
  }

  /**
   * Everything marked [data-clear] gets blank paper, wherever it is on the page
   * right now. The margin beside it belongs to it, so nothing is squeezed in there.
   */
  private blanks(high: number, dt: number) {
    const now = performance.now()
    if (now - this.counted > 250) { this.counted = now; this.count() }
    const page = this.canvas.getBoundingClientRect(), k = 1000 / high, out: number[] = [], margin = page.width * .085
    // A finger can move the words a frame or two before the drawing knows. So the
    // paper in front of moving words is blank already.
    const up = Math.max(0, this.speed) * 2.5, down = Math.max(0, -this.speed) * 2.5
    for (const room of this.rooms.values()) {
      const box = room.words.getBoundingClientRect(), { pad, aim } = room
      if (!box.width || !box.height || box.bottom < page.top - 120 || box.top > page.bottom + 120 || box.right < page.left || box.left > page.right) { room.inset = aim; continue }
      // Words that change their length push the drawing away, or let it come back.
      room.inset = dt ? room.inset.map((n, i) => ease(n, aim[i], 6, dt)) : aim
      const [l, t, r, b] = room.inset
      const top = box.top + t - page.top - pad - up
      const [left, right, foot] = room.hem ? [-900, -900, -900] : [box.left + l - page.left - pad, page.right - box.right + r - pad, page.bottom - box.bottom + b - pad - down]
      out.push(
        (left < margin ? -900 : left) * k, (top < 70 ? -900 : top) * k,
        (page.width - (right < margin ? -900 : right)) * k, (page.height - (foot < 70 ? -900 : foot)) * k
      )
      if (out.length === ZONES * 4) break
    }
    return out
  }
  // Every line or block of words has its own room, as large as the words themselves
  // and not as large as their box. So the drawing runs along the ends of the lines.
  private count() {
    const old = this.rooms, high = innerHeight, range = document.createRange()
    this.rooms = new Map()
    // On a narrow page the drawing ends in a straight line where the words of a
    // conversation, or of a page to read, begin.
    let hem = !isWide() && !this.stands
    for (const zone of document.querySelectorAll<HTMLElement>('[data-clear]')) {
      const ends = !zone.closest('header') && (hem || !isWide() && zone.matches('.caption-track, .order-caption'))
      if (!zone.closest('header')) hem = false
      const far = zone.getBoundingClientRect()
      if (!far.width || far.bottom < -high * .4 || far.top > high * 1.4) continue
      const pad = Number(zone.dataset.clear) || 0
      const alone = [...zone.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim()) || zone.matches('button, a, input, header')
      for (const words of alone ? [zone] : [...zone.children] as HTMLElement[]) {
        if (words !== zone && words.dataset.clear) continue
        const box = words.getBoundingClientRect()
        if (!box.width || !box.height) continue
        // Nothing is drawn between the words of the header. It is the margin of the page.
        let l = 1e9, t = 1e9, r = -1e9, b = -1e9
        if (zone.matches('header')) { l = box.left; t = box.top; r = box.right; b = box.bottom }
        const walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
        for (let node: Node | null = walk.currentNode; node; node = walk.nextNode()) {
          const element = node instanceof Element ? node : null
          if (element ? !element.matches(SOLID) : !node.nodeValue?.trim()) continue
          if (!((element ?? node.parentElement) as Element & { checkVisibility?: (o: object) => boolean })?.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) && 'checkVisibility' in Element.prototype) continue
          range.selectNode(node)
          const at = element ? element.getBoundingClientRect() : range.getBoundingClientRect()
          if (!at.width || !at.height) continue
          l = Math.min(l, at.left); t = Math.min(t, at.top); r = Math.max(r, at.right); b = Math.max(b, at.bottom)
        }
        if (r < l) continue
        const aim = [Math.max(0, l - box.left), Math.max(0, t - box.top), Math.max(0, box.right - r), Math.max(0, box.bottom - b)]
        this.rooms.set(words, { words, pad, aim, inset: old.get(words)?.inset ?? aim, hem: ends })
      }
    }
  }

  /** Both drawings are ink on the same sheet, so the second one is simply laid over the first. */
  private paint(layer: Layer, zones: number[], wide: number, high: number, over: boolean, dt: number) {
    const { gl, lay } = this, { ground, page } = this.programs, across = wide / high * 1000, { plate, walked } = layer
    const [x, y, w, h] = layer.cover, { reach = 1, near, face, ahead, glass = [0, 0, 0, 0] } = plate.points
    const W = this.canvas.width, H = this.canvas.height
    const common = (program: WebGLProgram) => {
      this.set(program, 'uCover', x, y, w, h)
      this.set(program, 'uView', wide, high)
      this.set(program, 'uCamera', this.camera[0] * .032 * reach, this.camera[1] * .022 * reach)
      this.set(program, 'uFocus', near[2] * .3 + face[2] * .7)
      this.set(program, 'uWalk', ahead[0], ahead[1], walked)
    }
    if (lay.width !== W + 1 >> 1 || lay.height !== H + 1 >> 1) this.size(lay, W + 1 >> 1, H + 1 >> 1, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT)
    gl.disable(gl.BLEND)
    this.bind(ground, { uMap: plate.map.texture, uColour: this.colour.texture })
    common(ground)
    // A side of the painting that runs off the page needs no margin, once you are there.
    const free = (by: number) => Math.max(0, by) * 6 * step(-.12, 0, walked)
    const rim = [free(x / w * across), free(y / h * 1000), free((1 - x - w) / w * across), free((1 - y - h) / h * 1000)] as const
    this.set(ground, 'uClears', zones.length / 4)
    this.set(ground, 'uColoured', this.wet > 0 && layer === this.on ? 1 : 0)
    if (zones.length) gl.uniform4fv(this.where(ground, 'uClear[0]'), zones)
    gl.bindFramebuffer(gl.FRAMEBUFFER, lay.buffer)
    gl.viewport(0, 0, lay.width, lay.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // The glass needs a hand's width of paper between itself and the words.
    const [l, t, r, b] = [(glass[0] - x) / w * across, (glass[1] - y) / h * 1000, (glass[2] - x) / w * across, (glass[3] - y) / h * 1000]
    let alone = 1
    for (let i = 0; i < zones.length; i += 4) if (l < zones[i + 2] + 45 && r > zones[i] - 45 && t < zones[i + 3] + 45 && b > zones[i + 1] - 45) alone = 0
    layer.tea = dt ? ease(layer.tea, alone, 7, dt) : alone
    this.bind(page, { uPicture: plate.picture.texture, uMap: plate.map.texture, uGround: lay.texture, uWord: this.letters })
    common(page)
    this.set(page, 'uRim', ...rim)
    const { picture } = plate
    this.set(page, 'uAspect', picture.width / picture.height)
    this.set(page, 'uDpr', W / wide)
    this.set(page, 'uGrain', wide > high ? 1000 : 660)
    // The same line from a large film, a small one, or a drawing shown very small.
    this.set(page, 'uFine', Math.max(Math.log2(picture.height / 1512), Math.log2(w * picture.width / W) - .7))
    this.set(page, 'uPaper', PAPER[0], PAPER[1], PAPER[2])
    this.set(page, 'uPen', PEN[0], PEN[1], PEN[2])
    this.set(page, 'uGlass', glass[0] - .012, glass[1] - .012, glass[2] + .012, glass[3] + .012); this.set(page, 'uTea', layer.tea)
    this.set(page, 'uDraw', layer.draw * (1 - this.pale)); this.set(page, 'uBody', layer.body * (1 - this.pale)); this.set(page, 'uFill', layer.fill)
    this.set(page, 'uOver', over ? 1 : 0)
    const seen = walkedTo(face, ahead, walked)
    this.set(page, 'uFace', (seen[0] - x) / w * across, (seen[1] - y) / h * 1000)
    const { word } = this, shown = layer === this.on && word.frame && word.text && word.done > 0 && word.undo < 1
    this.set(page, 'uWordAt', shown ? 1 : 0)
    if (shown) {
      const view = { width: wide, height: high }, [a, b, c, d] = boxForWord(view, coverOf(view, picture, word.frame!), word.ratio, word.frame!.word ?? undefined)
      this.set(page, 'uWordBox', a, b, c, d)
      this.set(page, 'uWordFar', face[2] + .10)
      this.set(page, 'uWordDone', word.done); this.set(page, 'uWordUndo', word.undo)
    }
    if (over) { gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, W, H)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.BLEND)
  }

  /** Write a word stroke by stroke. A new one waits until the old one has been taken away. */
  private spell(wanted: string, frame: Frame | null, dt: number, still: boolean) {
    const { word } = this
    if (word.busy) return
    if (word.text === wanted) {
      if (word.undo > 0) { word.undo = 0; word.done = 0 }
      word.frame = frame
      // On a page that is still being drawn, the street comes first.
      if (word.text) word.done = still ? 1 : Math.min(1, word.done + (this.on && this.on.draw > .5 ? dt / 1.15 : 0))
      return
    }
    if (word.text) {
      word.undo = still ? 1 : Math.min(1, word.undo + dt / .5)
      if (word.undo >= 1) word.text = ''
      else return
    }
    if (!wanted) return
    word.busy = true
    const font = `700 400px "${Object.values(teaSigns).includes(wanted) ? 'Anek Sign' : 'Anek Street'}"`
    void document.fonts.load(font, wanted).then(() => {
      const paper = document.createElement('canvas'), pen = paper.getContext('2d', { alpha: false })!
      pen.font = font
      const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down, actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = pen.measureText(wanted)
      const w = left + right, h = up + down, k = Math.min(2000 / w, 1000 / h)
      paper.width = Math.ceil(w * k) + 48; paper.height = Math.ceil(h * k) + 48
      pen.fillRect(0, 0, paper.width, paper.height)
      pen.font = font; pen.fillStyle = 'white'
      pen.setTransform(k, 0, 0, k, 24, 24)
      pen.fillText(wanted, left, up)
      const { gl } = this
      gl.bindTexture(gl.TEXTURE_2D, this.letters)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper)
      gl.generateMipmap(gl.TEXTURE_2D)
      Object.assign(word, { text: wanted, frame, ratio: paper.width / paper.height, done: 0, undo: 0 })
    }).catch(() => {}).finally(() => { word.busy = false; this.lively(2000); this.redraw() })
  }

  // Send a film frame to the graphics card only when there is a new one, and
  // unpack it into the painting, the cut-out and the depth.
  private feed(plate: Plate, dt: number, films: Set<HTMLVideoElement | null>) {
    const { scene, form } = plate
    const idle = film(scene, 'idle', form), source = ready(idle) ? idle : plate.still
    films.add(idle).add(plate.other)
    if (!source) return plate.stamp !== ''
    const mood = this.feeling?.scene === scene ? moodFor(scene, this.feeling.mood) : 'idle'
    const wanted = mood === 'idle' ? null : film(scene, mood, form)
    // One mood leaves before another one comes.
    if (plate.other !== wanted && plate.mix === 0) { plate.other = wanted; if (wanted) wanted.currentTime = 0 }
    const other = ready(plate.other) ? plate.other : null, aim = other && other === wanted ? 1 : 0
    plate.mix = dt ? ease(plate.mix, aim, 9, dt) : aim
    if (plate.mix < .003 && !aim) plate.mix = 0
    if (plate.mix > .997) plate.mix = 1
    films.add(plate.other)

    const { gl } = this
    const stampOf = (from: Source) => from instanceof HTMLVideoElement ? from.src + from.currentTime : plate.key
    const stamp = [plate.mix < 1 && stampOf(source), plate.mix > 0 && other && stampOf(other), plate.mix].join()
    if (plate.stamp === stamp) return true
    plate.stamp = stamp
    const send = (i: 0 | 1, from: Source) => {
      const mark = stampOf(from)
      if (this.loaded[i] === mark) return
      this.loaded[i] = mark
      gl.bindTexture(gl.TEXTURE_2D, this.films[i])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from)
    }
    const { width, height } = size(source), tall = Math.round(height * 2 / 3)
    if (plate.mix < 1 || !other) send(0, source)
    if (plate.mix > 0 && other) send(1, other)
    if (plate.picture.width !== width || plate.picture.height !== tall) {
      this.size(plate.picture, width, tall, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
      this.size(plate.map, width >> 1, tall >> 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
    }
    const { unpack } = this.programs, whole = plate.mix === 1 && other
    gl.disable(gl.BLEND)
    gl.bindVertexArray(this.quad)
    this.bind(unpack, { uFilm: this.films[whole ? 1 : 0], uNext: this.films[1] })
    this.set(unpack, 'uMix', whole ? 0 : plate.mix)
    for (const [i, onto] of [plate.picture, plate.map].entries()) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, onto.buffer)
      gl.viewport(0, 0, onto.width, onto.height)
      this.set(unpack, 'uSize', onto.width, onto.height)
      this.set(unpack, 'uMaps', i)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, plate.picture.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
    if (plate.still && !(plate.still instanceof HTMLImageElement)) plate.still.close()
    plate.still = null
    return true
  }

  private bind(program: WebGLProgram, textures: Record<string, WebGLTexture>) {
    const { gl } = this
    gl.useProgram(program)
    Object.entries(textures).forEach(([name, texture], i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1i(this.where(program, name), i)
    })
    gl.activeTexture(gl.TEXTURE0)
  }
  private where(program: WebGLProgram, name: string) {
    const known = this.uniforms.get(program)!
    if (!known.has(name)) known.set(name, this.gl.getUniformLocation(program, name))
    return known.get(name)!
  }
  private set(program: WebGLProgram, name: string, ...n: number[]) {
    const at = this.where(program, name)
    if (n.length === 1) this.gl.uniform1f(at, n[0])
    else if (n.length === 2) this.gl.uniform2f(at, n[0], n[1])
    else if (n.length === 3) this.gl.uniform3f(at, n[0], n[1], n[2])
    else this.gl.uniform4f(at, n[0], n[1], n[2], n[3])
  }
  private program(fragment: string) {
    const { gl } = this
    const program = gl.createProgram()!
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, text); gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Lens: ' + gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, 'at')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Lens: ' + gl.getProgramInfoLog(program))
    this.uniforms.set(program, new Map())
    return program
  }
  private texture(mips = false) {
    const { gl } = this
    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }
  private sheet(mips = false): Sheet { return { texture: this.texture(mips), buffer: this.gl.createFramebuffer()!, width: 0, height: 0 } }
  private size(sheet: Sheet, width: number, height: number, inside: number, format: number, type: number) {
    const { gl } = this
    sheet.width = width; sheet.height = height
    gl.bindTexture(gl.TEXTURE_2D, sheet.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, inside, width, height, 0, format, type, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet.texture, 0)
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
