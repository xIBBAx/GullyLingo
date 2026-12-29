import { Hear } from './Hear'
import React, { useEffect, useRef } from 'react'
import { Choose, hintOptions } from './Choose'
import { Pen } from './Pen'
import { teaSigns } from '../tea-signs.js'
import '../styles/dialog.css'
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

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (open && !dlg.open) {
      dlg.showModal()
      // Start at the title, not at the way out.
      dlg.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    } else if (!open && dlg.open) dlg.close()
  }, [open])

  useEffect(() => attachLightDismiss(ref.current, onClose), [onClose])

  return (
    <dialog ref={ref} id="langDialog" className="editorial-dialog sign-dialog" aria-labelledby="langTitle">
      <div className="sign-head">
        <h2 id="langTitle" tabIndex={-1}>Order tea in</h2>
        <button type="button" id="langClose" className="modal-x-btn" onClick={onClose}>Close</button>
      </div>
      {/* Every sign says tea. Learners pick the one on their own street. */}
      <div className="tea-signs" role="group" aria-labelledby="langTitle">
        {Object.entries(languages as Record<string, string[]>).map(([code, [name]]) => (
          <button key={code} type="button" data-lang={code} aria-pressed={code === practiceLang}
            onClick={() => onApply(code as LangCode, hintLang)}>
            <TeaSign lang={code as LangCode} />
            <span>{name}{code === practiceLang && <Pen mark="tick" />}</span>
          </button>
        ))}
      </div>
      <Choose id="hintLang" label="Show meanings in" value={hintLang} options={hintOptions}
        onChange={next => onApply(practiceLang, next as HintLangCode)} />
      {streetPractice && <p className="dialog-note">Mohan’s saved order stays in Hindi. A new language changes the open conversation below it.</p>}
    </dialog>
  )
}

/** The word for tea, lettered like a stall's sign. It is a picture of the language, so the name is always beside it. */
export const TeaSign = ({ lang }: { lang: LangCode }) =>
  <span className="tea-sign" lang={lang === 'od' ? 'or' : lang} aria-hidden="true">{teaSigns[lang]}</span>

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
    if (open && !dlg.open) {
      dlg.showModal()
      // Start at what the sheet says, not at the way out.
      dlg.querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true })
    } else if (!open && dlg.open) dlg.close()
  }, [open])
  useEffect(() => attachLightDismiss(ref.current, onClose), [onClose])

  return (
    <dialog ref={ref} id="dialog" className="editorial-dialog" aria-labelledby="dialogtitle">
      <div className="dialog-head">
        <h2 id="dialogtitle" tabIndex={-1}>How Gully Lingo works</h2>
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
          Gully Lingo was built by <a href="https://ibrahimsultan.com/about" target="_blank" rel="noopener noreferrer">Ibrahim Sultan</a> for the Sarvam Year-End Hackathon.
          {' '}See the <a href="https://ibrahimsultan.com/projects/gullylingo" target="_blank" rel="noopener noreferrer">project page</a>, <a href="./watch/" target="_blank" rel="noopener noreferrer">watch the one-minute film</a> or read the <a href="https://github.com/xIBBAx/GullyLingo" target="_blank" rel="noopener noreferrer">source and study notes</a>.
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
    if (open && !dlg.open) {
      dlg.showModal()
      // Start at what the sheet says, not at the way out.
      dlg.querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true })
    } else if (!open && dlg.open) dlg.close()
  }, [open])
  useEffect(() => attachLightDismiss(ref.current, onClose), [onClose])

  return (
    <dialog ref={ref} id="counterCardDialog" className="editorial-dialog show-big-modal" aria-labelledby="counterCardEnglish">
      <div className="show-big-inner">
        <div className="show-big-head">
          <span className="show-big-meta">{headerLabel}</span>
          <button type="button" id="counterCardClose" className="modal-x-btn" onClick={onClose}>Close</button>
        </div>
        <div className="show-big-body">
          <p id="counterCardNative" tabIndex={-1} className="show-big-native" lang={langTag}>{nativeText}</p>
          <p id="counterCardPhonetic" lang={langTag + '-Latn'} className="show-big-phonetic">{phoneticText}</p>
          <p id="counterCardEnglish" className="show-big-english" lang={meaningLang}>{meaning}</p>
          {message && <p role="status" className="show-big-english">{message}</p>}
          <button type="button" id="counterCardPlay" className="btn-primary-arch show-big-play" onClick={onPlay}>
            <Hear on={playing} play="Hear it" stop="Stop" />
          </button>
        </div>
      </div>
    </dialog>
  )
}
