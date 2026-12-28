import { Choose } from './Choose'
import React, { useMemo, useState } from 'react'
import { StudyListening, type PlaybackProps } from './StudyListening'
import { CinematicStage } from '../stage/CinematicStage'
import fieldStudy from '../field-study.json'
import studyIndex from '../study-index.json'
import { questionId } from '../study-audio.js'
import { ChemistGrid } from './ChemistGrid'
import { PairComparison, requestedPair, type Selection } from './PairComparison'
import { buildFieldReportMarkdown } from '../field-report.js'
import { ReverseVoices } from './ReverseVoices'
import type { StopWatch } from './useStudyPlayback'
import orderResults from '../reversed-pair.json'

type ReportFilter = 'all' | 'chemist' | 'order' | 'timing' | 'codemix' | 'transcription' | 'translation'

const FILTER_TABS: Array<{ id: ReportFilter; label: string }> = [
  { id: 'all', label: 'All findings' },
  { id: 'chemist', label: 'At the chemist' },
  { id: 'timing', label: 'Speech timing' },
  { id: 'order', label: 'Swap languages' },
  { id: 'codemix', label: 'Code-switching' },
  { id: 'transcription', label: 'Transcription' },
  { id: 'translation', label: 'Translation' }
]

const pct1 = (v: number) => `${(Number(v || 0) * 100).toFixed(1)}%`
const tag = (code: string) => (code === 'od' ? 'or' : code)

const clipLanguage = (take: string | null) =>
  fieldStudy.pairs.find(p => take === p.code + '-native' || take === p.code + '-codemix')?.code

// Update the two controls together. Keep unrelated app settings and avoid
// creating a history entry for every arrow-key change in the selectors.
function reportUrl(pair?: Selection, take?: string, study?: 'order' | 'chemist') {
  const url = new URL(location.href)
  if (study) url.searchParams.set('study', study)
  else {
    url.searchParams.delete('study')
    url.searchParams.delete('order')
  }
  if (pair) url.searchParams.set('compare', pair.code + '-' + pair.recognizer)
  else url.searchParams.delete('compare')
  if (take) url.searchParams.set('listen', take)
  else url.searchParams.delete('listen')
  history.replaceState(history.state, '', url)
}

interface BetaFieldReportProps extends PlaybackProps {
  watch: StopWatch
  headerOverlay?: React.ReactNode
  onOpenPause: () => void
  onBackToLab: () => void
  onOpenScanner: () => void
  onOpenAgent: () => void
}

export const BetaFieldReport: React.FC<BetaFieldReportProps> = ({
  headerOverlay, isPlaying, play, stop, watch,
  onBackToLab, onOpenPause,
  onOpenScanner,
  onOpenAgent
}) => {
  const [initial] = useState(requestedPair)
  const [selection, setSelection] = useState<Selection>(() => initial ?? {
    code: clipLanguage(new URLSearchParams(location.search).get('listen')) ?? 'ml',
    recognizer: 'saaras'
  })
  const [filter, updateFilter] = useState<ReportFilter>(() => {
    const query = new URLSearchParams(location.search)
    const study = query.get('study')
    if (!initial && !query.has('listen') && (study === 'order' || study === 'chemist')) return study
    return initial ? 'codemix' : 'all'
  })
  const swap = filter === 'order'
  const [version, remount] = useState(0)
  const setFilter = (next: ReportFilter, take?: string) => {
    if (filter === next && !take) return
    stop()
    setExportStatus('')
    reportUrl(next === 'codemix' ? selection : undefined, take, next === 'order' || next === 'chemist' ? next : undefined)
    updateFilter(next)
    remount(v => v + 1)
  }
  const compare = (pair: Selection) => {
    reportUrl(pair)
    setSelection(pair)
    remount(v => v + 1)
  }
  const [familyFilter, setFamilyFilter] = useState<'all' | 'indo-aryan' | 'dravidian'>('all')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [exportStatus, setExportStatus] = useState('')
  const [hoveredSweep, setHoveredSweep] = useState<string | null>(null)

  // Measure both quiet edges outside the active speech span.
  const silenceRanges = useMemo(() => {
    return fieldStudy.prosodySweep.map(sw => {
      const pads = sw.runs.map(r => Number(r.paddingPct))
      const minPct = Math.min(...pads)
      const maxPct = Math.max(...pads)
      const peakRun = sw.runs.reduce((best, r) => (r.paddingPct > best.paddingPct ? r : best), sw.runs[0])
      return {
        code: sw.code,
        language: sw.language,
        family: sw.family,
        prompt: sw.prompt,
        minPct,
        maxPct,
        peakRun,
        runs: sw.runs
      }
    })
  }, [])

  const twoClauseMeanPad = Number(
    ((fieldStudy.summary.avgPaddingPctNative + fieldStudy.summary.avgPaddingPctCodemix) / 2).toFixed(1)
  )
  const twoClauseCount = fieldStudy.pairs.length * 2

  const filteredPairs = useMemo(
    () => fieldStudy.pairs.filter(p => familyFilter === 'all' || p.family.toLowerCase() === familyFilter),
    [familyFilter]
  )

  const filteredIssues = useMemo(() => {
    if (filter === 'all') return fieldStudy.reproducibleIssues
    return fieldStudy.reproducibleIssues.filter(iss => {
      const hay = `${iss.id} ${iss.title} ${iss.impact}`.toLowerCase()
      if (filter === 'timing') return hay.includes('padding') || hay.includes('silence') || hay.includes('prosody')
      if (filter === 'codemix') return hay.includes('code') || hay.includes('drift') || hay.includes('script')
      if (filter === 'transcription') return hay.includes('saaras') || hay.includes('dictate') || hay.includes('odia') || hay.includes('script')
      if (filter === 'translation') return hay.includes('mayura') || hay.includes('idiom') || hay.includes('translation')
      return true
    })
  }, [filter])

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(swap ? orderResults : fieldStudy, null, 2)], { type: 'application/json' })
    const u = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = u
    a.download = swap ? 'GullyLingo-Voice-Order.json' : 'GullyLingo-Sarvam-Beta-Field-Study.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(u), 15000)
    setExportStatus(swap ? 'Saved the measurements for both language orders.' : 'Downloaded the data for all 44 synthetic clips.')
  }

  const handleDownloadMarkdown = () => {
    const md = buildFieldReportMarkdown()
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const u = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = u
    a.download = 'GullyLingo-Beta-Field-Report.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(u), 15000)
    setExportStatus('Downloaded GullyLingo-Beta-Field-Report.md.')
  }

  const showTimingChart = filter === 'all' || filter === 'timing'
  const hindi = silenceRanges.find(row => row.code === 'hi')
  const hindiTake = hindi && questionId(hindi.code, hindi.peakRun)
  const hindiPause = hindiTake && (studyIndex as Record<string, { skippedMs: number }>)[hindiTake]
  const showCodemixChart = filter === 'all' || filter === 'codemix'
  const selectClip = (take: string) => {
    const code = showCodemixChart && clipLanguage(take)
    const pair = code ? { ...selection, code } : undefined
    if (pair) setSelection(pair)
    // Standalone recording links keep their familiar All findings view.
    const comparing = filter === 'codemix' || selection.recognizer === 'dictate' || !!requestedPair()
    reportUrl(comparing ? pair : undefined, take)
  }

  return (
    <div id="reportView" className="cinema-experience report-experience">
      {/* Slim panoramic Voice Lab studio banner matching definitive Beta Field Report mockups */}
      <CinematicStage
        sceneId="lab"
        stageVariant="lab"
        showSubtitle={false}
        animState="idle"
        step={0}
        isPlayingAudio={false}
        headerOverlay={headerOverlay}
      />

      <section className="report-shell" aria-label="Beta Field Report">
        <div className="report-inner">
          {/* Breadcrumb */}
          <nav className="report-breadcrumb" aria-label="Breadcrumb">
            <button type="button" className="breadcrumb-link" onClick={onBackToLab}>
              Voice Lab
            </button>
            <span aria-hidden="true">/</span>
            <span>Field Report</span>
            <button type="button" className="text-tool report-practice" onClick={onOpenPause}>Test your ear</button>
          </nav>

          {/* Header row: Title | 44 clips · 10 Indian languages || Download JSON | Download Markdown */}
          <header className="report-top-row">
            <div className="report-title-group">
              <h1 className="report-title" tabIndex={-1}><em>{swap ? 'One small tea' : 'Beta Field Report'}</em></h1>
              <span className="hairline-v-tall" aria-hidden="true" />
              <span className="report-meta-subtitle">
                {swap ? 'Two recordings, Punjabi and Odia' : filter === 'chemist' ? '2,420 translations in ten languages'
                  : fieldStudy.summary.totalClipsEvaluated + ' recordings and 2,420 translations in ten languages'}
              </span>
            </div>

            <div className="report-downloads">
              <span aria-hidden="true">Download</span>
              <button type="button" id="downloadFieldJson" className="text-tool" aria-label="Download JSON" onClick={handleDownloadJson}>JSON</button>
              {!swap && <button type="button" id="copyFieldMd" className="text-tool" aria-label="Download Markdown" onClick={handleDownloadMarkdown}>Markdown</button>}
            </div>
          </header>

          {exportStatus && <p className="panel-status" role="status">{exportStatus}</p>}

          {/* Filter controls: Desktop tabs + Mobile dropdown */}
          <div className="report-filter-bar">
            <div className="report-filter-tabs" role="group" aria-label="Filter findings">
              {FILTER_TABS.map(t => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={filter === t.id}
                  className={`report-filter-tab ${filter === t.id ? 'is-active' : ''}`}
                  onClick={() => setFilter(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="report-filter-mobile">
              <Choose id="reportFilterSelect" label="Show" value={filter} onChange={next => setFilter(next as ReportFilter)}
                options={FILTER_TABS.map(t => ({ value: t.id, text: t.label }))} />
            </div>
          </div>

          {(filter === 'all' || filter === 'chemist') && <ChemistGrid />}

          {/* INTERACTIVE DATA-DRIVEN EMPIRICAL CHARTS */}
          {(showTimingChart || showCodemixChart) && (
            <div className={`report-charts-grid ${showTimingChart && showCodemixChart ? 'is-two-col' : 'is-single-col'}`}>
              {showTimingChart && (
                <figure className="report-chart-col timing-figure" data-picture="" aria-labelledby="timingChartTitle">
                  <h2 id="timingChartTitle" className="chart-heading"><em>Quiet edges in short prompts</em></h2>
                  {hindiTake && hindiPause && <>
                    <p>In one Hindi recording, trimming the silence at the end brought the reply forward by {(hindiPause.skippedMs / 1000).toFixed(2)} seconds. The words stayed the same.</p>
                    <button type="button" id="hearHindiPause" className="text-tool" onClick={() => setFilter(filter, hindiTake)}>
                      Hear the Hindi pause
                    </button>
                  </>}
                  <p>Each language has six takes. The bars show the share of time before and after speech. Pick a language to hear the take with the largest share.</p>
                  <div className="range-chart" role="group" aria-label="Share of time outside the speech span">
                    {silenceRanges.map(item => {
                      const leftPct = Math.max(0, Math.min(100, (item.minPct / 60) * 100))
                      const widthPct = Math.min(100 - leftPct, ((item.maxPct - item.minPct) / 60) * 100)
                      const isHovered = hoveredSweep === item.code
                      return (
                        <button type="button"
                          key={item.code}
                          className={`range-row ${isHovered ? 'is-active' : ''}`}
                          onClick={() => setFilter(filter, questionId(item.code, item.peakRun))}
                          onMouseEnter={() => setHoveredSweep(item.code)}
                          onMouseLeave={() => setHoveredSweep(null)}
                          onFocus={() => setHoveredSweep(item.code)}
                          onBlur={() => setHoveredSweep(null)}
                        >
                          <span className="range-lang">{item.language}</span>
                          <span className="range-val">{item.minPct.toFixed(1)}% – {item.maxPct.toFixed(1)}%</span>
                          <span className="range-track" aria-hidden="true">
                            <span className="range-fill" style={{ left: `${leftPct}%`, width: `${widthPct}%` }} />
                          </span>
                          <span className="visually-hidden"> quiet time. Open the recording with the most quiet time.</span>
                        </button>
                      )
                    })}
                    <div className="range-axis" aria-hidden="true">
                      <span className="range-axis-spacer" />
                      <div className="axis-ticks axis-ticks-7">
                        <span>0%</span><span>10%</span><span>20%</span><span>30%</span><span>40%</span><span>50%</span><span>60%</span>
                      </div>
                    </div>
                  </div>
                  <figcaption className="chart-footnote">
                    {hoveredSweep ? (() => {
                      const sel = silenceRanges.find(r => r.code === hoveredSweep)
                      return sel
                        ? <>{sel.language}, <span lang={tag(sel.code)}>{sel.prompt}</span>, {sel.peakRun.paddingMs} ms of {sel.peakRun.clipMs} ms outside speech at {sel.peakRun.pace}× speed and pitch {sel.peakRun.pitch}.</>
                        : ''
                    })() : (
                      <>The {twoClauseCount} longer phrases averaged {twoClauseMeanPad}% quiet time at their edges.</>
                    )}
                  </figcaption>
                </figure>
              )}

              {showCodemixChart && (
                <PairComparison selection={selection} onChange={compare}
                  onOpen={take => { selectClip(take); remount(v => v + 1) }} />
              )}
            </div>
          )}

          {filter === 'order' ? <ReverseVoices watch={watch} /> : filter === 'chemist' ? null :
          <StudyListening key={version} filter={filter} isPlaying={isPlaying} play={play} stop={stop}
            pairCode={filter === 'codemix' || requestedPair() ? selection.code : undefined}
            onSelect={selectClip} />}

          {/* FOCUSED CATEGORY VIEW WHEN FILTERED TO TRANSCRIPTION OR TRANSLATION */}
          {(filter === 'transcription' || filter === 'translation') && (
            <div className="filtered-findings-box">
              {filteredIssues.map(iss => (
                <article key={iss.id} className="finding-row">
                  <span className={`inline-tag ${iss.severity === 'high' ? 'is-warn' : 'is-ok'}`}>{iss.severity.toUpperCase()}</span>
                  <div>
                    <h3>{iss.title}</h3>
                    <p>{iss.impact}</p>
                    <p className="finding-fix"><strong>Try this:</strong> {iss.workaround}</p>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* BOTTOM 3-COLUMN SUMMARY STRIP + View detailed findings */}
          {!swap && <footer className="report-summary-strip">
            <button type="button" className="summary-pill-col" onClick={() => { setFilter('transcription', 'bn-codemix'); setDetailsOpen(true) }}>
              <em>Transcription</em>
              <span>Compare two transcripts</span>
            </button>
            <button type="button" className="summary-pill-col" onClick={() => { setFilter('translation', 'mr-native'); setDetailsOpen(true) }}>
              <em>Translation</em>
              <span>Street idioms changed meaning</span>
            </button>
            <button type="button" className="summary-pill-col" onClick={() => { setFilter('transcription', 'od-native'); setDetailsOpen(true) }}>
              <em>Cross-API</em>
              <span>Odia language-code mismatch</span>
            </button>
            <div className="summary-action-col">
              <button
                type="button"
                id="toggleDetailedFindings"
                className="lab-view-report-btn"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen(v => !v)}
              >
                {detailsOpen ? 'Hide detailed findings' : 'View detailed findings'}
              </button>
            </div>
          </footer>}

          {/* EXPANDABLE DETAILED TABLES, 10-LANGUAGE DIAGNOSTICS & QUICK LINKS TO SCANNER / VENDOR AGENT */}
          {!swap && detailsOpen && (
            <div className="report-detailed-section">
              <div className="band-head">
                <div>
                  <h2 className="chart-heading">Speech results in ten languages</h2>
                  <p className="band-sub">The two transcripts come from the mixed prompt. Mayura translated the separate native line. The highlighted rows mark a different or unknown script. Prism estimated the scores.</p>
                </div>
                <div className="preset-row" role="group" aria-label="Filter by language family">
                  {(['all', 'indo-aryan', 'dravidian'] as const).map(f => (
                    <button key={f} type="button" className={`preset-chip ${familyFilter === f ? 'is-selected' : ''}`} aria-pressed={familyFilter === f} onClick={() => setFamilyFilter(f)}>
                      {f === 'all' ? 'All 10' : f === 'indo-aryan' ? 'Indo-Aryan (6)' : 'Dravidian (4)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="editorial-table-wrap" tabIndex={0} role="region" aria-label="10-language field report data">
                <table className="editorial-table">
                  <thead>
                    <tr>
                      <th scope="col">Language</th>
                      <th scope="col">Code-Mix Input</th>
                      <th scope="col">Saaras transcript</th>
                      <th scope="col">Dictate with vocabulary</th>
                      <th scope="col">Quiet edges (native / mixed)</th>
                      <th scope="col">Mayura translation of the native line</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPairs.map(p => (
                      <tr key={p.code} className={!p.codemix.saaras.scriptMatch ? 'is-highlight' : ''}>
                        <th scope="row">{p.language} ({p.code})<br /><small>{p.codemixLabel}</small></th>
                        <td lang={tag(p.code) + '-Latn'}>{p.codemix.input}</td>
                        <td lang={p.codemix.saaras.script === 'Latn' ? 'en' : tag(p.code)}>{p.codemix.saaras.transcript} <span className={`inline-tag ${p.codemix.saaras.scriptMatch ? 'is-ok' : 'is-warn'}`}>{p.codemix.saaras.script || 'unknown'} · {pct1(p.codemix.saaras.understood)}</span></td>
                        <td lang={tag(p.code)}>{p.codemix.dictate.transcript} <span className="inline-tag is-ok">{p.codemix.dictate.script || 'unknown'} · {pct1(p.codemix.dictate.understood)}</span></td>
                        <td>{p.native.paddingPct}% / {p.codemix.paddingPct}%</td>
                        <td>{p.mayuraBackTranslation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="findings-list">
                {fieldStudy.reproducibleIssues.map(iss => (
                  <article key={iss.id} className="finding-row">
                    <span className={`inline-tag ${iss.severity === 'high' ? 'is-warn' : 'is-ok'}`}>{iss.severity.toUpperCase()}</span>
                    <div>
                      <h3>{iss.title}</h3>
                      <p>{iss.impact}</p>
                      <p className="finding-fix"><strong>Try this:</strong> {iss.workaround}</p>
                    </div>
                  </article>
                ))}
              </div>

              <div className="report-tools-row">
                <span className="band-sub">
                  To try a correction yourself, open the Hindi street practice exercise.
                </span>
                <div className="outcome-actions">
                  <button type="button" className="btn-secondary-arch btn-xs" onClick={onOpenScanner}>Open Live Menu Scanner</button>
                  <button type="button" className="btn-secondary-arch btn-xs" onClick={onOpenAgent}>Try street practice</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
