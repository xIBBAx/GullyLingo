import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CinematicStage } from '../stage/CinematicStage'
import { POCKET_CITIES, getPocketPack } from '../pocket-packs.js'
import { languages } from '../languages.js'
import { guidesFor } from '../scene-hints'
import { PocketRecall, type RecallScene } from './PocketRecall'
import { CounterCardDialog } from './Dialogs'
import { PACK_UPDATED, audioSize, readLessonClip, savedHintsFor, countCachedUrls, storedPacks, rememberCity, saveCityPackOffline, type BeforeInstallPromptEvent } from './pocketOffline'
import type { HintLangCode, LangCode, SceneId } from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)

type Practice = 'recall' | 'listen' | 'reply' | null

interface PocketPanelProps {
  hints: HintLangCode
  onHints: (lang: HintLangCode) => void
  guided: boolean
  cityId: string
  onCityChange: (city: string, savedHints?: HintLangCode) => void
  installPromptEvent: BeforeInstallPromptEvent | null
  headerOverlay?: React.ReactNode
  onClearInstallPrompt: () => void
  onPracticeScene: (sceneId: SceneId, lang: LangCode) => void
}

export const PocketPanel: React.FC<PocketPanelProps> = ({
  guided,
  hints,
  onHints,
  cityId,
  onCityChange,
  installPromptEvent,
  headerOverlay,
  onClearInstallPrompt,
  onPracticeScene
}) => {
  const pack = useMemo(() => getPocketPack(cityId, hints), [cityId, hints])
  const [inventory, setInventory] = useState<{
    cityId: string, hints: HintLangCode, cachedCount: number, cachedHints: number, cachedScene: number
  } | null>(null)
  const current = inventory?.cityId === cityId && inventory.hints === hints ? inventory : null
  const { cachedCount, cachedHints, cachedScene } = current ?? { cachedCount: 0, cachedHints: 0, cachedScene: 0 }
  const [available, setAvailable] = useState<string[]>([])
  const [playError, setPlayError] = useState<{ clip: string; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveProgress, setSaveProgress] = useState('')
  const [status, setStatus] = useState('')
  const [isOffline, setIsOffline] = useState(!navigator.onLine)
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 820px)').matches)
  const [practice, setPractice] = useState<Practice>(() => {
    const mode = new URL(location.href).searchParams.get('practice')
    return mode === 'listen' || mode === 'recall' || (mode === 'reply' && pack.hintCode) ? mode : null
  })
  // A direct exercise link should only load its own film, including on first paint.
  function openingScene(mode: Practice): RecallScene | null {
    if (mode !== 'listen' && mode !== 'reply') return null
    const { scene, step } = pack.phrases[0]
    return { id: scene as SceneId, step, speaking: false }
  }
  const [scene, setScene] = useState<RecallScene | null>(() => openingScene(practice))
  const listening = practice === 'listen'
  const fromHint = practice === 'reply' && Boolean(pack.hintCode)
  const replyButton = useRef<HTMLButtonElement>(null)
  const recalling = practice !== null
  const listenButton = useRef<HTMLButtonElement>(null)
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
    meaning: string
    meaningLang: string
    langTag: string
    clipUrl: string
  } | null>(null)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioTicket = useRef(0)
  const cacheTicket = useRef(0)
  const objectUrl = useRef<string | null>(null)
  const citySaved = cachedCount === pack.clipUrls.length
  const hintsSaved = cachedHints === pack.hintClips.length
  const scenesSaved = citySaved && cachedScene === pack.sceneClips.length
  const fullySaved = scenesSaved && hintsSaved
  const totalClips = pack.downloadClips.length
  const savedClips = cachedCount + cachedHints + cachedScene
  const alternative = isOffline && current && !citySaved && POCKET_CITIES.find(city =>
    city.id !== cityId && available.includes(city.id))
  const selectCity = (id: string) => {
    rememberCity(id)
    onCityChange(id)
  }

  async function openSaved(city: string) {
    const address = location.href
    const savedHints = await savedHintsFor(city)
    if (location.href !== address) return
    rememberCity(city)
    onCityChange(city, savedHints)
  }

  const refreshCached = useCallback(async () => {
    const ticket = ++cacheTicket.current
    const [cachedCount, cachedHints, cachedScene] = await Promise.all([
      countCachedUrls(pack.clipUrls),
      pack.hintClips.length ? countCachedUrls(pack.hintClips) : 0,
      countCachedUrls(pack.sceneClips)
    ])
    if (ticket !== cacheTicket.current) return
    setInventory({ cityId, hints, cachedCount, cachedHints, cachedScene })
  }, [cityId, hints, pack])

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
    setInventory(null)
    setStatus('')
    setPlayError(null)
    stopAudio()
    void refreshCached()
    const update = () => { void refreshCached() }
    window.addEventListener(PACK_UPDATED, update)
    window.addEventListener('pageshow', update)
    return () => {
      ++cacheTicket.current
      window.removeEventListener(PACK_UPDATED, update)
      window.removeEventListener('pageshow', update)
    }
  }, [refreshCached, stopAudio])

  useEffect(() => {
    let generation = 0
    const refresh = () => {
      const ticket = ++generation
      void storedPacks().then(packs => {
        if (generation === ticket) setAvailable(packs.map(p => p.id))
      }).catch(() => { if (generation === ticket) setAvailable([]) })
    }
    refresh()
    window.addEventListener(PACK_UPDATED, refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      ++generation
      window.removeEventListener(PACK_UPDATED, refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])

  useEffect(() => {
    const width = matchMedia('(max-width: 820px)')
    const resize = () => setNarrow(width.matches)
    width.addEventListener('change', resize)
    const onNet = () => {
      setIsOffline(!navigator.onLine)
      setStatus(previous => previous.startsWith('Reconnect to finish saving.') || previous.startsWith('Back online.') ? '' : previous)
    }
    const onHide = () => { if (document.hidden) stopAudio() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('online', onNet)
    window.addEventListener('offline', onNet)
    window.addEventListener('focus', onNet)
    window.addEventListener('pageshow', onNet)
    return () => {
      window.removeEventListener('online', onNet)
      window.removeEventListener('offline', onNet)
      window.removeEventListener('focus', onNet)
      window.removeEventListener('pageshow', onNet)
      width.removeEventListener('change', resize)
      document.removeEventListener('visibilitychange', onHide)
      releaseAudio()
    }
  }, [releaseAudio, stopAudio])

  const playOfflineCapable = (reply: string, prompt?: string) => {
    stopAudio()
    setPlayError(null)
    if (playingClipUrl === reply) return
    const ticket = audioTicket.current
    const audio = audioRef.current ??= new Audio()
    setPlayingClipUrl(reply)
    const fail = () => {
      if (ticket !== audioTicket.current) return
      stopAudio()
      setPlayError({
        clip: reply,
        message: navigator.onLine ? 'Could not play this phrase. Try again.'
          : 'No audio for this phrase offline. Save the city when you reconnect.'
      })
    }

    const playPart = async (url: string, part: 'prompt' | 'reply') => {
      try {
        const bytes = await readLessonClip(url)
        if (ticket !== audioTicket.current) return
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
        objectUrl.current = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
        audio.src = objectUrl.current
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

  const changePractice = (next: Practice) => {
    stopAudio()
    setStatus('')
    setTipsOpen(false)
    setPlayError(null)
    setPractice(next)
    setScene(openingScene(next))
    const url = new URL(location.href)
    url.searchParams.set('city', cityId)
    url.searchParams.delete('gap')
    if (next) url.searchParams.set('practice', next)
    else url.searchParams.delete('practice')
    history.replaceState(history.state, '', url)
    const opener = listening ? listenButton : fromHint ? replyButton : recallButton
    if (!next) requestAnimationFrame(() => opener.current?.focus())
  }

  // A change of city can put the two voices in the same language.
  useEffect(() => {
    if (practice === 'reply' && !pack.hintCode) changePractice(null)
  }, [practice, pack.hintCode])

  const handleSavePack = async () => {
    if (!guided) {
      setStatus('Open the published app to save this pack offline.')
      return
    }
    if (!current || fullySaved || saving) return
    setSaving(true)
    setStatus('')
    try {
      await saveCityPackOffline(cityId, (done, total) => {
        setSaveProgress(`Saving ${done}/${total} clips…`)
      }, hints)
      setInventory({ cityId, hints, cachedCount: pack.clipUrls.length,
        cachedHints: pack.hintClips.length, cachedScene: pack.sceneClips.length })
    } catch (err) {
      await refreshCached()
      setStatus(err instanceof Error && err.name === 'Error' && err.message
        ? err.message : 'Check your connection and available storage, then save again.')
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
      <CityHeading className="dock-heading pocket-heading">
        Take {pack.langName} offline.
      </CityHeading>
      <p className="pocket-sub">{isOffline && !current ? 'Your six exchanges and three practice scenes.'
        : isOffline && !hintsSaved && !listening
        ? 'Read the ' + pack.hintName + ' line and try it in ' + pack.langName + '.'
        : pack.hintCode && !listening
        ? `Listen in ${pack.hintName}, then say it in ${pack.langName}.`
        : 'Save six exchanges before you lose signal.'}</p>

      <div className="pocket-options">
        <div className="pocket-city-field">
          <label htmlFor="pocketCitySelect" className="lab-field-label">Choose a city</label>
          <select
            id="pocketCitySelect"
            className="pocket-select"
            value={cityId}
            disabled={saving}
            onChange={e => selectCity(e.target.value)}
          >
            {POCKET_CITIES.map(c => (
              <option key={c.id} value={c.id}>{c.city}{c.id !== cityId && available.includes(c.id) ? ' · saved' : ''}</option>
            ))}
          </select>
        </div>
        {!listening && (
          <div className="pocket-city-field">
            <label htmlFor="pocketHintSelect" className="lab-field-label">Hints in</label>
            <select id="pocketHintSelect" className="pocket-select" value={hints} disabled={saving}
              onChange={e => onHints(e.target.value as HintLangCode)}>
              <option value="en">English</option>
              {Object.entries(languages).map(([code, [name, native]]) =>
                <option key={code} value={code}>{name}{code !== hints && ` · ${native}`}</option>)}
            </select>
          </div>
        )}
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
          {!current ? 'Checking saved audio…'
            : fullySaved ? 'Saved offline (' + savedClips + '/' + totalClips + ' clips) · All three scenes'
            : citySaved && !hintsSaved
              ? pack.langName + ' saved. ' + cachedHints + ' of 6 ' + pack.hintName + ' replies saved.'
              : citySaved
                ? 'Six exchanges saved. ' + (isOffline ? 'Reconnect to add all three scenes.' : 'Add the rest of the scene audio.')
                : isOffline ? 'You can read these phrases. Reconnect to save the audio.'
                  : savedClips ? savedClips + ' of ' + totalClips + ' clips saved. Resume to finish.'
                    : 'Six exchanges and three scenes · ' + audioSize(pack.downloadClips, pack.lang) + ' of audio'}
        </span>
      </p>

      <div className="pocket-cta-stack">
        <button
          type="button"
          id="saveCityOfflineBtn"
          className={`btn-primary-arch ${fullySaved ? 'is-saved' : ''}`}
          disabled={!current || saving || fullySaved}
          onClick={() => {
            // If the device reconnects silently, honour the action displayed.
            // Checking the connection or opening a city must never start a save.
            const offline = !navigator.onLine
            setIsOffline(offline)
            if (alternative) void openSaved(alternative.id)
            else if (offline) setStatus('Reconnect to finish saving. You can still read all six exchanges.')
            else if (isOffline) setStatus('Back online. You can save the remaining audio now.')
            else void handleSavePack()
          }}
        >
          {!alternative && <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 4v11" />
            <path d="M7.5 11.5L12 16l4.5-4.5" />
            <path d="M5 19.5h14" />
          </svg>}
          <span>
            {saving
              ? (saveProgress || 'Saving…')
              : fullySaved ? 'Saved offline ✓'
                : alternative ? `Open saved ${alternative.city}`
                  : isOffline && current ? 'Check connection'
                  : citySaved && !hintsSaved ? 'Save ' + pack.hintName + ' replies'
                    : citySaved ? 'Add scene audio'
                      : savedClips ? 'Resume download' : 'Save city pack offline'}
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
        sceneId={scene?.id ?? 'pocket'}
        stageVariant="pocket"
        showSubtitle={false}
        animState={isPlayingClip || scene?.speaking ? 'speaking' : 'idle'}
        step={scene?.step ?? 0}
        isPlayingAudio={isPlayingClip || Boolean(scene?.speaking)}
        headerOverlay={headerOverlay}
      />

      {/* FULL-WIDTH WARM-PAPER POCKET SURVIVAL DOCK (MATCHING DEFINITIVE DESKTOP & MOBILE MOCKUPS) */}
      <section className={recalling ? 'editorial-dock pocket-dock is-recalling' : 'editorial-dock pocket-dock'} aria-label="Pocket survival kit">
        {!exerciseFirst && cityControls}
        <div key="phrases" className="dock-right pocket-dock-right">
          {recalling ? (
            <PocketRecall pack={pack} primary={exerciseFirst} fromHint={fromHint}
              key={fromHint ? cityId + hints : cityId}
              listenFirst={listening} hints={hints} saving={saving} onHints={onHints} onStage={setScene}
              onExit={() => changePractice(null)} />
          ) : (
            <>
              <div className="pocket-list-header">
                <h2 className="pocket-list-title">{pack.city} phrases</h2>
                <div className="pocket-drills">
                  {pack.hintName && (
                    <button type="button" className="btn-ghost-link recall-open" ref={replyButton}
                      onClick={() => changePractice('reply')}>{pack.hintName} to {pack.langName}</button>
                  )}
                  <button type="button" className="btn-ghost-link recall-open" ref={listenButton}
                    onClick={() => changePractice('listen')}>Listen first</button>
                  <button type="button" className="btn-ghost-link recall-open" ref={recallButton}
                    onClick={() => changePractice('recall')}>Practise from memory</button>
                </div>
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
                  const meaning = item.hint?.text || item.english
                  const meaningLang = pack.hintCode ? tag(pack.hintCode) : 'en'
                  const isThisPlaying = isPlayingClip && playingClipUrl === item.modelClip
                  return (
                    <article key={`${cityId}-${idx}`} className="pocket-phrase-cell">
                      <span className="col-num" aria-hidden="true">0{idx + 1}</span>
                      <div className="pocket-cell-copy">
                        {bothSides && (
                          <div className={isThisPlaying && speaker === 'prompt' ? 'pocket-speaking' : ''}>
                            <p className="pocket-cell-phrase" lang={tag(pack.lang) + '-Latn'}>{item.vendorLatin}</p>
                            <p lang={tag(hints)} className="pocket-cell-meaning">{hints === 'en'
                              ? item.vendorMeaning : guidesFor(item.scene as SceneId, hints, item.step).meaning}</p>
                          </div>
                        )}
                        <p lang={tag(pack.lang) + '-Latn'} className={`pocket-cell-phrase ${bothSides && isThisPlaying && speaker === 'reply' ? 'pocket-speaking' : ''}`}>{item.sayPhonetic}</p>
                        <p lang={meaningLang} className="pocket-cell-meaning">{meaning}</p>
                        {!bigCard && playError?.clip === item.modelClip &&
                          <p role="status" className="pocket-cell-meaning">{playError.message}</p>}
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
                          onClick={() => { stopAudio(); setPlayError(null); setBigCard({
                            headerLabel: `${pack.langName} · ${pack.city}${item.scene === 'pharmacy' ? ' · Practice dialogue' : ''}`,
                            nativeText: item.sayNative,
                            phoneticText: item.sayPhonetic,
                            meaning, meaningLang,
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
                onClick={() => onPracticeScene(pack.phrases[0].scene as SceneId, pack.lang as LangCode)}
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
        meaning={bigCard?.meaning || ''}
        meaningLang={bigCard?.meaningLang || 'en'}
        langTag={bigCard?.langTag || 'hi'}
        playing={isPlayingClip && playingClipUrl === bigCard?.clipUrl}
        message={playError?.clip === bigCard?.clipUrl ? playError?.message : undefined}
        onPlay={() => { if (bigCard) playOfflineCapable(bigCard.clipUrl) }}
        onClose={() => { stopAudio(); setPlayError(null); setBigCard(null) }}
      />
    </div>
  )
}
