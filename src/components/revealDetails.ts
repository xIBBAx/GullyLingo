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
