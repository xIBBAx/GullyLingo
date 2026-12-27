import { useLayoutEffect, useRef, useState } from 'react'
import { diagnosticOrder, recordings, referencePhrase, scriptLabel } from '../diagnostics-evidence.js'
import { readLessonClip } from './pocketOffline'
import { revealDetails } from './revealDetails'
import { useStudyPlayback, type StopWatch } from './useStudyPlayback'
import type { LangCode } from '../types/gullylingo'
import '../styles/diagnostics-evidence.css'

const percent = (value: number) => (value * 100).toFixed(1) + '%'

interface Props {
  code: LangCode
  onLanguageChange: (next: LangCode) => void
  watch: StopWatch
  stop: () => void
}

export function DiagnosticsEvidence({ code, onLanguageChange, watch, stop }: Props) {
  const [picked, setPicked] = useState('')
  const result = useRef<HTMLDivElement>(null)
  const { row, tag, question, pair, clip, saarasTag, saarasReading, dictateReading, coachAccepted, transcriptPrism } = diagnosticOrder(code)
  const audio = useStudyPlayback<string>(watch, 'Audio unavailable. Compare the written lines or reconnect and try again.')
  const roman = tag + '-Latn'

  // Keep the selector mounted for keyboard users. A change from either
  // selector cancels the previous clip and clears only that order’s answer.
  useLayoutEffect(() => {
    audio.stop()
    setPicked('')
  }, [code, audio.stop])

  function listen() {
    if (audio.active) return audio.stop()
    stop()
    void audio.play(code, 'the ' + row.language + ' order', async signal => ({
      bytes: await readLessonClip(clip, signal)
    }))
  }

  useLayoutEffect(() => {
    // Keep the selected transcript visible when large type leaves too little
    // room for the whole explanation. The result is also a live region.
    const output = result.current
    const choice = output?.closest('section')?.querySelector('button[aria-pressed="true"]')
    if (!picked || !output || !choice) return
    const bottom = (window.visualViewport?.height ?? innerHeight) - 12
    const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
    const room = Math.max(0, choice.getBoundingClientRect().top - top - 6)
    const by = Math.min(room, output.getBoundingClientRect().bottom - bottom)
    if (by > 0) window.scrollBy({ top: by, behavior: 'instant' })
  }, [picked])

  return (
    <section id="diagnostics" className="practice-section" aria-labelledby="diagnosticsTitle">
      <h2 id="diagnosticsTitle" tabIndex={-1}>{question.title}</h2>
      <div className="practice-actions">
        <label>Saved clip
          <select value={code} onChange={event => onLanguageChange(event.currentTarget.value as LangCode)}>
            {recordings.map(({ id, language }) => <option key={id} value={id}>{language}</option>)}
          </select>
        </label>
        <button className="practice-listen" type="button" onClick={listen}>
          {audio.active ? 'Stop order' : 'Play order'}
        </button>
      </div>
      <p role="status" className={audio.failed ? undefined : 'visually-hidden'}>{audio.message}</p>
      <p id="orderQuestion">{question.prompt}</p>
      {!pair && <div className="diagnostic-lines">
        <p><strong>Order</strong> <span className="script-pair"><span lang={tag}>{row.original}</span><span lang={roman}>{row.phonetic}</span></span></p>
        <p><strong>Saaras and Dictate</strong> <span className="script-pair"><span lang={tag}>{row.saarasHeard}</span><span lang={roman}>{saarasReading}</span></span></p>
      </div>}
      <div role="group" aria-labelledby="orderQuestion" className={pair ? 'diagnostic-lines' : 'practice-actions'}>
        {question.options.map((choice, i) => (
          <button key={choice} type="button" aria-pressed={picked === choice} onClick={() => setPicked(choice)}>
            <strong>{choice}</strong>
            {pair && <span className="script-pair">
              <span lang={i === 0 ? saarasTag : tag}>{i === 0 ? row.saarasHeard : row.dictateHeard}</span>
              <span lang={roman}>{i === 0 ? saarasReading : dictateReading}</span>
            </span>}
          </button>
        ))}
      </div>
      <div ref={result} role="status" aria-atomic="true" className="diagnostic-result">
        {picked && <>
          <p><strong>{picked === question.answer ? 'Yes. ' : 'Listen again. '}{question.explanation}</strong></p>
          {coachAccepted != null && <p>
            In the saved test, the 105B coach {coachAccepted ? 'accepted' : 'did not accept'} the Saaras transcript as a tea order.
            {transcriptPrism && <> Prism estimated first-try understanding at {percent(transcriptPrism.understoodProb)} for
              that transcript and {percent(row.prism.understoodProb)} for the original Gujarati.</>}
          </p>}
        </>}
      </div>
      {picked && code === 'gu' && <a className="text-tool" href="./watch/aapo/?t=22.25#player">
        Answer Mohan in Gujarati · Watch from 0:22
      </a>}
      <details key={code} onToggle={revealDetails}>
        <summary>What did the models measure?</summary>
        <p>Both recognizers heard the same synthetic recording. Dictate also received tea stall vocabulary.
          These are saved results. Your choice stays on this device.</p>
        <p><strong>Original order</strong> · <span lang={tag}>{row.original}</span></p>
        <p><strong>Sarvam transliteration</strong> · <span lang={roman}>{row.mayuraSpokenRoman}</span></p>
        <p><strong>Text-LID</strong> · Original ({scriptLabel(row.origScript)}), Saaras ({scriptLabel(row.saarasScript)})
          and Dictate ({scriptLabel(row.dictateScript)}).</p>
        <p><strong>Prism</strong> read the original order as a cutting chai request with {percent(row.prism.confidence)} confidence.
          It rated the wording {row.prism.politenessLabel} ({row.prism.politenessScore}/5).
          {!transcriptPrism && <> It estimated first-try understanding at {percent(row.prism.understoodProb)}.</>}
          {' '}These estimates describe the text. They do not grade pronunciation.</p>
        <p><strong>Token Factory</strong> compared the lesson spelling “<span lang={roman}>{row.phonetic}</span>”
          with “{referencePhrase}”. The cosine similarity of those two written phrases was {row.embeddingSimilarity.toFixed(4)}.</p>
        <a className="text-tool" href="https://github.com/xIBBAx/GullyLingo/blob/main/BENCHMARK.md#3-when-the-gujarati-script-changed"
          target="_blank" rel="noreferrer">See the ten saved comparisons</a>
      </details>
    </section>
  )
}
