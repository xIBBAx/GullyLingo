import assert from 'node:assert/strict'
import test from 'node:test'
import { localTake, TAKE_LIMIT_SECONDS } from '../src/local-take.js'

// Consent, the encoder's last chunk and its stop event arrive independently.
// Keep them under test control, including callbacks queued before cancellation.
function rehearsal() {
  const events = [], requests = [], streams = [], recorders = [], revoked = []
  const timers = new Map(), urls = new Map()
  let nextTimer = 0, nextUrl = 0, now = 0
  const device = {
    background: false,
    hidden: () => device.background,
    request(audio) {
      return new Promise((resolve, reject) => {
        requests.push({
          audio,
          grant() {
            const tracks = [0, 1].map(() => ({
              readyState: 'live', stops: 0,
              stop() { this.stops++; this.readyState = 'ended' }
            }))
            const stream = { getTracks: () => tracks }
            streams.push(stream)
            resolve(stream)
            return stream
          },
          reject
        })
      })
    },
    recorder(stream) {
      const media = {
        stream, mimeType: 'audio/webm', state: 'inactive', stops: 0,
        start() { this.state = 'recording' },
        stop() { this.stops++; this.state = 'inactive' },
        chunk(text) { this.ondataavailable?.({ data: new Blob([text], { type: 'audio/ogg' }) }) },
        end() { this.state = 'inactive'; this.onstop?.() }
      }
      recorders.push(media)
      return media
    },
    url(blob) {
      const url = 'blob:rehearsal-' + ++nextUrl
      urls.set(url, blob)
      return url
    },
    revoke(url) { revoked.push(url); urls.delete(url) },
    later(fn, ms) {
      const id = nextTimer++
      timers.set(id, { fn, ms, due: now + ms })
      return id
    },
    clear(id) { timers.delete(id) }
  }
  const take = localTake(event => events.push(event), device)
  const last = () => events.at(-1)
  function advance(ms) {
    const end = now + ms
    while (timers.size) {
      const [id, timer] = [...timers].sort((a, b) => a[1].due - b[1].due)[0]
      if (timer.due > end) break
      now = timer.due
      timers.delete(id)
      timer.fn()
    }
    now = end
  }
  async function record() {
    const ready = take.start()
    requests.at(-1).grant()
    await ready
    assert.equal(last().state, 'recording')
    return recorders.at(-1)
  }
  function released() {
    assert.equal(timers.size, 0)
    for (const stream of streams) assertStopped(stream)
    for (const media of recorders) {
      assert.equal(media.ondataavailable, null)
      assert.equal(media.onstop, null)
      assert.equal(media.onerror, null)
    }
  }
  return { take, device, events, requests, recorders, timers, urls, revoked, last, record, released, advance }
}

function assertStopped(stream) {
  for (const track of stream.getTracks()) {
    assert.equal(track.readyState, 'ended')
    assert.equal(track.stops, 1)
  }
}

test('a disconnected microphone cannot turn a partial recording into a completed reply', async () => {
  const r = rehearsal()
  const media = await r.record()
  media.chunk('only the beginning')
  media.stream.active = false
  media.end()
  assert.match(r.last().message, /microphone stopped early/)
  assert.equal(r.last().state, 'idle')
  assert.equal(r.take.blob(), null)
  assert.equal(r.urls.size, 0)
  r.released()
})

test('one request and one stop capture only nonempty chunks, including the final asynchronous chunk', async () => {
  const r = rehearsal()
  const ready = r.take.start()
  r.take.start()
  assert.equal(r.requests.length, 1)
  assert.equal(r.requests[0].audio, true)
  assert.equal(r.timers.size, 0)
  const stream = r.requests[0].grant()
  await ready
  r.take.start()
  const media = r.recorders[0]
  media.chunk('')
  media.chunk('first')
  r.take.finish()
  r.take.finish()
  r.take.start()
  assert.equal(r.requests.length, 1)
  assert.equal(media.stops, 1)
  assertStopped(stream)
  assert.equal(r.urls.size, 0)
  media.chunk(' last')
  media.end()
  assert.deepEqual(r.events.map(e => e.state), ['requesting', 'recording', 'finishing', 'idle'])
  const blob = r.urls.get(r.last().url)
  assert.strictEqual(r.take.blob(), blob)
  assert.equal(blob.type, 'audio/webm')
  assert.equal(await blob.text(), 'first last')
  r.released()
})

test('only a complete recording is available for local playback and discarding releases it', async () => {
  const r = rehearsal()
  const first = await r.record()
  first.chunk('first reply')
  assert.equal(r.take.blob(), null)
  first.end()
  assert.equal(await r.take.blob().text(), 'first reply')
  const next = await r.record()
  next.chunk('second reply')
  next.end()
  assert.equal(await r.take.blob().text(), 'second reply')
  assert.equal(r.urls.size, 1)
  r.take.discard()
  assert.equal(r.take.blob(), null)
  assert.equal(r.urls.size, 0)
  r.released()
})

test('timed replies can request a steady input level without changing the ordinary recorder', async () => {
  const r = rehearsal()
  const ready = r.take.start({ autoGainControl: false })
  assert.deepEqual(r.requests[0].audio, { autoGainControl: false })
  r.take.cancel()
  r.requests[0].grant()
  await ready
  r.released()
})

test('a late grant or denial cannot take over a newer recording', async () => {
  const r = rehearsal()
  const first = r.take.start()
  r.take.cancel()
  const second = r.take.start()
  r.take.cancel()
  const media = await r.record()
  const before = r.events.length
  const stale = r.requests[0].grant()
  r.requests[1].reject(new DOMException('Denied', 'NotAllowedError'))
  await Promise.all([first, second])
  assertStopped(stale)
  assert.equal(r.recorders.length, 1)
  assert.equal(r.events.length, before)
  assert.equal(media.state, 'recording')
  for (const track of media.stream.getTracks()) assert.equal(track.readyState, 'live')
  r.take.cancel()
  r.released()
})

test('a hidden document cannot request, start after permission, or save a pending take', async () => {
  const r = rehearsal()
  r.device.background = true
  await r.take.start()
  assert.equal(r.requests.length, 0)
  r.device.background = false
  const pending = r.take.start()
  r.device.background = true
  r.requests[0].grant()
  await pending
  assert.equal(r.recorders.length, 0)
  assert.equal(r.last().state, 'idle')
  r.released()
  r.device.background = false
  const media = await r.record()
  media.chunk('private')
  r.take.finish()
  r.device.background = true
  media.end()
  assert.equal(r.last().state, 'idle')
  assert.equal(r.urls.size, 0)
  r.released()
})

test('the eight-second timer stops capture and the encoder can still deliver a final chunk', async () => {
  const r = rehearsal()
  const media = await r.record()
  assert.equal(TAKE_LIMIT_SECONDS, 8)
  assert.equal(r.timers.size, 1)
  const [timer] = r.timers.values()
  assert.equal(timer.ms, 8000)
  r.advance(7999)
  assert.equal(media.state, 'recording')
  r.advance(1)
  assert.equal(r.last().state, 'finishing')
  assertStopped(media.stream)
  media.mimeType = ''
  media.chunk('tail')
  media.end()
  assert.equal(r.urls.get(r.last().url).type, 'audio/ogg')
  assert.equal(media.stops, 1)
  r.released()
})

test('a stalled encoder times out three seconds after an early stop and a late result cannot overwrite a retry', async () => {
  const r = rehearsal()
  const old = await r.record()
  old.chunk('unfinished')
  const { onstop, onerror } = old
  r.advance(7000)
  r.take.finish()
  assertStopped(old.stream)
  assert.deepEqual([...r.timers.values()].map(t => t.ms), [3000])
  r.advance(2999)
  assert.equal(r.last().state, 'finishing')
  r.advance(1)
  assert.equal(r.last().state, 'idle')
  assert.match(r.last().message, /did not finish/i)
  assert.equal(r.urls.size, 0)
  r.released()
  const fresh = await r.record()
  onstop()
  onerror()
  assert.equal(r.last().state, 'recording')
  fresh.chunk('retry')
  fresh.end()
  assert.equal(await r.urls.get(r.last().url).text(), 'retry')
  assert.equal(r.urls.size, 1)
  r.released()
})

test('canceling on hide or audio interruption drops an unfinished take without losing the prior clip', async () => {
  const r = rehearsal()
  const first = await r.record()
  first.chunk('keep')
  first.end()
  const saved = r.last().url
  for (const stage of ['recording', 'finishing']) {
    const media = await r.record()
    media.chunk('interrupted')
    const lateStop = media.onstop
    if (stage === 'finishing') r.take.finish()
    r.device.background = true
    r.take.cancel()
    r.device.background = false
    lateStop()
    r.advance(12000)
    assert.deepEqual(r.last(), { state: 'idle', url: saved, message: '' })
    assert.deepEqual(r.revoked, [])
    assert.equal(r.urls.size, 1)
    r.released()
  }
})

test('cancel detaches handlers and queued callbacks cannot contaminate another attempt', async () => {
  const r = rehearsal()
  const old = await r.record()
  old.chunk('discard')
  const { ondataavailable, onstop, onerror } = old
  const [{ fn: timeout }] = r.timers.values()
  r.take.cancel()
  r.take.cancel()
  assert.equal(old.stops, 1)
  assert.equal(r.urls.size, 0)
  r.released()
  const fresh = await r.record()
  const before = r.events.length
  timeout()
  ondataavailable({ data: new Blob(['stale']) })
  onerror()
  onstop()
  assert.equal(r.events.length, before)
  assert.equal(fresh.stops, 0)
  fresh.chunk('current')
  fresh.end()
  assert.equal(r.urls.size, 1)
  assert.equal(await r.urls.get(r.last().url).text(), 'current')
  r.released()
})

test('permission errors release the request and never expose device error details', async () => {
  for (const [name, message] of [['NotAllowedError', /blocked/i], ['NotFoundError', /no microphone/i]]) {
    const r = rehearsal()
    const pending = r.take.start()
    r.requests[0].reject(new DOMException('private device label', name))
    await pending
    assert.equal(r.last().state, 'idle')
    assert.match(r.last().message, message)
    assert.doesNotMatch(r.last().message, /private device label/)
    assert.equal(r.recorders.length, 0)
    await r.record()
    r.take.cancel()
    r.released()
  }
})

test('failed recordings release all tracks and keep the previous playable take until a replacement succeeds', async () => {
  const r = rehearsal()
  const first = await r.record()
  first.chunk('original')
  first.end()
  const saved = r.last().url
  for (const failure of ['cancel', 'empty', 'error', 'stop', 'url']) {
    const media = await r.record()
    assert.equal(r.last().url, saved)
    media.chunk(failure === 'empty' ? '' : 'unusable')
    const makeUrl = r.device.url
    if (failure === 'url') r.device.url = () => { throw Error('URL unavailable') }
    if (failure === 'stop') media.stop = () => { throw Error('Encoder failed') }
    if (failure === 'cancel') r.take.cancel()
    else if (failure === 'error') media.onerror()
    else { r.take.finish(); media.end() }
    r.device.url = makeUrl
    assert.equal(r.last().state, 'idle')
    if (failure !== 'cancel') assert.ok(r.last().message)
    assert.equal(r.last().url, saved)
    assert.deepEqual(r.revoked, [])
    assert.equal(await r.urls.get(saved).text(), 'original')
    r.released()
  }
  const next = await r.record()
  next.chunk('replacement')
  next.end()
  const replacement = r.last().url
  assert.notEqual(saved, replacement)
  assert.deepEqual(r.revoked, [saved])
  assert.equal(r.urls.size, 1)
  assert.equal(await r.urls.get(replacement).text(), 'replacement')
  r.take.discard()
  r.take.dispose()
  assert.deepEqual(r.revoked, [saved, replacement])
  assert.equal(r.urls.size, 0)
  assert.deepEqual(r.last(), { state: 'idle', url: '', message: '' })
  r.released()
})

test('a recorder constructor or startup error releases the already granted microphone', async () => {
  for (const phase of ['constructor', 'start']) {
    const r = rehearsal()
    const recorder = r.device.recorder
    const error = () => { throw Error('Unsupported encoder') }
    r.device.recorder = phase === 'constructor' ? error : stream => Object.assign(recorder(stream), { start: error })
    const pending = r.take.start()
    r.requests[0].grant()
    await pending
    assert.equal(r.last().state, 'idle')
    assert.ok(r.last().message)
    assert.equal(r.urls.size, 0)
    r.released()
  }
})

test('disposing mid-request or mid-encode revokes the prior take once with no later notification', async () => {
  for (const stage of ['requesting', 'recording', 'finishing']) {
    const r = rehearsal()
    const first = await r.record()
    first.chunk('first')
    first.end()
    const url = r.last().url
    const pending = r.take.start()
    let lateStop
    if (stage !== 'requesting') {
      r.requests[1].grant()
      await pending
      const media = r.recorders[1]
      media.chunk('unsaved')
      lateStop = media.onstop
      if (stage === 'finishing') r.take.finish()
    }
    const before = r.events.length
    r.take.dispose()
    r.take.dispose()
    if (stage === 'requesting') r.requests[1].grant()
    await pending
    lateStop?.()
    assert.equal(r.events.length, before)
    assert.deepEqual(r.revoked, [url])
    assert.equal(r.urls.size, 0)
    r.released()
  }
})
