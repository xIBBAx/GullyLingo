import React, { useEffect, useRef, useState } from 'react'
import { languages } from '../languages.js'
import scannedCardsData from '../scanned-cards.json'
import type { LangCode, SceneId } from '../types/gullylingo'

const tag = (code: string) => (code === 'od' ? 'or' : code)

export interface ScannedMenuItem {
  name: string
  price: number
  orderLine?: string
  romanGuide?: string
}

export interface ScannedMenuCard {
  id: string
  sceneId?: SceneId
  city?: string
  label?: string
  title: string
  items: ScannedMenuItem[]
  blockCount?: number
  latencyMs?: number
  pipeline?: string
}

interface ApiClientLike {
  isLive: () => boolean
  postJson: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number; cache: string }>
  postBlob: (route: string, blob: Blob, qs?: string, timeoutMs?: number) => Promise<{ data: Record<string, unknown>; latencyMs: number }>
  fetchWav: (route: string, payload: unknown, timeoutMs?: number) => Promise<{ blob: Blob; latencyMs: number; cache: string }>
}

interface MenuScannerModalProps {
  open: boolean
  api: ApiClientLike
  isLive: boolean
  initialLang: LangCode
  onClose: () => void
  onPlayBlobUrl: (url: string) => void
  onContinue: (sceneId: SceneId, lang: LangCode) => void
}

function buildLocalPhrase(item: ScannedMenuItem, lang: LangCode): { spoken: string; native: string; english: string } {
  const name = item.name
  const english = `One ${name.toLowerCase()}, please.`
  const phoneticByLang: Record<LangCode, string> = {
    kn: `Ondu ${name.toLowerCase()} kodi.`,
    hi: `Ek ${name.toLowerCase()} dijiye.`,
    mr: `Ek ${name.toLowerCase()} dya.`,
    ta: `Oru ${name.toLowerCase()} kodunga.`,
    te: `Oka ${name.toLowerCase()} ivvandi.`,
    ml: `Oru ${name.toLowerCase()} tharoo.`,
    bn: `Ekta ${name.toLowerCase()} din.`,
    gu: `Ek ${name.toLowerCase()} aapo.`,
    pa: `Ikk ${name.toLowerCase()} dio ji.`,
    od: `Gote ${name.toLowerCase()} diantu.`
  }
  const nativeByLang: Record<LangCode, string> = {
    kn: `ಒಂದು ${name} ಕೊಡಿ.`,
    hi: `एक ${name} दीजिए।`,
    mr: `एक ${name} द्या.`,
    ta: `ஒரு ${name} கொடுங்க.`,
    te: `ఒక ${name} ఇవ్వండి.`,
    ml: `ഒരു ${name} തരൂ.`,
    bn: `একটা ${name} দিন।`,
    gu: `એક ${name} આપો.`,
    pa: `ਇੱਕ ${name} ਦਿਓ ਜੀ।`,
    od: `ଗୋଟେ ${name} ଦିଅନ୍ତୁ।`
  }
  return {
    spoken: item.romanGuide || phoneticByLang[lang] || phoneticByLang.hi,
    native: item.orderLine || nativeByLang[lang] || nativeByLang.hi,
    english
  }
}

export const MenuScannerModal: React.FC<MenuScannerModalProps> = ({
  open,
  api,
  isLive,
  initialLang,
  onClose,
  onPlayBlobUrl,
  onContinue
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const camInputRef = useRef<HTMLInputElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const camStreamRef = useRef<MediaStream | null>(null)

  const scanSeq = useRef(0)
  const cameraSeq = useRef(0)
  const speechSeq = useRef(0)
  const [scanLang, setScanLang] = useState<LangCode | null>(null)
  const [round, setRound] = useState<'browse' | 'choose' | 'price' | 'done'>('browse')
  const [attempt, setAttempt] = useState('')
  const [price, setPrice] = useState('')
  const roundHeading = useRef<HTMLHeadingElement>(null)
  const [pdf, setPdf] = useState(false)
  const sampleCards = scannedCardsData as ScannedMenuCard[]
  const [sampleIdx, setSampleIdx] = useState(0)
  const [activeCard, setActiveCard] = useState<ScannedMenuCard>(() => sampleCards[0])
  const [selectedItemIdx, setSelectedItemIdx] = useState(0)
  const [targetLang, setTargetLang] = useState<LangCode>(initialLang)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [scanState, setScanState] = useState<'ready' | 'loading' | 'empty' | 'error'>('ready')
  const [statusMessage, setStatusMessage] = useState('')
  const [hearing, setHearing] = useState(false)
  const [liveTranslation, setLiveTranslation] = useState<{ spoken: string; native: string; english: string } | null>(null)

  const stopCamera = () => {
    cameraSeq.current++
    camStreamRef.current?.getTracks().forEach(t => t.stop())
    camStreamRef.current = null
    setCameraActive(false)
  }

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (open && !dlg.open) {
      setTargetLang(initialLang)
      setRound('browse')
      setAttempt('')
      setStatusMessage('')
      dlg.showModal()
    }
    else if (!open && dlg.open) {
      scanSeq.current++
      speechSeq.current++
      stopCamera()
      setHearing(false)
      setScanState('ready')
      setActiveCard(sampleCards[sampleIdx])
      setSelectedItemIdx(0)
      setScanLang(null)
      setPreviewUrl(null)
      dlg.close()
    }
  }, [open])

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    dlg.setAttribute('closedby', 'any')
    let pressedOutside = false
    const isInside = (x: number, y: number) => {
      const r = dlg.getBoundingClientRect()
      return r.top <= y && y <= r.bottom && r.left <= x && x <= r.right
    }
    const onCancel = (e: Event) => { e.preventDefault(); stopCamera(); onClose() }
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = e.target === dlg && !isInside(e.clientX, e.clientY)
    }
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && e.target === dlg && !isInside(e.clientX, e.clientY)) {
        stopCamera()
        onClose()
      }
      pressedOutside = false
    }
    dlg.addEventListener('cancel', onCancel)
    dlg.addEventListener('pointerdown', onPointerDown)
    dlg.addEventListener('pointerup', onPointerUp)
    return () => {
      dlg.removeEventListener('cancel', onCancel)
      dlg.removeEventListener('pointerdown', onPointerDown)
      dlg.removeEventListener('pointerup', onPointerUp)
    }
  }, [onClose])

  useEffect(() => {
    return () => {
      stopCamera()
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  useEffect(() => {
    if (!open) return
    const dlg = dialogRef.current
    if (dlg) dlg.scrollTop = 0
    if (round !== 'browse') roundHeading.current?.focus()
  }, [round, open])

  const selectedItem = activeCard.items[selectedItemIdx] || activeCard.items[0]
  const localItem = (it: ScannedMenuItem) => scanLang === targetLang ? it : { name: it.name, price: it.price }
  const fallbackPhrase = selectedItem ? buildLocalPhrase(localItem(selectedItem), targetLang) : { spoken: '', native: '', english: '' }
  const displayPhrase = liveTranslation || fallbackPhrase

  // Live Mayura translate + spoken Romanization when switching item or language while Live API is active
  useEffect(() => {
    setLiveTranslation(null)
    speechSeq.current++
    setHearing(false)
    if (!open || !selectedItem || !isLive || scanState !== 'ready') return
    if (scanLang === targetLang && selectedItem.orderLine && selectedItem.romanGuide) return
    let cancelled = false
    const english = `One ${selectedItem.name}, please.`
    api.postJson('translate', { text: english, target: targetLang, source: 'en' })
      .then(async tr => {
        if (cancelled) return
        const native = String(tr.data?.translated || '')
        if (!native) return
        let spoken = fallbackPhrase.spoken
        try {
          const tl = await api.postJson('transliterate', { text: native, source: targetLang, target: 'en', spoken: true })
          if (!cancelled && tl.data?.romanized) spoken = String(tl.data.romanized)
        } catch {}
        if (!cancelled) setLiveTranslation({ spoken, native, english })
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [open, selectedItem, targetLang, isLive, scanLang, scanState])

  const runLiveScan = async (blob: Blob, filename: string) => {
    const ticket = ++scanSeq.current
    if (!blob.size || blob.size > 4_000_000 || !['image/png','image/jpeg','image/webp','application/pdf'].includes(blob.type)) {
      setScanState('error')
      setStatusMessage('Choose a PNG, JPEG, WebP or PDF up to 4 MB.')
      return
    }
    setPdf(blob.type === 'application/pdf')
    setPreviewUrl(URL.createObjectURL(blob))
    setScanState('loading')
    setStatusMessage('Reading the menu…')

    if (!isLive) {
      setScanState('error')
      setStatusMessage('Live Document AI photo parsing requires the Live Sarvam API. Tap “Try sample” to explore verified Document AI boards right now!')
      return
    }

    try {
      const { data, latencyMs } = await api.postBlob(
        'scan-menu',
        blob,
        `?name=${encodeURIComponent(filename)}&lang=en-IN&targetLang=${encodeURIComponent(targetLang)}`,
        90000
      )
      if (ticket !== scanSeq.current) return
      setScanLang(targetLang)
      const items = Array.isArray(data.items) ? (data.items as ScannedMenuItem[]).filter(
        it => typeof it?.name === 'string' && it.name.trim() && Number.isFinite(it.price) && it.price >= 0
      ) : []
      if (!items.length) {
        setActiveCard({ id: String(data.jobId || Date.now()), title: String(data.title || filename), items: [] })
        setScanState('empty')
        setStatusMessage('Document AI did not detect priced menu lines in this image. Try a clearer menu photo or tap “Try sample”.')
        return
      }
      setActiveCard({
        id: String(data.jobId || Date.now()),
        sceneId: 'chai',
        city: 'Your Photo',
        label: String(data.title || filename),
        title: String(data.title || filename),
        items,
        blockCount: Number(data.blockCount || items.length),
        latencyMs: Number(data.latencyMs || latencyMs),
        pipeline: 'Live Sarvam Document AI'
      })
      setSelectedItemIdx(0)
      setScanState('ready')
      setStatusMessage(`Extracted ${items.length} items in ${Number(data.latencyMs || latencyMs)} ms.`)
    } catch (err) {
      if (ticket !== scanSeq.current) return
      setScanState('error')
      setStatusMessage((err as { status?: number }).status === 429
        ? 'Hourly live photo scan quota reached—tap “Try sample” to practise verified Document AI menus!'
        : 'Could not read that photo right now. Upload a clear PNG, JPG, WebP, or PDF up to 4 MB.')
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    stopCamera()
    runLiveScan(file, file.name)
    e.target.value = ''
  }

  const handleOpenCamera = async () => {
    stopCamera()
    const ticket = ++cameraSeq.current
    setStatusMessage('')
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (ticket !== cameraSeq.current || !dialogRef.current?.open) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        camStreamRef.current = stream
        setCameraActive(true)
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream
            videoRef.current.play().catch(() => {})
          }
        })
        return
      } catch {
        // Fallback to native mobile camera file input
      }
    }
    if (ticket === cameraSeq.current) camInputRef.current?.click()
  }

  const handleCaptureCameraFrame = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')?.drawImage(v, 0, 0)
    stopCamera()
    const ticket = cameraSeq.current
    c.toBlob(blob => {
      if (blob && ticket === cameraSeq.current && dialogRef.current?.open) runLiveScan(blob, 'camera-menu.jpg')
    }, 'image/jpeg', 0.88)
  }

  const handleTrySample = () => {
    scanSeq.current++
    setScanLang(null)
    stopCamera()
    if (previewUrl) { URL.revokeObjectURL(previewUrl); setPreviewUrl(null) }
    const nextIdx = (sampleIdx + 1) % sampleCards.length
    setSampleIdx(nextIdx)
    setActiveCard(sampleCards[nextIdx])
    setSelectedItemIdx(0)
    setScanState('ready')
    setStatusMessage('')
  }

  const handleHearLive = async () => {
    if (!selectedItem || hearing) return
    if (!isLive) {
      setStatusMessage('Live custom voice playback requires the Live Sarvam API—read the spoken pronunciation above!')
      return
    }
    const ticket = ++speechSeq.current
    setHearing(true)
    setStatusMessage('Synthesizing live voice via Sarvam’s latest TTS model…')
    try {
      const { blob, latencyMs, cache } = await api.fetchWav('say-custom', {
        text: displayPhrase.native.slice(0, 120),
        lang: targetLang,
        mode: 'street'
      })
      if (ticket !== speechSeq.current) return
      const u = URL.createObjectURL(blob)
      onPlayBlobUrl(u)
      setTimeout(() => URL.revokeObjectURL(u), 30000)
      setStatusMessage(`Played live (${latencyMs} ms${cache === 'hit' ? ' · cache hit' : ''}).`)
    } catch (err) {
      if (ticket !== speechSeq.current) return
      setStatusMessage((err as { status?: number }).status === 429
        ? 'Hourly live TTS quota reached.'
        : 'Voice unavailable right now.')
    } finally {
      if (ticket === speechSeq.current) setHearing(false)
    }
  }

  const visibleItems = activeCard.items
  const alternatives = visibleItems.filter(item => item.name !== selectedItem?.name).slice(0, 2)
  const choices = [...alternatives]
  if (selectedItem) choices.splice((selectedItemIdx + 1) % (choices.length + 1), 0, selectedItem)
  const startRound = () => {
    stopCamera()
    setAttempt('')
    setStatusMessage('')
    setPrice('')
    setRound(choices.length > 1 ? 'choose' : 'price')
  }

  return (
    <dialog ref={dialogRef} id="menuScannerDialog" className="editorial-dialog scanner-modal" aria-labelledby="scannerModalTitle">
      <div className="scanner-modal-head">
        <div>
          <h2 id="scannerModalTitle">{round === 'browse' ? 'Scan a street menu' : 'Practise your order'}</h2>
          <p className="scanner-modal-sub">{round === 'browse' ? 'Turn a menu photo into an ordering round.' : languages[targetLang][0]}</p>
        </div>
        <button type="button" className="modal-x-btn" onClick={() => { stopCamera(); onClose() }} aria-label="Close menu scanner">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {round !== 'browse' && selectedItem ? (
        <section className="order-round">
          <h3 ref={roundHeading} tabIndex={-1}>
            {round === 'choose' ? 'Which line asks for ' + selectedItem.name + '?' :
             round === 'price' ? 'How many rupees for ' + selectedItem.name + '?' : 'Order complete'}
          </h3>
          {round === 'choose' ? (
            <div className="extracted-list">
              {choices.map((it, i) => {
                const correct = it === selectedItem
                const line = correct ? displayPhrase : buildLocalPhrase(localItem(it), targetLang)
                return <button className="extracted-row" type="button" key={i} onClick={() => {
                  if (!correct) { setAttempt('That asks for ' + it.name + '. Try again.'); return }
                  setAttempt('')
                  setRound('price')
                }}>
                  <span lang={tag(targetLang)}>{line.native}</span><span>{line.spoken}</span>
                </button>
              })}
            </div>
          ) : (
            <>
              <p lang={tag(targetLang)}>{displayPhrase.native}</p>
              <p>{displayPhrase.spoken}</p>
              {round === 'price' ? (
                <form className="order-price" onSubmit={e => {
                  e.preventDefault()
                  const amount = price.trim().replace(/^₹\s*/, '').replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g,
                    digit => String((digit.charCodeAt(0) - 0x0966) % 128))
                  if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || Number(amount) !== selectedItem.price) {
                    setAttempt('Check the price on the menu and try again.')
                    return
                  }
                  setAttempt('')
                  setRound('done')
                }}>
                  <input aria-label="Price in rupees" inputMode="decimal" required value={price} maxLength={12}
                    placeholder="₹" onChange={e => setPrice(e.target.value)} />
                  <button type="submit" className="btn-primary-arch">Check price</button>
                </form>
              ) : <p className="ordering-phrase-box">{selectedItem.name} · ₹{selectedItem.price}</p>}
            </>
          )}
          <p role="status">{attempt || statusMessage}</p>
          <div className="order-price">
            {isLive && <button type="button" className="btn-secondary-arch" disabled={hearing}
              onClick={handleHearLive}>Hear the order</button>}
            <button type="button" className="lab-view-report-btn" onClick={() => {
              setRound('browse')
              setStatusMessage('')
              requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLButtonElement>('.extracted-row.is-selected')?.focus())
            }}>Back to menu</button>
            {round === 'done' && <button type="button" className="btn-primary-arch"
              onClick={() => onContinue(activeCard.sceneId || 'chai', targetLang)}>Practise a scene</button>}
          </div>
        </section>
      ) : <div className="scanner-modal-grid">
        {/* LEFT COLUMN: Menu Photo Preview + Upload / Use camera / Try sample */}
        <div className="scanner-left">
          <h3 className="scanner-col-title">Menu photo</h3>

          <div className="menu-photo-frame">
            {cameraActive ? (
              <div className="camera-live-wrap">
                <video ref={videoRef} playsInline muted className="camera-video" />
                <button type="button" className="btn-primary-arch btn-xs camera-snap-btn" onClick={handleCaptureCameraFrame}>
                  Capture menu photo
                </button>
              </div>
            ) : previewUrl && pdf ? (
              <p>PDF menu selected</p>
            ) : previewUrl ? (
              <img src={previewUrl} alt="Uploaded street menu" className="menu-preview-img" />
            ) : (
              /* Authentic warm weathered paper board visual for verified pre-scanned Document AI samples */
              <div className="sample-menu-board" aria-label={`Sample board: ${activeCard.title}`}>
                <div className="sample-paper-slip">
                  {visibleItems.slice(0, 4).map((it, idx) => (
                    <div key={idx} className="sample-slip-row">
                      <span>{it.name}</span>
                      <span>₹{it.price}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <input ref={fileInputRef} id="menuFile" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden onChange={handleFileChange} />
          <input ref={camInputRef} type="file" accept="image/*" capture="environment" hidden onChange={handleFileChange} />

          <div className="scanner-photo-actions">
            <button type="button" className="btn-secondary-arch btn-xs" onClick={() => fileInputRef.current?.click()}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19.5h14" />
              </svg>
              <span>Upload photo</span>
            </button>
            <button type="button" className="btn-secondary-arch btn-xs" onClick={handleOpenCamera}>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8h3l2-2h6l2 2h3v11H4z" />
                <circle cx="12" cy="13.5" r="3.2" />
              </svg>
              <span>Use camera</span>
            </button>
            <button type="button" className="lab-view-report-btn" onClick={handleTrySample}>
              Try sample
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Extracted Items + Language Selector + Your Ordering Phrase + Hear Live + Start Round */}
        <div className="scanner-right">
          <div className="scanner-right-head">
            <div>
              <h3 className="scanner-col-title">Extracted items</h3>
              <p className={`doc-ai-status is-${scanState}`} role="status">
                {scanState === 'loading' && 'Scanning with Document AI…'}
                {scanState === 'ready' && (
                  <>
                    <span className="status-check-dot" aria-hidden="true">✓</span>
                    Document AI · {activeCard.items.length} items found
                  </>
                )}
                {scanState === 'empty' && 'No priced items found'}
                {scanState === 'error' && 'Scan could not complete'}
              </p>
            </div>
            <label htmlFor="scannerTargetLang" className="visually-hidden">Target ordering language</label>
            <select
              id="scannerTargetLang"
              className="scanner-lang-select"
              disabled={scanState === 'loading'}
              value={targetLang}
              onChange={e => setTargetLang(e.target.value as LangCode)}
            >
              {Object.entries(languages).map(([code, [name]]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
          </div>

          {scanState === 'loading' && (
            <div className="scanner-state-box">Reading board layout blocks and prices via Sarvam Document AI…</div>
          )}

          {(scanState === 'empty' || scanState === 'error') && (
            <div className="scanner-state-box is-warn">
              <p>{statusMessage}</p>
              <button type="button" className="btn-secondary-arch btn-xs" onClick={handleTrySample}>
                Load verified sample menu
              </button>
            </div>
          )}

          {scanState === 'ready' && visibleItems.length > 0 && (
            <>
              <div className="extracted-list" role="group" aria-label="Extracted menu items">
                {visibleItems.map((item, idx) => {
                  const selected = idx === selectedItemIdx
                  return (
                    <button
                      key={`${activeCard.id}-${idx}`}
                      type="button"
                      aria-pressed={selected}
                      className={`extracted-row ${selected ? 'is-selected' : ''}`}
                      onClick={() => setSelectedItemIdx(idx)}
                    >
                      <span>{item.name}</span>
                      <span className="extracted-price">₹{item.price}</span>
                    </button>
                  )
                })}
              </div>

              <div className="ordering-phrase-section">
                <h4 className="scanner-col-title">Your ordering phrase</h4>
                <div className="ordering-phrase-box">
                  <p className="ordering-phrase-spoken"><em>{displayPhrase.spoken}</em></p>
                  <p className="ordering-phrase-native" lang={tag(targetLang)}>{displayPhrase.native}</p>
                  <p className="ordering-phrase-eng">{displayPhrase.english}</p>
                </div>
              </div>

              {statusMessage && <p className="dock-notice" role="status">{statusMessage}</p>}

              <div className="scanner-cta-row">
                <button type="button" className="btn-secondary-arch" disabled={hearing} onClick={handleHearLive}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
                    <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" />
                  </svg>
                  <span>{hearing ? 'Speaking…' : 'Hear live'}</span>
                </button>
                <button
                  type="button"
                  className="btn-primary-arch"
                  onClick={startRound}
                >
                  Start ordering round
                </button>
              </div>
            </>
          )}
        </div>
      </div>}
    </dialog>
  )
}
