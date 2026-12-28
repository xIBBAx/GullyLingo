import { useCallback, useEffect, useRef, useState } from 'react'
import { followVoice } from '../voice-level.js'

export type StopWatch = (onStop: () => void) => () => void

interface Take {
  bytes: ArrayBuffer
  /** Below 1 is slower. The pitch of the voice stays the same. */
  rate?: number
  onEnd?: () => void
  onStop?: () => void
  onTime?: (seconds: number) => void
}

// A real end advances a listening exercise. Stopping for a different track,
// a dialog or a hidden tab only releases the player and its temporary URL.
export function useStudyPlayback<K extends string>(watch: StopWatch, unavailable?: string) {
  const player = useRef<HTMLAudioElement | null>(null)
  const release = useRef<(() => void) | null>(null)
  const from = useRef(0)
  const [active, setActive] = useState<K | null>(null)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState<K | null>(null)

  const stop = useCallback(() => {
    release.current?.()
    setActive(null)
    setFailed(null)
    setMessage('')
  }, [])

  useEffect(() => {
    const hidden = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', stop)
      release.current?.()
    }
  }, [stop])

  async function play(key: K, label: string, prepare: (signal: AbortSignal) => Promise<Take>) {
    stop()
    if (active === key) return
    from.current = 0
    const audio = player.current ??= followVoice(new Audio())
    const request = new AbortController()
    const { signal } = request
    const detach = watch(stop)
    let url: string | undefined
    let take: Take | undefined
    let frame = 0
    // timeupdate alone can lag a short turn by a quarter of a second.
    // Read the audio clock only for an active, visible rehearsal.
    const readTime = () => {
      if (!take?.onTime || signal.aborted || audio.paused) return
      take.onTime(audio.currentTime)
      frame = requestAnimationFrame(readTime)
    }
    const fail = (reason: string) => {
      if (signal.aborted) return
      stop()
      setFailed(key)
      setMessage(reason)
    }
    const timer = window.setTimeout(() => fail('The recording took too long. Tap play to try again.'), 15000)
    release.current = () => {
      release.current = null
      request.abort()
      detach()
      window.clearTimeout(timer)
      take?.onStop?.()
      cancelAnimationFrame(frame)
      audio.onplaying = audio.onended = audio.onerror = audio.onpause = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      if (url) URL.revokeObjectURL(url)
    }
    setActive(key)
    setMessage('Opening ' + label + '…')
    try {
      take = await prepare(signal)
      if (signal.aborted) return
      url = URL.createObjectURL(new Blob([take.bytes], { type: 'audio/wav' }))
      audio.onplaying = () => {
        cancelAnimationFrame(frame)
        readTime()
        window.clearTimeout(timer)
        setMessage('Playing ' + label + '.')
      }
      audio.onerror = () => fail('This recording did not play. Tap play to try again.')
      audio.onpause = () => {
        // Media keys and calls can pause a clip without hiding this tab.
        // A pause from cleanup or natural completion must not become a failure.
        if (signal.aborted || !audio.paused || audio.ended || audio.error) return
        if (document.hidden) stop()
        else fail('Playback was interrupted. Try again.')
      }
      audio.onended = () => {
        if (signal.aborted) return
        take?.onEnd?.()
        stop()
      }
      audio.src = url
      audio.playbackRate = take.rate ?? 1
      if (from.current) audio.currentTime = from.current
      await audio.play()
    } catch (err) {
      fail(err instanceof Error && err.name === 'NotAllowedError'
        ? 'Audio is ready. Tap play again.'
        : unavailable ?? 'The recordings could not be verified. You can read the timings, or refresh the saved clips when connected.')
    }
  }
  // Read the playback position at the input event. A wall clock would include
  // time spent fetching, buffering and waiting for the browser to allow sound.
  function position() {
    const audio = player.current
    if (!release.current || !audio || audio.paused || audio.seeking || audio.readyState < 2) return null
    return audio.currentTime
  }

  /** Go to a moment in the recording that is playing, or that is about to. */
  function seek(seconds: number) {
    from.current = seconds
    const audio = player.current
    if (release.current && audio && audio.readyState > 0) audio.currentTime = Math.min(seconds, audio.duration - .05)
  }

  return { play, stop, seek, active, message, failed, position }
}

export async function readRecording(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (response.status !== 200) throw Error('Missing recording')
  return response.arrayBuffer()
}
