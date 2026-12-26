import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/newsreader/latin-400.css'
import '@fontsource/newsreader/latin-400-italic.css'
import '@fontsource/newsreader/latin-700.css'
import '@fontsource/atkinson-hyperlegible-next/latin-400.css'
import '@fontsource/atkinson-hyperlegible-next/latin-700.css'
import './styles/indic-fonts.css'
import './styles/cinema-editorial.css'
import './styles/conversation.css'
import './styles/opening.css'
import { App } from './App'
import { SceneMotion } from './stage/CinematicStage'
import { restoreOfflinePack } from './components/pocketOffline'

async function start() {
  // Normal navigation renders synchronously.
  if (!navigator.onLine) {
    try { await restoreOfflinePack() } catch { /* Keep the text lessons usable without storage. */ }
  }
  const rootEl = document.getElementById('root')
  if (!rootEl) return
  createRoot(rootEl).render(
    <React.StrictMode>
      <SceneMotion><App /></SceneMotion>
    </React.StrictMode>
  )
}

void start()
