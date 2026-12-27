import type { SyntheticEvent } from 'react'

// Keep the summary focused while revealing its evidence. The mobile header
// already reserves its own space through scroll-padding on the document.
export function revealDetails({ currentTarget: details }: SyntheticEvent<HTMLDetailsElement>) {
  if (!details.open) return
  const root = getComputedStyle(document.documentElement)
  const available = (window.visualViewport?.height ?? window.innerHeight)
    - (parseFloat(root.scrollPaddingTop) || 0) - (parseFloat(root.scrollPaddingBottom) || 0)
  details.scrollIntoView({ block: details.offsetHeight > available ? 'start' : 'nearest' })
}

// Wait for the learner to finish listening. A scroll, a different focus or
// leaving the scene cancels this adjustment, as does stopping the clip.
export function revealAnswers(control: HTMLElement | null) {
  const root = control?.closest('.street-round')
  const question = root?.querySelector('h1')
  const answers = root?.querySelector('.order-choices')
  if (!control || !question || !answers) return
  const initial = window.scrollY
  return () => {
    if (document.hidden || !answers.isConnected || Math.abs(window.scrollY - initial) > 1) return
    if (document.activeElement !== control && document.activeElement !== document.body) return
    const height = window.visualViewport?.height ?? window.innerHeight
    const offscreen = answers.getBoundingClientRect().bottom - height + 12
    if (offscreen <= 0) return
    const top = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + 12
    const by = Math.min(offscreen, question.getBoundingClientRect().top - top)
    if (by <= 0) return
    if (control === document.activeElement && control.getBoundingClientRect().top - by < top) {
      question.focus({ preventScroll: true })
    }
    window.scrollBy({ top: by, behavior: 'instant' })
  }
}
