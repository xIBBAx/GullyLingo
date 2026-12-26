import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CinematicStage } from '../stage/CinematicStage'
import { POCKET_CITIES, getPocketPack } from '../pocket-packs.js'
import { CounterCardDialog } from './Dialogs'
import { POCKET_CACHE, countCachedUrls, saveCityPackOffline, type BeforeInstallPromptEvent } from './pocketOffline'
import type { LangCode, SceneId } from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)

interface PocketPanelProps {
  guided: boolean
  initialCityId?: string
  installPromptEvent: BeforeInstallPromptEvent | null
  headerOverlay?: React.ReactNode
  onClearInstallPrompt: () => void
  onPracticeScene: (sceneId: SceneId, lang: LangCode) => void
  onPackSavedChange?: () => void
}

export const PocketPanel: React.FC<PocketPanelProps> = ({
  guided,
  initialCityId = 'mumbai',
  installPromptEvent,
  headerOverlay,
  onClearInstallPrompt,
  onPracticeScene,
  onPackSavedChange
}) => {
  const [cityId, setCityId] = useState(initialCityId)
  const [cachedCount, setCachedCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveProgress, setSaveProgress] = useState('')
  const [status, setStatus] = useState('')
  const [isOffline, setIsOffline] = useState(!navigator.onLine)
  const [isPlayingClip, setIsPlayingClip] = useState(false)
  const [playingClipUrl, setPlayingClipUrl] = useState<string | null>(null)
  const [tipsOpen, setTipsOpen] = useState(false)
  const [bigCard, setBigCard] = useState<{
    headerLabel: string
    nativeText: string
    phoneticText: string
    englishText: string
    langTag: string
    clipUrl: string
  } | null>(null)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const pack = getPocketPack(cityId)
  const fullySaved = cachedCount === pack.clipUrls.length

  const refreshCached = useCallback(async () => {
    const p = getPocketPack(cityId)
    const count = await countCachedUrls(p.clipUrls)
    setCachedCount(count)
  }, [cityId])

  useEffect(() => {
    refreshCached()
  }, [refreshCached])

  useEffect(() => {
    const onNet = () => setIsOffline(!navigator.onLine)
    window.addEventListener('online', onNet)
    window.addEventListener('offline', onNet)
    return () => {
      window.removeEventListener('online', onNet)
      window.removeEventListener('offline', onNet)
      audioRef.current?.pause()
    }
  }, [])

  const playOfflineCapable = async (url: string) => {
    if (!audioRef.current) audioRef.current = new Audio()
    const audio = audioRef.current
    if (playingClipUrl === url && !audio.paused) {
      audio.pause()
      setPlayingClipUrl(null)
      setIsPlayingClip(false)
      return
    }
    audio.pause()
    setPlayingClipUrl(url)
    try {
      let src = url
      let objUrl: string | null = null
      if ('caches' in window) {
        const cache = await caches.open(POCKET_CACHE)
        const hit = await cache.match(url, { ignoreSearch: true })
        if (hit) {
          objUrl = URL.createObjectURL(await hit.blob())
          src = objUrl
        }
      }
      audio.src = src
      audio.onended = () => {
        setPlayingClipUrl(null)
        setIsPlayingClip(false)
        if (objUrl) URL.revokeObjectURL(objUrl)
      }
      audio.onerror = () => {
        setPlayingClipUrl(null)
        setIsPlayingClip(false)
        if (objUrl) URL.revokeObjectURL(objUrl)
        setStatus('Save this city pack while online first so audio plays with zero signal.')
      }
      await audio.play()
      setIsPlayingClip(true)
      setStatus('')
    } catch {
      setPlayingClipUrl(null)
      setIsPlayingClip(false)
      setStatus('Tap Save city pack offline while online to play audio with zero signal.')
    }
  }

  const handleSavePack = async () => {
    if (!guided) {
      setStatus('Static release (`npm run site`) caches all 12 verified city WAV clips offline on your device.')
      return
    }
    setSaving(true)
    setStatus(`Saving ${pack.city} street voice clips for offline use…`)
    try {
      const n = await saveCityPackOffline(cityId, (done, total) => {
        setSaveProgress(`Saving ${done}/${total} clips…`)
      })
      setStatus(`${pack.city} pack saved offline (${n}/${pack.clipUrls.length} clips). Works in airplane mode!`)
      await refreshCached()
      onPackSavedChange?.()
    } catch (err) {
      setStatus((err as Error).message || 'Could not save offline pack right now.')
    } finally {
      setSaving(false)
      setSaveProgress('')
    }
  }

  const handleInstall = async () => {
    if (installPromptEvent) {
      await installPromptEvent.prompt()
      const choice = await installPromptEvent.userChoice.catch(() => null)
      onClearInstallPrompt()
      if (choice?.outcome === 'accepted') setStatus('GullyLingo added to your home screen!')
    } else {
      setStatus('iOS Safari: Share → “Add to Home Screen”. Android Chrome: Menu → “Install app”.')
    }
  }

  return (
    <div id="pocketView" className="cinema-experience" role="tabpanel" aria-labelledby="tab-pocket">
      {/* CINEMATIC MUMBAI HERITAGE TERMINUS STAGE */}
      <CinematicStage
        sceneId="pocket"
        stageVariant="pocket"
        showSubtitle={false}
        animState={isPlayingClip ? 'speaking' : 'idle'}
        step={0}
        isPlayingAudio={isPlayingClip}
        headerOverlay={headerOverlay}
      />

      {/* FULL-WIDTH WARM-PAPER POCKET SURVIVAL DOCK (MATCHING DEFINITIVE DESKTOP & MOBILE MOCKUPS) */}
      <section className="editorial-dock pocket-dock" aria-label="Pocket survival kit">
        {/* LEFT SECTION (~30%) */}
        <div className="dock-left pocket-dock-left">
          <span className="dock-kicker">POCKET</span>
          <h1 className="dock-heading pocket-heading">
            Pocket <em className="heading-italic">survival kit.</em>
          </h1>
          <p className="pocket-sub">Keep essential street phrases offline.</p>

          <div className="pocket-city-field">
            <label htmlFor="pocketCitySelect" className="lab-field-label">Choose a city</label>
            <select
              id="pocketCitySelect"
              className="pocket-select"
              value={cityId}
              onChange={e => setCityId(e.target.value)}
            >
              {POCKET_CITIES.map(c => (
                <option key={c.id} value={c.id}>{c.city}</option>
              ))}
            </select>
            <span className="pocket-meta-count">{pack.phrases.length} phrases · {pack.clipUrls.length} audio clips</span>
          </div>

          <p className={`pocket-save-state ${fullySaved ? 'is-saved' : ''}`} role="status">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {fullySaved ? (
                <path d="M5 13l4 4L19 7" />
              ) : (
                <>
                  <path d="M12 4v11" />
                  <path d="M7.5 11.5L12 16l4.5-4.5" />
                  <path d="M5 19.5h14" />
                </>
              )}
            </svg>
            <span>
              {fullySaved
                ? `Saved offline (${cachedCount}/${pack.clipUrls.length} clips)`
                : isOffline
                  ? 'Offline — save while online first'
                  : 'Not saved offline'}
            </span>
          </p>

          <div className="pocket-cta-stack">
            <button
              type="button"
              id="saveCityOfflineBtn"
              className={`btn-primary-arch ${fullySaved ? 'is-saved' : ''}`}
              disabled={saving}
              onClick={handleSavePack}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 4v11" />
                <path d="M7.5 11.5L12 16l4.5-4.5" />
                <path d="M5 19.5h14" />
              </svg>
              <span>
                {saving
                  ? (saveProgress || 'Saving…')
                  : fullySaved
                    ? `Saved offline ✓`
                    : 'Save city pack offline'}
              </span>
            </button>

            <button
              type="button"
              id="installPwaBtn"
              className="btn-secondary-arch"
              onClick={handleInstall}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 11l8-7 8 7" />
                <path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9" />
                <path d="M10 20v-5h4v5" />
              </svg>
              <span>Install app</span>
            </button>
          </div>

          {status && <p id="pocketStatus" className="dock-notice" role="status">{status}</p>}
        </div>

        {/* CENTER-RIGHT SECTION (~70%) */}
        <div className="dock-right pocket-dock-right">
          <div className="pocket-list-header">
            <h2 className="pocket-list-title">{pack.city} survival phrases</h2>
            <span className="pocket-list-lang">{pack.langName}</span>
          </div>

          <div id="pocketPhraseGrid" className="pocket-phrases-grid">
            {pack.phrases.map((item, idx) => {
              const isThisPlaying = isPlayingClip && playingClipUrl === item.modelClip
              return (
                <article key={`${cityId}-${idx}`} className="pocket-phrase-cell">
                  <span className="col-num">0{idx + 1}</span>
                  <div className="pocket-cell-copy">
                    <p className="pocket-cell-phrase">{item.sayPhonetic}</p>
                    <p className="pocket-cell-meaning">{item.english}</p>
                  </div>
                  <div className="pocket-cell-controls">
                    <button
                      type="button"
                      className={`wave-play-btn ${isThisPlaying ? 'is-playing' : ''}`}
                      onClick={() => playOfflineCapable(item.modelClip)}
                      aria-label={`Play ${item.sayPhonetic}`}
                    >
                      {isThisPlaying ? (
                        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor" /></svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M8 5.2L19 12 8 18.8z" fill="currentColor" /></svg>
                      )}
                    </button>
                    <span className="hairline-v-mini" aria-hidden="true" />
                    <button
                      type="button"
                      className="show-big-btn"
                      onClick={() => setBigCard({
                        headerLabel: `${pack.langName} · ${pack.city}`,
                        nativeText: item.sayNative,
                        phoneticText: item.sayPhonetic,
                        englishText: item.english,
                        langTag: tag(pack.lang),
                        clipUrl: item.modelClip
                      })}
                    >
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                      </svg>
                      <span>Show big</span>
                    </button>
                  </div>
                </article>
              )
            })}
          </div>

          {tipsOpen && (
            <div className="editorial-tips pocket-tips-drawer">
              <p><strong>{pack.city} ({pack.area}) · Greeting:</strong> {pack.greeting}</p>
              <p><strong>Fare &amp; counter tip:</strong> {pack.fareTip}</p>
              <p><strong>Payment &amp; signal tip:</strong> {pack.upiTip}</p>
              <p><strong>India Emergency Helpline:</strong> Dial 112 (Police / Ambulance / Fire — works nationwide without SIM balance).</p>
            </div>
          )}

          <div className="pocket-footer-bar">
            <div className="pocket-footer-links">
              <button type="button" className="colophon-link" onClick={() => setTipsOpen(v => !v)}>
                {tipsOpen ? 'Hide local tips' : 'Local tips & 112'}
              </button>
              <span className="colophon-dot" aria-hidden="true">·</span>
              <button
                type="button"
                id="pocketPracticeBtn"
                className="colophon-link"
                onClick={() => onPracticeScene(pack.city === 'Mumbai' ? 'chai' : 'auto', pack.lang as LangCode)}
              >
                Practice {pack.langName} scene →
              </button>
            </div>
            <span className="dock-colophon">
              10 Indian languages · By <a href="https://ibrahimsultan.com/" target="_blank" rel="noopener">Ibrahim Sultan</a>
            </span>
          </div>
        </div>
      </section>

      <CounterCardDialog
        open={Boolean(bigCard)}
        headerLabel={bigCard?.headerLabel || `${pack.langName} · ${pack.city}`}
        nativeText={bigCard?.nativeText || ''}
        phoneticText={bigCard?.phoneticText || ''}
        englishText={bigCard?.englishText || ''}
        langTag={bigCard?.langTag || 'hi'}
        onPlay={() => { if (bigCard) playOfflineCapable(bigCard.clipUrl) }}
        onClose={() => setBigCard(null)}
      />
    </div>
  )
}
