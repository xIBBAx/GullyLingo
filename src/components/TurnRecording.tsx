import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { localTake, TAKE_LIMIT_SECONDS } from '../local-take.js'
import { prepareReply } from '../private-reply.js'
import type { StopWatch } from './useStudyPlayback'

type Take = { state: 'idle' | 'requesting' | 'recording' | 'finishing'; message: string; url: string }
type Reply = Extract<ReturnType<typeof prepareReply>, { ok: true }>
interface Props {
  stop: () => void
  watch: StopWatch
  onExit: () => void
  children: (bytes: ArrayBuffer) => ReactNode
}

const retry = {
  quiet: 'Too little sound to place the reply. Speak a little closer to the microphone.',
  clipped: 'The recording is too loud. Try moving back from the microphone.',
  overload: 'The recording is too loud. Try moving back from the microphone.',
  cancellation: 'The two microphone channels cancel each other out. Try another microphone.',
  edge: 'Leave a short pause before and after your reply.',
  uncertain: 'I couldn’t find a clear start. Try again in a quieter spot.',
  duration: 'Try one short sentence with a pause on either side.',
  format: 'This browser couldn’t read the recording. You can still use the example.'
}

// Decode locally at the lesson rate. No request to the coach, even online.
async function decode(blob: Blob, signal: AbortSignal) {
  const source = await blob.arrayBuffer()
  signal.throwIfAborted()
  const decoded = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(source)
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i))
  try {
    signal.throwIfAborted()
    return prepareReply(channels, decoded.sampleRate)
  } finally {
    for (const channel of channels) channel.fill(0)
  }
}

export function TurnRecording({ stop, watch, onExit, children }: Props) {
  const [take, setTake] = useState<Take>({ state: 'idle', message: '', url: '' })
  const [reply, setReply] = useState<Reply | null>(null)
  const [error, setError] = useState('')
  const capture = useMemo(() => localTake(setTake), [])
  const detach = useRef<(() => void) | null>(null)
  const clearReply = useRef<(() => void) | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const record = useRef<HTMLButtonElement>(null)
  const preparing = !!take.url && !reply && !error

  useLayoutEffect(() => {
    record.current?.focus({ preventScroll: true })
    const panel = box.current
    const target = panel && panel.offsetHeight < innerHeight * .8 ? panel : record.current
    target?.scrollIntoView({ block: 'nearest' })
    let restoreFocus = false
    let frame = 0
    const erase = () => {
      const replay = panel?.querySelector('.order-choices')
      if (replay?.contains(document.activeElement)) restoreFocus = true
      if (replay || clearReply.current) setError('Your recording was cleared when you left the page.')
      stop()
      detach.current?.()
      // A background tab can freeze before React commits the state change.
      clearReply.current?.()
      capture.discard()
      setReply(null)
    }
    const hide = () => {
      if (document.hidden) return erase()
      if (restoreFocus) {
        restoreFocus = false
        frame = requestAnimationFrame(() => {
          if (!document.hidden && document.activeElement === document.body) record.current?.focus()
        })
      }
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', erase)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', erase)
      cancelAnimationFrame(frame)
      detach.current?.()
      capture.dispose()
    }
  }, [capture, stop])

  useLayoutEffect(() => {
    if (take.state !== 'idle') return
    detach.current?.()
    const blob = capture.blob()
    if (!take.url || !blob) return
    const pending = new AbortController()
    let prepared: Reply | undefined
    void decode(blob, pending.signal).then(result => {
      if (pending.signal.aborted || document.hidden) {
        if (result.ok) result.dispose()
        return
      }
      capture.dispose()
      if (!result.ok) return setError(retry[result.reason])
      prepared = result
      setReply(result)
    }).catch(() => {
      if (pending.signal.aborted) return
      capture.dispose()
      setError(retry.format)
    })
    const clear = () => {
      pending.abort()
      prepared?.dispose()
      prepared = undefined
      clearReply.current = null
    }
    clearReply.current = clear
    return clear
  }, [capture, take])

  useLayoutEffect(() => {
    if (reply && document.activeElement === record.current) {
      const play = box.current?.querySelector<HTMLButtonElement>('.order-choices button')
      play?.focus({ preventScroll: true })
      const panel = box.current
      const target = panel && panel.offsetHeight < innerHeight * .7 ? panel : play
      target?.scrollIntoView({ block: 'nearest' })
    }
    if (error || take.message && !take.url) box.current?.querySelector('[role="status"]')?.scrollIntoView({ block: 'nearest' })
  }, [reply, error, take])

  function toggle() {
    if (take.state === 'recording') return capture.finish()
    if (take.state !== 'idle' || preparing) {
      clearReply.current?.()
      return capture.discard()
    }
    stop()
    clearReply.current?.()
    setReply(null)
    setError('')
    capture.discard()
    detach.current = watch(capture.cancel)
    // Preserve the relative level of the speaker and the driver. Browsers
    // without this optional constraint still get the same decoded-sample checks.
    void capture.start({ autoGainControl: false })
  }

  const message = error || (reply ? 'Both timings use your recording. Listen for the price.'
    : preparing || take.state === 'finishing' ? 'Preparing your reply…'
      : take.state === 'requesting' ? 'Waiting for microphone permission…'
        : take.state === 'recording' ? 'Recording. Say your line, then stop.'
          : take.message || 'Pause briefly before and after speaking. The first clear sound sets the start of your reply.')

  return (
    <div className="turn-recording" ref={box}>
      <p id="turnPrivacy">Up to {TAKE_LIMIT_SECONDS} seconds on this device. Nothing is uploaded. Leaving or hiding the page clears your recording.</p>
      <p id="turnAdvice" role="status" aria-atomic="true">{message}</p>
      {reply && children(reply.bytes)}
      <div className="order-actions">
        <button type="button" ref={record} className="order-text-button" onClick={toggle} aria-describedby="turnPrivacy turnAdvice">
          {take.state === 'recording' ? 'Stop recording' : take.state !== 'idle' || preparing ? 'Cancel recording'
            : reply ? 'Record again' : 'Record my reply'}
        </button>
        <button type="button" className="order-text-button" onClick={onExit}>
          {reply ? 'Erase and use example' : 'Use example'}
        </button>
      </div>
    </div>
  )
}
