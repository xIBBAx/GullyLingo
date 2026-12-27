import { renderToStaticMarkup } from 'react-dom/server'
import { App } from './App'
import { SceneMotion } from './stage/CinematicStage'

// Rendered once, at build time, from the same components the visitor will use.
export const firstFrame = () => renderToStaticMarkup(<SceneMotion><App /></SceneMotion>)
