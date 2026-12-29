import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { Pen } from './Pen'
import { placeList, stepOption, typedOption } from '../choose.js'
import { languages } from '../languages.js'
import '../styles/choose.css'

/** A note sits at the end of the line. With a language it can be typed to find the line. */
export interface Option { value: string; text: string; note?: string; noteLang?: string }

interface Props {
  id?: string
  /** What is being chosen. Always spoken. Shown as well unless it is `quiet`. */
  label: string
  quiet?: boolean
  value: string
  options: readonly Option[]
  onChange: (value: string) => void
  disabled?: boolean
}

export const languageOptions: readonly Option[] = Object.entries(languages as Record<string, string[]>)
  .map(([value, [text, note]]) => ({ value, text, note, noteLang: value === 'od' ? 'or' : value }))
export const hintOptions: readonly Option[] = [{ value: 'en', text: 'English' }, ...languageOptions]

/**
 * Gully Lingo's own dropdown. The choice is a word written with the learner's
 * pen. Tap it and the list unrolls around it, with that word still in place.
 *
 * Focus stays on the button, as the ARIA select-only combobox asks. A mouse can
 * click twice, or press, drag to a line and let go. Touch taps. Keys do the rest.
 */
export function Choose({ id, label, quiet = false, value, options, onChange, disabled }: Props) {
  const uid = useId()
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLSpanElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const press = useRef<{ x: number; y: number; at: number } | null>(null)
  const fromMouse = useRef(false)
  const [active, setActive] = useState(-1)
  const open = active >= 0
  const chosen = options.findIndex(option => option.value === value)

  const show = (at = chosen) => {
    // Safari does not focus a button that is clicked.
    button.current?.focus({ preventScroll: true })
    typed.current = { text: '', at: 0 }
    setActive(Math.max(0, at))
  }
  const hide = () => setActive(-1)
  const choose = (at: number) => {
    hide()
    const next = options[at]
    if (next && next.value !== value) onChange(next.value)
  }

  useLayoutEffect(() => {
    const menu = list.current
    const word = button.current
    if (!open || !menu || !word) return
    const row = menu.children[active] as HTMLElement
    const same = menu.querySelector<HTMLElement>('[aria-selected="true"]')
    const type = getComputedStyle(word)
    const box = word.getBoundingClientRect()
    // The chosen line keeps the exact lettering of the word, whatever its size.
    if (same) Object.assign(same.style, { font: type.font, letterSpacing: type.letterSpacing })
    menu.showPopover?.()
    const gutter = parseFloat(getComputedStyle(row).paddingInlineStart) || 0
    menu.style.minInlineSize = Math.ceil(box.width + 2 * gutter) + 'px'
    const place = placeList({
      word: box,
      row: { top: row.offsetTop, height: row.offsetHeight },
      list: { width: menu.offsetWidth, height: menu.scrollHeight },
      screen: { width: document.documentElement.clientWidth, height: window.innerHeight },
      gutter
    })
    menu.style.insetBlockStart = place.top + 'px'
    menu.style.insetInlineStart = place.left + 'px'
    if (place.height < menu.scrollHeight) menu.style.blockSize = place.height + 'px'
    menu.style.setProperty('--above', place.from + 'px')
    menu.style.setProperty('--below', place.to + 'px')
    menu.scrollTop = place.scroll
    const outside = (event: Event) => {
      const target = event.target as Node
      if (!menu.contains(target) && !word.contains(target)) hide()
    }
    // The last event of an earlier scroll can arrive after the tap. Only close
    // when the word has really moved away from under its list.
    const scrolled = (event: Event) => {
      if (event.target !== menu && Math.abs(word.getBoundingClientRect().top - box.top) > 4) hide()
    }
    // A press that began on the word and ends elsewhere changes nothing.
    const released = (event: globalThis.MouseEvent) => {
      const held = press.current
      press.current = null
      if (held && moved(held, event) && !menu.contains(event.target as Node)) hide()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('mouseup', released)
    window.addEventListener('scroll', scrolled, true)
    window.addEventListener('resize', hide)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('mouseup', released)
      window.removeEventListener('scroll', scrolled, true)
      window.removeEventListener('resize', hide)
    }
    // The list is placed once, around the line that was chosen when it opened.
  }, [open])

  useLayoutEffect(() => {
    const menu = list.current
    const row = menu?.children[active] as HTMLElement | undefined
    if (!menu || !row) return
    if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop
    const under = row.offsetTop + row.offsetHeight - menu.clientHeight
    if (under > menu.scrollTop) menu.scrollTop = under
  }, [active])

  const lineAt = (event: MouseEvent | PointerEvent) => {
    const row = (event.target as HTMLElement).closest('[role="option"]')
    return row ? [...list.current!.children].indexOf(row) : -1
  }

  function onKeyDown(event: KeyboardEvent) {
    const { key } = event
    if (event.ctrlKey || event.metaKey) return
    const typing = Date.now() - typed.current.at < 700 && typed.current.text !== ''
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) {
        event.preventDefault()
        show()
        return
      }
      if (key === 'Home' || key === 'End') {
        event.preventDefault()
        show(key === 'Home' ? 0 : options.length - 1)
        return
      }
    } else if (key === 'Escape') {
      // Close the list only. A dialog around it stays open.
      event.preventDefault()
      event.stopPropagation()
      hide()
      return
    } else if (key === 'Enter' || (key === ' ' && !typing) || (key === 'ArrowUp' && event.altKey)) {
      event.preventDefault()
      choose(active)
      return
    } else if (key === 'Tab') {
      choose(active)
      return
    } else {
      const next = stepOption(key, active, options.length)
      if (next !== null) {
        event.preventDefault()
        setActive(next)
        return
      }
    }
    if ([...key].length !== 1 || event.altKey || (key === ' ' && !typing)) return
    event.preventDefault()
    const text = (typing ? typed.current.text : '') + key
    const from = open ? active : Math.max(0, chosen)
    const found = typedOption(options, text, from)
    if (!open) show(found ?? from)
    else if (found !== null) setActive(found)
    typed.current = { text, at: Date.now() }
  }

  return (
    <span className="choose">
      <span id={uid + 'label'} className={quiet ? 'visually-hidden' : 'choose-label'}>{label}</span>
      <button ref={button} type="button" id={id} disabled={disabled} data-value={value}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={uid + 'list'}
        aria-labelledby={uid + 'label'} aria-activedescendant={open ? uid + active : undefined}
        onKeyDown={onKeyDown} onBlur={hide}
        onPointerDown={event => {
          fromMouse.current = event.pointerType === 'mouse'
          if (!fromMouse.current || event.button !== 0) return
          if (open) return hide()
          press.current = { x: event.clientX, y: event.clientY, at: event.timeStamp }
          show()
        }}
        onMouseDown={event => event.preventDefault()}
        onClick={() => {
          // The press already opened or closed it.
          if (fromMouse.current) { fromMouse.current = false; return }
          if (open) hide()
          else show()
        }}>
        <span>{options[chosen]?.text}</span><Pen mark="turn" />
      </button>
      {open && (
        <span ref={list} id={uid + 'list'} className="choose-list" role="listbox" aria-labelledby={uid + 'label'} popover="manual"
          // Keep focus on the button while a line is pressed.
          onMouseDown={event => event.preventDefault()}
          onPointerMove={event => { if (event.pointerType === 'mouse') { const at = lineAt(event); if (at >= 0 && at !== active) setActive(at) } }}
          onMouseUp={event => {
            const held = press.current
            if (held && (moved(held, event) || event.timeStamp - held.at > 400)) choose(lineAt(event))
          }}
          onClick={event => { const at = lineAt(event); if (at >= 0) choose(at) }}>
          {options.map((option, at) => (
            <span key={option.value} id={uid + at} role="option" aria-selected={at === chosen} data-active={at === active || undefined}>
              <span>{option.text}</span>
              {option.note && <span className="choose-note" lang={option.noteLang}>{option.note}</span>}
              {at === chosen && <Pen mark="tick" draw />}
            </span>
          ))}
        </span>
      )}
    </span>
  )
}

const moved = (from: { x: number; y: number }, to: { clientX: number; clientY: number }) =>
  Math.hypot(to.clientX - from.x, to.clientY - from.y) > 8
