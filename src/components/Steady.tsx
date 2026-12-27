import type { ReactNode } from 'react'

/**
 * Shows one of several alternatives without ever moving what is around it.
 * They all share a cell, so the box is as large as the largest of them. Use it
 * wherever words change in place, such as a caption or a Play and Stop button.
 */
export function Steady({ show, of, as: Box = 'span', className = '' }: {
  show: number; of: readonly ReactNode[]; as?: 'span' | 'div'; className?: string
}) {
  return (
    <Box className={('steady ' + className).trim()}>
      {of.map((item, i) => <Box key={i} data-on={i === show || undefined} aria-hidden={i !== show}>{item}</Box>)}
    </Box>
  )
}
