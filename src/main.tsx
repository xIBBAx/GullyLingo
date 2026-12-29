import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './styles/cinema-editorial.css'
import './styles/conversation.css'
import './styles/opening.css'
import './styles/frame.css'
import './styles/voice.css'
import './styles/page.css'
import { App } from './App'
import { answerEarlyTap } from './early-tap.js'
import { SceneMotion } from './stage/Paper'
import { restoreOfflinePack } from './components/pocketOffline'

function Ready({ onReady }: { onReady: () => void }) {
  const done = React.useRef(false)
  React.useEffect(() => {
    if (done.current) return
    done.current = true
    onReady()
  }, [onReady])
  return null
}

async function start() {
  // Normal navigation renders synchronously.
  if (!navigator.onLine) {
    try { await restoreOfflinePack() } catch { /* Keep the text lessons usable without storage. */ }
  }
  const rootEl = document.getElementById('root')
  if (!rootEl) return
  // Replaces the first frame that arrived with the page.
  createRoot(rootEl).render(
    <React.StrictMode>
      <SceneMotion><App /></SceneMotion>
      <Ready onReady={() => answerEarlyTap(rootEl)} />
    </React.StrictMode>
  )
}

void start()
