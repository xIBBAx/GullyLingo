// One short rehearsal, held in memory. No persistence, network or automatic
// microphone restart. A late permission grant belongs to the request that
// opened it, even if another recording has since been requested.
export const TAKE_LIMIT_SECONDS = 8

function browserCapture() {
  return {
    request: audio => navigator.mediaDevices.getUserMedia({ audio }),
    recorder: stream => new MediaRecorder(stream),
    url: blob => URL.createObjectURL(blob),
    revoke: url => URL.revokeObjectURL(url),
    later: (fn, ms) => setTimeout(fn, ms),
    clear: timer => clearTimeout(timer),
    hidden: () => document.hidden
  }
}

export function localTake(notify, device = browserCapture()) {
  let active
  let saved = ''
  let source = null

  function closeStream(session) {
    const stream = session.stream
    session.stream = undefined
    stream?.getTracks().forEach(track => track.stop())
  }

  function release(session) {
    if (session.timer !== undefined) device.clear(session.timer)
    const media = session.media
    if (media) {
      media.ondataavailable = media.onstop = media.onerror = null
      if (media.state !== 'inactive') {
        try { media.stop() } catch { /* Stop the device even if the encoder failed. */ }
      }
    }
    closeStream(session)
  }

  function publish(state, message = '') {
    notify({ state, message, url: saved })
  }

  function cancel() {
    const session = active
    if (!session) return
    active = undefined
    release(session)
    publish('idle')
  }

  function dispose() {
    const session = active
    active = undefined
    if (session) release(session)
    if (saved) device.revoke(saved)
    saved = ''
    source = null
  }

  function discard() {
    dispose()
    publish('idle')
  }

  function fail(session, message) {
    if (active !== session) return
    active = undefined
    release(session)
    publish('idle', message)
  }

  function finish() {
    const session = active
    if (!session?.media || session.ending) return
    session.ending = true
    publish('finishing')
    try {
      device.clear(session.timer)
      session.timer = device.later(() => {
        fail(session, 'The recording did not finish. Record again or listen to the example.')
      }, 3000)
      session.media.stop()
      closeStream(session)
    } catch {
      fail(session, 'The microphone stopped early. Record again or use the example.')
    }
  }

  /** @param {boolean | MediaTrackConstraints} [audio] */
  async function start(audio = true) {
    if (active || device.hidden()) return
    const session = {}
    active = session
    publish('requesting')
    try {
      const stream = await device.request(audio)
      session.stream = stream
      if (active !== session || device.hidden()) {
        if (active === session) cancel()
        else release(session)
        return
      }
      const parts = []
      const media = device.recorder(stream)
      session.media = media
      media.ondataavailable = e => {
        if (active === session && e.data.size > 0) parts.push(e.data)
      }
      media.onerror = () => fail(session, 'The recording failed. Try again or play the example.')
      media.onstop = () => {
        if (active !== session) return
        if (device.hidden()) return cancel()
        if (!session.ending && stream.active === false) {
          return fail(session, 'The microphone stopped early. Record again or use the example.')
        }
        if (!parts.length) return fail(session, 'No audio was captured. Try recording once more.')
        try {
          const blob = new Blob(parts, { type: media.mimeType || parts[0].type })
          const url = device.url(blob)
          if (saved) device.revoke(saved)
          saved = url
          source = blob
        } catch {
          fail(session, 'This browser could not play back the recording. You can still use the example.')
          return
        }
        active = undefined
        release(session)
        publish('idle', 'Your line is ready to hear in the exchange.')
      }
      media.start()
      session.timer = device.later(() => { if (active === session) finish() }, TAKE_LIMIT_SECONDS * 1000)
      publish('recording')
    } catch (error) {
      fail(session, error?.name === 'NotAllowedError'
        ? 'The microphone is blocked. You can still hear the example.'
        : 'No microphone is available. You can still hear the example.')
    }
  }

  // A local mixer can decode the same object without fetching a blob URL.
  // Never put the recording itself in the status events.
  return { start, finish, cancel, discard, dispose, blob: () => source }
}
