import type { ReactNode } from 'react'
import { Pen } from './Pen'
import '../styles/choose.css'

/** A checkbox you tick with a pen. Underneath it is still a real checkbox. */
export function Tick({ checked, onChange, children }: { checked: boolean; onChange: (next: boolean) => void; children: ReactNode }) {
  return (
    <label className="tick">
      <span className="tick-box">
        <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
        <Pen mark="box" />
        {checked && <Pen mark="tick" draw />}
      </span>
      <span>{children}</span>
    </label>
  )
}
