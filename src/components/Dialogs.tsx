import React, { useEffect, useRef, useState } from 'react'
import { languages } from '../languages.js'
import type { HintLangCode, LangCode } from '../types/gullylingo'

interface LanguageDialogProps {
  streetPractice?: boolean
  open: boolean
  practiceLang: LangCode
  hintLang: HintLangCode
  onClose: () => void
  onApply: (nextLang: LangCode, nextHints: HintLangCode) => void
}

function attachLightDismiss(dialog: HTMLDialogElement | null, onClose: () => void) {
  if (!dialog) return () => {}
  // Progressive Modern Web Guidance enhancement: closedby="any" where supported + press-and-release outside fallback
  dialog.setAttribute('closedby', 'any')
  let pressedOutside = false
  const isInside = (x: number, y: number) => {
    const r = dialog.getBoundingClientRect()
    return r.top <= y && y <= r.bottom && r.left <= x && x <= r.right
  }
  const onCancel = (e: Event) => {
    e.preventDefault()
    onClose()
  }
  const onPointerDown = (e: PointerEvent) => {
    pressedOutside = e.target === dialog && !isInside(e.clientX, e.clientY)
  }
  const onPointerUp = (e: PointerEvent) => {
    if (pressedOutside && e.target === dialog && !isInside(e.clientX, e.clientY)) {
      onClose()
    }
    pressedOutside = false
  }
  dialog.addEventListener('cancel', onCancel)
  dialog.addEventListener('pointerdown', onPointerDown)
  dialog.addEventListener('pointerup', onPointerUp)
  return () => {
    dialog.removeEventListener('cancel', onCancel)
    dialog.removeEventListener('pointerdown', onPointerDown)
    dialog.removeEventListener('pointerup', onPointerUp)
  }
}

export const LanguageDialog: React.FC<LanguageDialogProps> = ({
  open,
  streetPractice,
  practiceLang,
  hintLang,
  onClose,
  onApply
}) => {
  const ref = useRef<HTMLDialogElement | null>(null)
  const [draftLang, setDraftLang] = useState<LangCode>(practiceLang)
  const [draftHints, setDraftHints] = useState<HintLangCode>(hintLang)

  useEffect(() => {
    setDraftLang(practiceLang)
    setDraftHints(hintLang)
  }, [practiceLang, hintLang, open])

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (open && !dlg.open) dlg.showModal()
    else if (!open && dlg.open) dlg.close()
  }, [open])

  useEffect(() => attachLightDismiss(ref.current, onClose), [onClose])

  return (
    <dialog ref={ref} id="langDialog" className="editorial-dialog" aria-labelledby="langTitle">
      <div className="dialog-head">
        <h2 id="langTitle">Languages</h2>
        <button type="button" id="langClose" className="dialog-close" onClick={onClose} aria-label="Close language settings">
          Close
        </button>
      </div>
      <div className="dialog-body">
        <label htmlFor="practiceLang">Practise speaking</label>
        <select
          id="practiceLang"
          value={draftLang}
          onChange={e => setDraftLang(e.target.value as LangCode)}
        >
          {Object.entries(languages).map(([code, [name, native]]) => (
            <option key={code} value={code}>{name} · {native}</option>
          ))}
        </select>

        <label htmlFor="hintLang">See hints in</label>
        <select
          id="hintLang"
          value={draftHints}
          onChange={e => setDraftHints(e.target.value as HintLangCode)}
        >
          <option value="en">English</option>
          {Object.entries(languages).map(([code, [name, native]]) => (
            <option key={code} value={code}>{name} · {native}</option>
          ))}
        </select>

        <p className="dialog-note">
          {streetPractice
            ? 'Mohan’s saved order stays in Hindi. Changing the spoken language restarts the open conversation below it.'
            : 'Changing the spoken language restarts the scene. All ten languages have recorded examples.'}
        </p>

        <button
          type="button"
          id="applyLang"
          className="btn-primary-arch"
          onClick={() => onApply(draftLang, draftHints)}
        >
          Apply languages
        </button>
      </div>
    </dialog>
  )
}

interface HelpDialogProps {
  open: boolean
  isLive: boolean
  onClose: () => void
}

export const HelpDialog: React.FC<HelpDialogProps> = ({ open, isLive, onClose }) => {
  const ref = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (open && !dlg.open) dlg.showModal()
    else if (!open && dlg.open) dlg.close()
  }, [open])
  useEffect(() => attachLightDismiss(ref.current, onClose), [onClose])

  return (
    <dialog ref={ref} id="dialog" className="editorial-dialog" aria-labelledby="dialogtitle">
      <div className="dialog-head">
        <h2 id="dialogtitle">How GullyLingo works</h2>
        <button type="button" id="close" className="dialog-close" onClick={onClose} aria-label="Close help">
          Close
        </button>
      </div>
      <div className="dialog-body">
        <p>
          Try a tea order, a metered ride or a pharmacy conversation in any of ten languages.
          The prices and pharmacy instructions are fictional examples for language practice.
        </p>
        <p>
          Play <strong>Textbook</strong> and <strong>Street</strong> to hear the same line two ways.
          Choose <strong>Play example</strong> to listen or <strong>Use this reply</strong> to take your turn.
          Open <strong>All 3 lines</strong> to practise another part of the conversation. Come back to the current turn when you’re ready.
        </p>
        <p>
          {isLive
            ? 'The three examples stay on your device. Sarvam checks your spoken and typed replies. Hold the mic or tap to start and stop. You can record up to ten seconds.'
            : 'Live coaching is unavailable. You can practise with text or listen back to your recording on this device.'}
        </p>
        <p>
          In <strong>Street practice</strong>, try three orders in Hindi. Compare what Mohan says with the menu. Choose <strong>Record my line</strong> to hear your voice in the exchange. This recording stays on your device and clears when you leave or switch tabs.
        </p>
        <p>
          In <strong>Pocket</strong>, choose a city. Pick another Indian language under <strong>Hints in</strong> to hear a familiar reply first. Save while connected for six exchanges and all three spoken scenes. A second language adds six familiar replies.
        </p>
        <p className="project-credit">
          GullyLingo was built by <a href="https://ibrahimsultan.com/about" target="_blank" rel="noopener noreferrer">Ibrahim Sultan</a> for the Sarvam Year-End Hackathon.
          {' '}<a href="https://ibrahimsultan.com/projects/gullylingo" target="_blank" rel="noopener noreferrer">Project page</a>
          {' · '}<a href="./watch/" target="_blank" rel="noopener noreferrer">Watch the one-minute film</a>
          {' · '}<a href="https://github.com/xIBBAx/GullyLingo" target="_blank" rel="noopener noreferrer">Source and study notes</a>
        </p>
        <button type="button" id="gotit" className="btn-primary-arch" onClick={onClose}>
          Continue
        </button>
      </div>
    </dialog>
  )
}

interface CounterCardDialogProps {
  open: boolean
  headerLabel?: string
  nativeText: string
  phoneticText: string
  meaning: string
  meaningLang: string
  langTag: string
  playing: boolean
  message?: string
  onPlay: () => void
  onClose: () => void
}

export const CounterCardDialog: React.FC<CounterCardDialogProps> = ({
  open,
  headerLabel = 'Show at counter',
  nativeText,
  phoneticText,
  meaning,
  meaningLang,
  langTag,
  playing,
  message,
  onPlay,
  onClose
}) => {
  const ref = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (open && !dlg.open) dlg.showModal()
    else if (!open && dlg.open) dlg.close()
  }, [open])
  useEffect(() => attachLightDismiss(ref.current, onClose), [onClose])

  return (
    <dialog ref={ref} id="counterCardDialog" className="editorial-dialog show-big-modal" aria-labelledby="counterCardEnglish">
      <div className="show-big-inner">
        <div className="show-big-head">
          <span className="show-big-meta">{headerLabel}</span>
          <button type="button" id="counterCardClose" className="modal-x-btn" onClick={onClose} aria-label="Close counter flashcard">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="show-big-body">
          <p id="counterCardNative" className="show-big-native" lang={langTag}>{nativeText}</p>
          <p id="counterCardPhonetic" lang={langTag + '-Latn'} className="show-big-phonetic">{phoneticText}</p>
          <p id="counterCardEnglish" className="show-big-english" lang={meaningLang}>{meaning}</p>
          {message && <p role="status" className="show-big-english">{message}</p>}
          <button type="button" id="counterCardPlay" className="btn-primary-arch show-big-play" onClick={onPlay}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {playing ? <rect x="6" y="6" width="12" height="12" fill="currentColor" /> : <>
                <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
                <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" />
                <path d="M18.2 6.2a8.2 8.2 0 0 1 0 11.6" />
              </>}
            </svg>
            <span>{playing ? 'Stop phrase' : 'Play phrase'}</span>
          </button>
        </div>
      </div>
    </dialog>
  )
}
