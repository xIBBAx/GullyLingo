import React, { useEffect, useRef, useState } from 'react'
import { languages } from '../languages.js'
import type { HintLangCode, LangCode } from '../types/gullylingo'

interface LanguageDialogProps {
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
          Switching the spoken language resets the active scene to turn 1. All 10 Indian languages carry verified Sarvam voice recordings.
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
          Step into three everyday Indian street scenes—Mumbai Chai Stall, Bengaluru Auto Stand, and Neighborhood Pharmacy—across 10 Indian languages.
        </p>
        <p>
          Toggle <strong>Textbook</strong> and <strong>Street</strong> to hear two deliveries from Sarvam’s latest TTS model, select a phrase or hold the microphone button to answer aloud, or open <strong>Voice Lab</strong> for live PCM waveforms, the 44-clip Beta Field Report, Document AI menu scanner, and live vendor chat.
        </p>
        <p>
          {isLive
            ? 'Live Sarvam API is connected: voice turns run through our rate-limited proxy across Saaras, Dictate, Text-LID, Sarvam Prism, Sarvam 105B, Voice Agents, and Cowork Managed Agents—falling back seamlessly to 360 verified offline clips if disconnected.'
            : 'Offline pack active: all 360 verified Sarvam recordings, pre-scanned Document AI boards, and 6 city Pocket Survival Kits work with zero network signal.'}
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
  englishText: string
  langTag: string
  onPlay: () => void
  onClose: () => void
}

export const CounterCardDialog: React.FC<CounterCardDialogProps> = ({
  open,
  headerLabel = 'Show at counter',
  nativeText,
  phoneticText,
  englishText,
  langTag,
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
          <p id="counterCardPhonetic" className="show-big-phonetic">{phoneticText}</p>
          <p id="counterCardEnglish" className="show-big-english">{englishText}</p>
          <button type="button" id="counterCardPlay" className="btn-primary-arch show-big-play" onClick={onPlay}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
              <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" />
              <path d="M18.2 6.2a8.2 8.2 0 0 1 0 11.6" />
            </svg>
            <span>Play phrase</span>
          </button>
        </div>
      </div>
    </dialog>
  )
}
