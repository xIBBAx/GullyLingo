import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CinematicStage } from '../stage/CinematicStage'
import { POCKET_CITIES, getPocketPack } from '../pocket-packs.js'
import { PocketRecall } from './PocketRecall'
import { CounterCardDialog } from './Dialogs'
import { POCKET_CACHE, countCachedUrls, rememberCity, saveCityPackOffline, type BeforeInstallPromptEvent } from './pocketOffline'
import type { LangCode, SceneId } from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)

interface PocketPanelProps {
  guided: boolean
  cityId: string
  onCityChange: (city: string) => void
  installPromptEvent: BeforeInstallPromptEvent | null
  headerOverlay?: React.ReactNode
  onClearInstallPrompt: () => void
  onPracticeScene: (sceneId: SceneId, lang: LangCode) => void
  onPackSavedChange?: () => void
}

export const PocketPanel: React.FC<PocketPanelProps> = ({
  guided,
  cityId,
  onCityChange,
  installPromptEvent,
  headerOverlay,
  onClearInstallPrompt,
  onPracticeScene,
  onPackSavedChange
}) => {
  const [cachedCount, setCachedCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveProgress, setSaveProgress] = useState('')
  const [status, setStatus] = useState('')
  const [isOffline, setIsOffline] = useState(!navigator.onLine)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 820px)').matches)
  const [recalling, setRecalling] = useState(() => new URL(location.href).searchParams.get('practice') === 'recall')
  const recallButton = useRef<HTMLButtonElement>(null)
  const [bothSides, setBothSides] = useState(false)
  const [speaker, setSpeaker] = useState<'prompt' | 'reply' | null>(null)
  const isPlayingClip = speaker !== null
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
  const audioTicket = useRef(0)
  const cacheTicket = useRef(0)
  const objectUrl = useRef<string | null>(null)
  const pack = getPocketPack(cityId)
  const fullySaved = cachedCount === pack.clipUrls.length

  const refreshCached = useCallback(async () => {
    const ticket = ++cacheTicket.current
    const count = await countCachedUrls(getPocketPack(cityId).clipUrls)
    if (ticket === cacheTicket.current) setCachedCount(count)
  }, [cityId])

  const releaseAudio = useCallback(() => {
    ++audioTicket.current
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.onerror = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = null
  }, [])

  const stopAudio = useCallback(() => {
    releaseAudio()
    setPlayingClipUrl(null)
    setSpeaker(null)
  }, [releaseAudio])

  useEffect(() => {
    setCachedCount(0)
    setStatus('')
    stopAudio()
    void refreshCached()
    return () => { ++cacheTicket.current }
  }, [refreshCached, stopAudio])

  useEffect(() => {
    const width = matchMedia('(max-width: 820px)')
    const resize = () => setNarrow(width.matches)
    width.addEventListener('change', resize)
    const onNet = () => setIsOffline(!navigator.onLine)
    const onHide = () => { if (document.hidden) stopAudio() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('online', onNet)
    window.addEventListener('offline', onNet)
    return () => {
      window.removeEventListener('online', onNet)
      window.removeEventListener('offline', onNet)
      width.removeEventListener('change', resize)
      document.removeEventListener('visibilitychange', onHide)
      releaseAudio()
    }
  }, [releaseAudio, stopAudio])

  const playOfflineCapable = (reply: string, prompt?: string) => {
    stopAudio()
    if (playingClipUrl === reply) return
    const ticket = audioTicket.current
    const audio = audioRef.current ??= new Audio()
    setPlayingClipUrl(reply)
    const fail = () => {
      if (ticket !== audioTicket.current) return
      stopAudio()
      setStatus(navigator.onLine ? 'Could not play that phrase. Try again.' : 'Save this city while online to hear the clips offline.')
    }

    const playPart = async (url: string, part: 'prompt' | 'reply') => {
      try {
        let blob: Blob | undefined
        if ('caches' in window) {
          const cache = await caches.open(POCKET_CACHE)
          const hit = await cache.match(url, { ignoreSearch: true })
          if (hit) blob = await hit.blob()
        }
        if (ticket !== audioTicket.current) return
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
        objectUrl.current = blob ? URL.createObjectURL(blob) : null
        audio.src = objectUrl.current || url
        audio.onended = () => {
          if (ticket !== audioTicket.current) return
          if (part === 'prompt') void playPart(reply, 'reply')
          else stopAudio()
        }
        audio.onerror = fail
        setSpeaker(part)
        setStatus('')
        await audio.play()
      } catch { fail() }
    }
    void playPart(prompt || reply, prompt ? 'prompt' : 'reply')
  }

  const changeRecall = (open: boolean) => {
    stopAudio()
    setStatus('')
    setTipsOpen(false)
    setRecalling(open)
    const url = new URL(location.href)
    url.searchParams.set('city', cityId)
    if (open) url.searchParams.set('practice', 'recall')
    else url.searchParams.delete('practice')
    history.replaceState(history.state, '', url)
    if (!open) requestAnimationFrame(() => recallButton.current?.focus())
  }

  const handleSavePack = async () => {
    if (!guided) {
      setStatus('Open the published app to save this pack offline.')
      return
    }
    setSaving(true)
    setStatus(`Saving ${pack.city} street voice clips for offline use…`)
    try {
      const n = await saveCityPackOffline(cityId, (done, total) => {
        setSaveProgress(`Saving ${done}/${total} clips…`)
      })
      setStatus(`${pack.city} is ready. You can play all ${n} clips in airplane mode.`)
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
      setStatus('In Safari, tap Share and then Add to Home Screen. In Chrome, open the menu and choose Install app.')
    }
  }

  const exerciseFirst = recalling && narrow
  const CityHeading = exerciseFirst ? 'h2' : 'h1'
  const cityControls = (
    <div key="city" className="dock-left pocket-dock-left">
      <span className="dock-kicker">POCKET</span>
      <CityHeading className="dock-heading pocket-heading">
        Pocket <em className="heading-italic">survival kit.</em>
      </CityHeading>
      <p className="pocket-sub">Save six exchanges for the next time you lose signal.</p>

      <div className="pocket-city-field">
        <label htmlFor="pocketCitySelect" className="lab-field-label">Choose a city</label>
        <select
          id="pocketCitySelect"
          className="pocket-select"
          value={cityId}
          disabled={saving}
          onChange={e => {
            rememberCity(e.target.value)
            onCityChange(e.target.value)
          }}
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
              ? 'Reconnect to save this city.'
              : cachedCount ? `${cachedCount} of ${pack.clipUrls.length} clips saved. Resume to finish.` : 'Not saved offline'}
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
  )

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
      <section className={recalling ? 'editorial-dock pocket-dock is-recalling' : 'editorial-dock pocket-dock'} aria-label="Pocket survival kit">
        {!exerciseFirst && cityControls}
        <div key="phrases" className="dock-right pocket-dock-right">
          {recalling ? (
            <PocketRecall pack={pack} primary={exerciseFirst} key={cityId} onExit={() => changeRecall(false)} />
          ) : (
            <>
              <div className="pocket-list-header">
                <h2 className="pocket-list-title">{pack.city} survival phrases</h2>
                <span className="pocket-list-lang">{pack.langName}</span>
                <button type="button" className="btn-ghost-link recall-open" ref={recallButton}
                  onClick={() => changeRecall(true)}>Practise from memory</button>
                <label className="pocket-duet">
                  <input type="checkbox" checked={bothSides} onChange={e => {
                    stopAudio()
                    setBothSides(e.target.checked)
                  }} />
                  Hear both sides
                </label>
              </div>

              {bothSides && (
                <p className="pocket-context">Listen for the question, then try the reply. The stops and prices belong to the practice scene.</p>
              )}
              <div id="pocketPhraseGrid" className={bothSides ? 'pocket-phrases-grid is-dialogue' : 'pocket-phrases-grid'}>
                {pack.phrases.map((item, idx) => {
                  const isThisPlaying = isPlayingClip && playingClipUrl === item.modelClip
                  return (
                    <article key={`${cityId}-${idx}`} className="pocket-phrase-cell">
                      <span className="col-num">0{idx + 1}</span>
                      <div className="pocket-cell-copy">
                        {bothSides && (
                          <div className={isThisPlaying && speaker === 'prompt' ? 'pocket-speaking' : ''}>
                            <p className="pocket-cell-phrase" lang={tag(pack.lang) + '-Latn'}>{item.vendorLatin}</p>
                            <p className="pocket-cell-meaning">{item.vendorMeaning}</p>
                          </div>
                        )}
                        <p lang={tag(pack.lang) + '-Latn'} className={`pocket-cell-phrase ${bothSides && isThisPlaying && speaker === 'reply' ? 'pocket-speaking' : ''}`}>{item.sayPhonetic}</p>
                        <p className="pocket-cell-meaning">{item.english}</p>
                        {item.scene === 'pharmacy' && item.step === 1 && (
                          <p className="pocket-cell-meaning">Example only. Check your own instructions with a pharmacist.</p>
                        )}
                      </div>
                      <div className="pocket-cell-controls">
                        <button
                          type="button"
                          className={`wave-play-btn ${isThisPlaying ? 'is-playing' : ''}`}
                          onClick={() => playOfflineCapable(item.modelClip, bothSides ? item.vendorClip : undefined)}
                          aria-label={`${isThisPlaying ? 'Stop' : 'Play'} ${bothSides ? 'both sides of ' : ''}${item.sayPhonetic}`}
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
                          onClick={() => { stopAudio(); setBigCard({
                            headerLabel: `${pack.langName} · ${pack.city}${item.scene === 'pharmacy' ? ' · Practice dialogue' : ''}`,
                            nativeText: item.sayNative,
                            phoneticText: item.sayPhonetic,
                            englishText: item.english,
                            langTag: tag(pack.lang),
                            clipUrl: item.modelClip
                          }) }}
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
            </>
          )}
          {tipsOpen && (
            <div className="editorial-tips pocket-tips-drawer">
              <p><strong>{pack.city} ({pack.area})</strong> · {pack.greeting}</p>
              <p>{pack.fareTip}</p>
              <p>{pack.upiTip}</p>
              <p>In India, dial <strong>112</strong> for police, fire or an ambulance.
                {' '}<a href="https://www.mha.gov.in/scheme/dial-112-emergency-response-support-system-erss" target="_blank" rel="noopener">Emergency service information</a>
              </p>
              <p>Pharmacy conversations are language practice. Ask a pharmacist about your own medicine.</p>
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
        {exerciseFirst && cityControls}
      </section>

      <CounterCardDialog
        open={Boolean(bigCard)}
        headerLabel={bigCard?.headerLabel || `${pack.langName} · ${pack.city}`}
        nativeText={bigCard?.nativeText || ''}
        phoneticText={bigCard?.phoneticText || ''}
        englishText={bigCard?.englishText || ''}
        langTag={bigCard?.langTag || 'hi'}
        onPlay={() => { if (bigCard) playOfflineCapable(bigCard.clipUrl) }}
        onClose={() => { stopAudio(); setBigCard(null) }}
      />
    </div>
  )
}
