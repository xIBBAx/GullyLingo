import React, { useMemo, useState } from 'react'
import { StudyListening, type PlaybackProps } from './StudyListening'
import { CinematicStage } from '../stage/CinematicStage'
import fieldStudy from '../field-study.json'
import { buildFieldReportMarkdown } from '../field-report.js'

type ReportFilter = 'all' | 'timing' | 'codemix' | 'transcription' | 'translation'

const FILTER_TABS: Array<{ id: ReportFilter; label: string }> = [
  { id: 'all', label: 'All findings' },
  { id: 'timing', label: 'Speech timing' },
  { id: 'codemix', label: 'Code-switching' },
  { id: 'transcription', label: 'Transcription' },
  { id: 'translation', label: 'Translation' }
]

const pct1 = (v: number) => `${(Number(v || 0) * 100).toFixed(1)}%`
const tag = (code: string) => (code === 'od' ? 'or' : code)

interface BetaFieldReportProps extends PlaybackProps {
  headerOverlay?: React.ReactNode
  onBackToLab: () => void
  onOpenScanner: () => void
  onOpenAgent: () => void
}

export const BetaFieldReport: React.FC<BetaFieldReportProps> = ({
  headerOverlay, isPlaying, play, stop,
  onBackToLab,
  onOpenScanner,
  onOpenAgent
}) => {
  const [filter, updateFilter] = useState<ReportFilter>('all')
  const setFilter = (next: ReportFilter) => {
    if (filter === next) return
    const url = new URL(location.href)
    url.searchParams.delete('listen')
    history.replaceState(history.state, '', url)
    updateFilter(next)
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

  // Compute exact code-switching vs native metrics from empirical field-study.json!
  const codemixMean = Number(fieldStudy.summary.codemixSaarasUnderstood) * 100
  const nativeMean = Number(fieldStudy.summary.nativeSaarasUnderstood) * 100
  const twoClauseMeanPad = Number(
    ((fieldStudy.summary.avgPaddingPctNative + fieldStudy.summary.avgPaddingPctCodemix) / 2).toFixed(1)
  )
  const twoClauseCount = fieldStudy.pairs.length * 2
  const codemixIntentMatches = fieldStudy.pairs.filter(p => p.codemix.saaras.intentMatch).length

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
    const blob = new Blob([JSON.stringify(fieldStudy, null, 2)], { type: 'application/json' })
    const u = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = u
    a.download = 'GullyLingo-Sarvam-Beta-Field-Study.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(u), 15000)
    setExportStatus('Downloaded the data for all 44 synthetic clips.')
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
  const showCodemixChart = filter === 'all' || filter === 'codemix'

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
          </nav>

          {/* Header row: Title | 44 clips · 10 Indian languages || Download JSON | Download Markdown */}
          <header className="report-top-row">
            <div className="report-title-group">
              <h1 className="report-title" tabIndex={-1}><em>Beta Field Report</em></h1>
              <span className="hairline-v-tall" aria-hidden="true" />
              <span className="report-meta-subtitle">
                {fieldStudy.summary.totalClipsEvaluated} synthetic clips · {fieldStudy.summary.languagesTested} Indian languages
              </span>
            </div>

            <div className="report-export-btns">
              <button type="button" id="downloadFieldJson" className="btn-secondary-arch btn-compact" onClick={handleDownloadJson}>
                Download JSON
              </button>
              <button type="button" id="copyFieldMd" className="btn-secondary-arch btn-compact" onClick={handleDownloadMarkdown}>
                Download Markdown
              </button>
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
              <label htmlFor="reportFilterSelect" className="visually-hidden">Filter findings</label>
              <select
                id="reportFilterSelect"
                className="pocket-select"
                value={filter}
                onChange={e => setFilter(e.target.value as ReportFilter)}
              >
                {FILTER_TABS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
          </div>

          {/* INTERACTIVE DATA-DRIVEN EMPIRICAL CHARTS */}
          {(showTimingChart || showCodemixChart) && (
            <div className={`report-charts-grid ${showTimingChart && showCodemixChart ? 'is-two-col' : 'is-single-col'}`}>
              {showTimingChart && (
                <section className="report-chart-col" aria-labelledby="timingChartTitle">
                  <h2 id="timingChartTitle" className="chart-heading"><em>Quiet edges in short prompts</em></h2>
                  <div className="range-chart" role="list" aria-label="Leading and trailing padding range across 4 languages">
                    {silenceRanges.map(item => {
                      const leftPct = Math.max(0, Math.min(100, (item.minPct / 60) * 100))
                      const widthPct = Math.max(4, Math.min(100 - leftPct, ((item.maxPct - item.minPct) / 60) * 100))
                      const isHovered = hoveredSweep === item.code
                      return (
                        <div
                          key={item.code}
                          className={`range-row ${isHovered ? 'is-active' : ''}`}
                          role="listitem"
                          tabIndex={0}
                          onMouseEnter={() => setHoveredSweep(item.code)}
                          onMouseLeave={() => setHoveredSweep(null)}
                          onFocus={() => setHoveredSweep(item.code)}
                          onBlur={() => setHoveredSweep(null)}
                          aria-label={`${item.language}: ${item.minPct.toFixed(1)}% to ${item.maxPct.toFixed(1)}% combined edge padding`}
                        >
                          <span className="range-lang">{item.language}</span>
                          <span className="range-val">{item.minPct.toFixed(1)}% – {item.maxPct.toFixed(1)}%</span>
                          <div className="range-track" aria-hidden="true">
                            <span className="range-fill" style={{ left: `${leftPct}%`, width: `${widthPct}%` }} />
                          </div>
                        </div>
                      )
                    })}
                    <div className="range-axis" aria-hidden="true">
                      <span className="range-axis-spacer" />
                      <div className="axis-ticks axis-ticks-7">
                        <span>0%</span><span>10%</span><span>20%</span><span>30%</span><span>40%</span><span>50%</span><span>60%</span>
                      </div>
                    </div>
                  </div>
                  <p className="chart-footnote">
                    {hoveredSweep ? (() => {
                      const sel = silenceRanges.find(r => r.code === hoveredSweep)
                      return sel
                        ? `${sel.language} (“${sel.prompt}”) peak: ${sel.peakRun.paddingPct}% (${sel.peakRun.paddingMs} / ${sel.peakRun.clipMs} ms @ ${sel.peakRun.pace}×, pitch ${sel.peakRun.pitch}).`
                        : ''
                    })() : (
                      <em>Two-clause phrases: {twoClauseMeanPad}% mean padding across {twoClauseCount} clips.</em>
                    )}
                  </p>
                </section>
              )}

              {showCodemixChart && (
                <section className="report-chart-col" aria-labelledby="codemixChartTitle">
                  <h2 id="codemixChartTitle" className="chart-heading"><em>Code-switching and intent</em></h2>
                  <p className="chart-sub-label">Mean Prism score on Saaras transcripts</p>
                  <div className="hbar-chart" role="list" aria-label="Mean Sarvam Prism understood score comparison">
                    <div className="hbar-row" role="listitem" aria-label={`Code-switched: ${codemixMean.toFixed(1)}%`}>
                      <span className="hbar-label">Code-switched</span>
                      <div className="hbar-track" aria-hidden="true">
                        <span className="hbar-fill" style={{ width: `${codemixMean}%` }} />
                      </div>
                      <span className="hbar-val">{codemixMean.toFixed(1)}%</span>
                    </div>
                    <div className="hbar-row" role="listitem" aria-label={`Native script: ${nativeMean.toFixed(1)}%`}>
                      <span className="hbar-label">Native script</span>
                      <div className="hbar-track" aria-hidden="true">
                        <span className="hbar-fill" style={{ width: `${nativeMean}%` }} />
                      </div>
                      <span className="hbar-val">{nativeMean.toFixed(1)}%</span>
                    </div>
                    <div className="hbar-axis" aria-hidden="true">
                      <span className="hbar-axis-spacer" />
                      <div className="axis-ticks axis-ticks-6">
                        <span>0%</span><span>20%</span><span>40%</span><span>60%</span><span>80%</span><span>100%</span>
                      </div>
                    </div>
                  </div>
                  <p className="chart-footnote">
                    <em>Prism matched the intended meaning on {codemixIntentMatches} of {fieldStudy.pairs.length} mixed prompts. No human listeners were tested.</em>
                  </p>
                </section>
              )}
            </div>
          )}

          <StudyListening key={filter} filter={filter} isPlaying={isPlaying} play={play} stop={stop} />

          {/* FOCUSED CATEGORY VIEW WHEN FILTERED TO TRANSCRIPTION OR TRANSLATION */}
          {(filter === 'transcription' || filter === 'translation') && (
            <div className="filtered-findings-box">
              {filteredIssues.map(iss => (
                <article key={iss.id} className="finding-row">
                  <span className={`inline-tag ${iss.severity === 'high' ? 'is-warn' : 'is-ok'}`}>{iss.severity.toUpperCase()}</span>
                  <div>
                    <h3>{iss.title}</h3>
                    <p>{iss.impact}</p>
                    <p className="finding-fix"><strong>Try this</strong> · {iss.workaround}</p>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* BOTTOM 3-COLUMN SUMMARY STRIP + View detailed findings */}
          <footer className="report-summary-strip">
            <button type="button" className="summary-pill-col" onClick={() => { setFilter('transcription'); setDetailsOpen(true) }}>
              <em>Transcription</em>
              <span>Compare two transcripts</span>
            </button>
            <button type="button" className="summary-pill-col" onClick={() => { setFilter('translation'); setDetailsOpen(true) }}>
              <em>Translation</em>
              <span>Street idioms changed meaning</span>
            </button>
            <button type="button" className="summary-pill-col" onClick={() => { setFilter('transcription'); setDetailsOpen(true) }}>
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
          </footer>

          {/* EXPANDABLE DETAILED TABLES, 10-LANGUAGE DIAGNOSTICS & QUICK LINKS TO SCANNER / VENDOR AGENT */}
          {detailsOpen && (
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
                      <p className="finding-fix"><strong>Try this</strong> · {iss.workaround}</p>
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
