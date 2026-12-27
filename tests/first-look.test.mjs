import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const read = file => readFileSync(new URL('../first-look/' + file, import.meta.url), 'utf8')
const html = read('index.html')
const script = new Script(read('first-look.js'), { filename: 'first-look.js' })
const origin = 'https://example.invalid'
const settle = () => new Promise(resolve => setImmediate(resolve))
const noop = () => {}

// Run the actual entry point in a fresh page with no native devices or network.
function page(t, fault) {
  const calls = []
  const violations = []
  const forbidden = () => { violations.push('external I/O') }
  const storage = new Proxy({ setItem: forbidden, open: forbidden }, {
    set() { forbidden(); return true }
  })
  const window = Object.assign(new EventTarget(), { isSecureContext: true })
  window.top = window
  const elements = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [
    id, Object.assign(new EventTarget(), {
      focus: noop, load: noop, removeAttribute(key) { delete this[key] }
    })
  ]))
  const { setup, consent, surface } = elements
  surface.append = frame => { calls.push('embed'); surface.frame = frame }
  surface.replaceChildren = () => { delete surface.frame }
  const document = Object.assign(new EventTarget(), {
    getElementById: id => elements[id], createElement: tag => ({ tag })
  })

  let handle
  const track = Object.assign(new EventTarget(), {
    readyState: 'live',
    getSettings: () => ({ displaySurface: fault === 'window' ? 'window' : 'browser' }),
    getCaptureHandle: () => ({
      origin: fault === 'origin' ? 'https://other.invalid' : origin,
      handle: fault === 'tab' ? 'wrong' : handle
    }),
    async cropTo(target) {
      calls.push(target === surface ? 'crop' : 'wrong element')
      if (fault === 'crop') throw new Error('crop rejected')
      if (fault === 'changed') handle = 'another tab'
    },
    stop() { this.readyState = 'ended' }
  })
  const devices = {
    setCaptureHandleConfig(config) {
      handle = config.handle
      if (handle) calls.push('arm')
      if (handle && (!config.exposeOrigin || config.permittedOrigins?.join() !== origin)) {
        violations.push('handle exposed outside this origin')
      }
    },
    async getDisplayMedia(options) {
      calls.push('request')
      if (options.audio !== false || !consent.checked || !handle) violations.push('unsafe request')
      return { getTracks: () => [track], getVideoTracks: () => [track] }
    }
  }
  class Recorder {
    static isTypeSupported() { return true }
    start() { this.state = 'recording'; calls.push('record') }
    stop() {
      this.state = 'inactive'
      calls.push('stop')
      queueMicrotask(() => {
        this.ondataavailable({ data: new Blob(['inert test bytes']) })
        this.onstop()
      })
    }
  }
  const urls = new Set()
  script.runInNewContext({
    window, document, location: { origin }, crypto: { randomUUID: () => 'current tab' },
    navigator: { mediaDevices: devices, sendBeacon: forbidden }, fetch: forbidden,
    localStorage: storage, sessionStorage: storage, indexedDB: storage, caches: storage,
    MediaRecorder: Recorder, CropTarget: { fromElement: async node => node }, Blob, AbortController,
    URL: {
      createObjectURL() {
        calls.push('preview')
        urls.add('blob:fixture')
        return 'blob:fixture'
      },
      revokeObjectURL: url => urls.delete(url)
    },
    performance: { now: () => 0 }, setInterval: noop, setTimeout: noop, clearInterval: noop, clearTimeout: noop
  })
  async function submit() {
    setup.dispatchEvent(new Event('submit', { cancelable: true }))
    await settle()
  }
  function released() {
    assert.equal(track.readyState, 'ended')
    assert.equal(handle, undefined)
    assert.equal(surface.frame, undefined)
  }
  t.after(() => {
    assert.deepEqual(violations, [])
    assert.equal(urls.size, 0)
    assert.equal(consent.checked, false)
  })
  return { elements, document, window, track, calls, submit, released }
}

test('an unchecked submission cannot expose the tab or request capture', async t => {
  const p = page(t)
  assert.equal(p.elements.consent.checked, false)
  await p.submit()
  assert.deepEqual(p.calls, [])
  assert.match(html, /connect-src 'none'/)
  assert.match(html, /form-action 'none'/)
})

for (const fault of ['window', 'tab', 'origin', 'crop', 'changed']) {
  test('rejects unsafe capture before recording or embedding the app (' + fault + ')', async t => {
    const p = page(t, fault)
    p.elements.consent.checked = true
    await p.submit()
    const expected = ['arm', 'request']
    if (fault === 'crop' || fault === 'changed') expected.push('crop')
    assert.deepEqual(p.calls, expected)
    p.released()
  })
}

for (const action of ['stop', 'ended', 'pagehide', 'hidden', 'capturehandlechange']) {
  test('releases access on ' + action, async t => {
    const p = page(t)
    const { consent, stop, surface, preview, download, discard } = p.elements
    consent.checked = true
    await p.submit()
    assert.deepEqual(p.calls, ['arm', 'request', 'crop', 'record', 'embed'])
    assert.equal(surface.frame.tag, 'iframe')
    for (const feature of ['camera', 'microphone', 'display-capture']) {
      assert.ok(surface.frame.allow.includes(feature + " 'none'"))
    }
    if (action === 'stop') stop.dispatchEvent(new Event('click'))
    else if (action === 'pagehide') p.window.dispatchEvent(new Event(action))
    else if (action === 'hidden') {
      p.document.hidden = true
      p.document.dispatchEvent(new Event('visibilitychange'))
    } else p.track.dispatchEvent(new Event(action))
    p.released() // Tracks and app access end before the recorder delivers its last chunk.
    await settle()
    assert.ok(p.calls.includes('stop'))
    if (action === 'stop' || action === 'ended') {
      assert.equal(preview.src, 'blob:fixture')
      assert.equal(download.href, preview.src)
      if (action === 'ended') p.window.dispatchEvent(new Event('pagehide'))
      else discard.dispatchEvent(new Event('click'))
      assert.equal(download.href, undefined)
      assert.equal(preview.src, undefined)
    } else assert.ok(!p.calls.includes('preview'))
  })
}
