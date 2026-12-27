import { useCallback, useEffect, useRef, useState } from 'react'
import { followMicrophone } from '../../voice-level.js'

/**
 * One short recording. Nothing leaves the device until the caller sends it.
 * It ends by itself after eight seconds, when stopped, or when the tab is hidden.
 */
export function useTake(done: (take: Blob) => void, failed: (reason: string) => void) {
  const [state, setState] = useState<'idle' | 'asking' | 'recording'>('idle')
  const end = useRef<((keep: boolean) => void) | null>(null)
  const on = useRef({ done, failed })
  on.current = { done, failed }

  const stop = useCallback(() => end.current?.(true), [])
  const cancel = useCallback(() => end.current?.(false), [])
  useEffect(() => {
    const hidden = () => { if (document.hidden) end.current?.(false) }
    document.addEventListener('visibilitychange', hidden)
    return () => { document.removeEventListener('visibilitychange', hidden); end.current?.(false) }
  }, [])

  const start = useCallback(async () => {
    if (end.current) return
    const type = typeof MediaRecorder === 'undefined' ? undefined
      : ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(kind => MediaRecorder.isTypeSupported(kind))
    if (!type || !navigator.mediaDevices?.getUserMedia) return on.current.failed('This browser cannot record. You can type instead.')
    let dropped = false
    end.current = () => { dropped = true; end.current = null; setState('idle') }
    setState('asking')
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch {
      if (!dropped) { end.current = null; setState('idle'); on.current.failed('The microphone is blocked. You can type instead.') }
      return
    }
    if (dropped) { stream.getTracks().forEach(track => track.stop()); return }
    const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48000 })
    const parts: Blob[] = []
    const quiet = followMicrophone(stream)
    let keep = true
    const timer = window.setTimeout(() => end.current?.(true), 8000)
    recorder.ondataavailable = event => { if (event.data.size) parts.push(event.data) }
    recorder.onstop = () => {
      clearTimeout(timer)
      quiet()
      stream.getTracks().forEach(track => track.stop())
      setState('idle')
      const take = new Blob(parts, { type: type.split(';')[0] })
      if (keep && take.size) on.current.done(take)
    }
    end.current = wanted => { keep = wanted; end.current = null; if (recorder.state !== 'inactive') recorder.stop() }
    recorder.start()
    setState('recording')
  }, [])
  return { state, start, stop, cancel }
}
