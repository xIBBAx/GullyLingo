import type { HTMLAttributes, ReactNode } from 'react'

/**
 * Every conversation sits in this frame. It holds one street (CinematicStage),
 * one page (the lesson or exercise) and the navigation. frame.css decides where
 * each goes at every size, so no screen positions them for itself.
 */
export function SceneFrame({ header, children, ...props }: HTMLAttributes<HTMLDivElement> & { header: ReactNode }) {
  return <div className="scene-frame" {...props}>{header}{children}</div>
}
