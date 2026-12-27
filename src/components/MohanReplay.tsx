import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { localTake, TAKE_LIMIT_SECONDS } from '../local-take.js'

export type ExchangeLine = {
  key: string; role: string; text: string; roman: string; english: string
}
export const recordingSupport = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

export interface RehearsalAudio {
  play: (url: string, preserve?: boolean, onError?: (message: string) => void, after?: () => void) => void
  stop: () => void
  watch: (listener: () => void) => () => void
}

type Take = { state: 'idle' | 'requesting' | 'recording' | 'finishing'; message: string; url: string }
type Part = 'example' | 'mine'
type Playback = { part: Part; index: number }

type ReplayProps = RehearsalAudio & {
  lines: readonly ExchangeLine[]
  lastHint: string
}

export function MohanReplay({ play, stop, watch, lines, lastHint }: ReplayProps) {
  const [take, setTake] = useState<Take>({ state: 'idle', message: '', url: '' })
  const [current, setCurrent] = useState<Playback | null>(null)
  const [status, setStatus] = useState('')
  const capture = useMemo(() => localTake(setTake), [])
  const controls = useRef<HTMLDivElement>(null)
  const recordControl = useRef<HTMLButtonElement>(null)
  const messageControl = useRef<HTMLParagraphElement>(null)
  const playbackFailed = useRef(false)
  const previousTake = useRef('')
  const detach = useRef<(() => void) | null>(null)
  const active = take.state !== 'idle'
  const checkBill = lines.at(-1)?.key === 'check-bill'
  const partIndex = checkBill ? lines.length - 1 : 1
  const voice = lines[current?.index ?? partIndex]
  const isMine = current?.part === 'mine' && current.index === partIndex
  const speaker = (row: ExchangeLine) => row.key === 'check-bill' ? 'Suggested reply' : row.role === 'user' ? 'Customer' : 'Mohan'
  const playing = (who: string, index: number) => 'Playing · ' + who + ' · ' + (index + 1) + ' of ' + lines.length

  useLayoutEffect(() => {
    // A hidden page must not keep a recording or resume it on return.
    const leave = () => {
      stop()
      detach.current?.()
      capture.discard()
      setCurrent(null)
      setStatus('')
    }
    const erase = () => { if (document.hidden) leave() }
    document.addEventListener('visibilitychange', erase)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', erase)
      window.removeEventListener('pagehide', leave)
      detach.current?.()
      capture.dispose()
    }
  }, [capture, stop])

  useLayoutEffect(() => {
    if (take.state !== 'idle') return
    const fresh = take.url && take.url !== previousTake.current
    previousTake.current = take.url
    if (fresh && document.activeElement === recordControl.current) {
      const replay = controls.current?.querySelector<HTMLButtonElement>('[data-my-line]')
      replay?.focus({ preventScroll: true })
      replay?.scrollIntoView({ block: 'nearest' })
    }
  }, [take])

  // play() replaces the shared player. It advances only on a natural end.
  // A second player, a changed scene or a direct stop clears its end callback.
  function playPart(part: Part, index: number) {
    if (document.hidden) return
    const row = lines[index]
    const mine = part === 'mine' && index === partIndex
    const src = mine ? take.url : './practice/chai-' + row.key + '.wav'
    if (!src) return
    setStatus('')
    playbackFailed.current = false
    play(src, row.role === 'user', reason => {
      playbackFailed.current = true
      setStatus(mine ? 'This browser could not play your line. Try recording again.' : reason)
    }, () => {
      if (index + 1 < lines.length) playPart(part, index + 1)
      else setStatus(part === 'example' ? lastHint : checkBill
        ? 'You heard your question after Mohan’s quote.'
        : 'You heard your line between Mohan’s question and his answer.')
    })
    setCurrent({ part, index })
    detach.current = watch(() => setCurrent(null))
  }

  function toggle(part: Part) {
    if (current?.part === part) {
      stop()
      setStatus('Playback stopped.')
    } else {
      playPart(part, 0)
    }
  }

  function record() {
    if (take.state === 'recording') {
      capture.finish()
    } else if (active) {
      capture.cancel()
    } else {
      stop()
      setStatus('')
      detach.current = watch(capture.cancel)
      void capture.start()
    }
  }

  const message = {
    requesting: 'Allow the microphone to record your line on this device.',
    recording: 'Recording your line. Stop when you finish.',
    finishing: 'Preparing your recording.',
    idle: status || take.message
  }[take.state]

  useLayoutEffect(() => {
    if (!playbackFailed.current || current || !message) return
    playbackFailed.current = false
    // Keep the retry guidance visible on small screens without pulling a
    // reader back if they have already moved away from the playback buttons.
    const buttons = controls.current?.querySelector('.replay-listening .replay-options')?.getBoundingClientRect()
    if (buttons && buttons.bottom > 0 && buttons.top < window.innerHeight) {
      messageControl.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [current, message])

  return (
    <div ref={controls} className="mohan-replay" aria-labelledby="replayHeading" role="group">
      <h2 id="replayHeading">{checkBill ? 'Ask Mohan to check' : 'Take the customer’s part'}</h2>
      <div className="replay-listening">
        <div className="replay-options" data-ready={Boolean(take.url)}>
          <button type="button" className="btn-primary-arch" disabled={active} onClick={() => toggle('example')}>
            <span aria-hidden={current?.part === 'example'}>Play the exchange</span>
            <span aria-hidden={current?.part !== 'example'}>Stop example</span>
          </button>
          {take.url && <button type="button" data-my-line className="btn-primary-arch" disabled={active} onClick={() => toggle('mine')}>
            <span aria-hidden={current?.part === 'mine'}>Play with my voice</span>
            <span aria-hidden={current?.part !== 'mine'}>Stop my replay</span>
          </button>}
        </div>
        <div className="cue-space">
          {/* Reserve the tallest line at this width. Stop stays under a finger when
              a longer reply starts or personal audio replaces the example. */}
          <div className="cue-measure" aria-hidden="true">
            {lines.map((row, index) => <div key={row.key}>
              <strong>{playing(speaker(row), index)}</strong>
              <p lang="hi">{row.text}</p>
              <p lang="hi-Latn">{row.roman}</p>
              <p>{row.english}</p>
            </div>)}
          </div>
          <div className="replay-cue" aria-live="polite" aria-atomic="true">
            <strong>{current
              ? playing(isMine ? 'You' : speaker(voice), current.index)
              : checkBill ? 'Your line · Suggested reply' : 'Your line'}</strong>
            {isMine ? <p>Your recording is playing.</p> : <>
              <p lang="hi">{voice.text}</p>
              <p lang="hi-Latn">{voice.roman}</p>
              <p>{voice.english}</p>
            </>}
          </div>
        </div>
      </div>
      {recordingSupport() ? (
        <div className="record-controls">
          <p id="takePrivacy">Record up to {TAKE_LIMIT_SECONDS} seconds on this device. Leaving or switching tabs clears your voice. Mohan’s replies stay the same.</p>
          <div className="replay-options">
            <button ref={recordControl} type="button" aria-describedby="takePrivacy" className="btn-secondary-arch" onClick={record}>
              {take.state === 'recording' ? 'Finish recording' : active ? 'Cancel recording' : take.url ? 'Record again' : 'Record my line'}
            </button>
            {(take.state === 'recording' || (take.url && !active)) && (
              <button type="button" className="order-text-button" onClick={() => {
                stop()
                if (active) capture.cancel()
                else capture.discard()
                setStatus(active ? 'Recording cancelled.' : 'Recording deleted.')
                recordControl.current?.focus({ preventScroll: true })
              }}>{active ? 'Cancel recording' : 'Delete recording'}</button>
            )}
          </div>
        </div>
      ) : <p>Recording is unavailable in this browser.</p>}
      <p ref={messageControl} className="take-message" role="status">{!current && message}</p>
    </div>
  )
}
