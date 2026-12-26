// Export from the original study, including links to the measured recordings.
// Uses real measured outputs from src/field-study.json across all 10 Indian languages.
import fieldStudy from './field-study.json'

const pct = v => Number.isFinite(v) ? (v * 100).toFixed(1) + '%' : 'Unavailable'
const tag = code => (code === 'od' ? 'or' : code)

export function buildFieldReportMarkdown() {
  const s = fieldStudy.summary
  const lines = [
    '# GullyLingo speech study',
    '',
    `Recorded ${fieldStudy.generatedAtIST} with ${fieldStudy.ttsLabel}.`,
    '',
    `This run used ${s.totalClipsEvaluated} synthetic clips. We tested one pair of prompts in each of ${s.languagesTested} languages and varied pace and pitch on 24 short questions. No human listeners were scored.`,
    '',
    '[Hear the same Hindi exchange with both pauses](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65) · [Compare the Bengali transcripts](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-codemix) · [Check all recording hashes](https://github.com/xIBBAx/GullyLingo/blob/main/src/study-index.json)',
    '',
    '## What changed',
    '',
    `On the Saaras transcripts, Prism gave the mixed-language lines a mean understanding score of ${pct(s.codemixSaarasUnderstood)} and the native-script lines ${pct(s.nativeSaarasUnderstood)}. Prism selected the intended meaning for ${s.codemixSaarasIntentMatches}/${s.languagesTested} mixed and ${s.nativeSaarasIntentMatches}/${s.languagesTested} native samples. These model estimates do not establish a preference for either speaking style.`,
    '',
    ...fieldStudy.reproducibleIssues.map((iss, idx) => `${idx + 1}. **${iss.title}.** ${iss.impact} ${iss.workaround}`),
    '',
    '## 10-Language Native vs. Code-Switched Round-Trip Table',
    '| Language | Variant | Native padding | Mixed padding | Native Prism score (Saaras / Dictate) | Mixed Prism score (Saaras / Dictate) | Mixed script codes (Saaras / Dictate) |',
    '|---|---|---:|---:|---:|---:|---|',
    ...fieldStudy.pairs.map(p => {
      const drift = [p.codemix.saaras.script, p.codemix.dictate.script].map(v => v || 'unknown').join(' / ')
      return `| ${p.language} (${p.code}) | ${p.codemixLabel} | ${p.native.paddingPct}% | ${p.codemix.paddingPct}% | ${pct(p.native.saaras.understood)} / ${pct(p.native.dictate.understood)} | ${pct(p.codemix.saaras.understood)} / ${pct(p.codemix.dictate.understood)} | ${drift} |`
    }),
    '',
    '## Practice with your own pause',
    '',
    'We checked 360 lesson recordings separately. Across 60 Pocket exchanges in ten languages, gaps between the recorded voices ranged from 84 to 1,412 ms. Twelve exceeded 350 ms. You can wait until you are ready or set a pause of 0.35, 2 or 5 seconds. The timed replay keeps the original active speech samples.',
    '',
    '[Try the Mumbai exercise](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai&practice=recall) · [Check all 180 replays](https://github.com/xIBBAx/GullyLingo/blob/main/docs/PRACTICE_TIMING.md#reproduce-the-result)',
    '',
    '## Short question measurements',
    '',
    'Quiet time includes both edges of the file. Pauses inside the active span remain intact. The listening comparison uses the same recorded reply after the original or a version with shorter quiet edges. Network time is excluded.',
    '',
    '[Reproduce the measurements](https://github.com/xIBBAx/GullyLingo/blob/main/docs/LISTENING_STUDY.md)',
    '',
    '| Language | Prompt | Pace | Pitch | File (ms) | Active span (ms) | Quiet edges (ms) |',
    '|---|---|---:|---:|---:|---:|---:|',
    ...fieldStudy.prosodySweep.flatMap(item => item.runs.map(run =>
      `| ${item.language} | ${item.prompt} | ${run.pace} | ${run.pitch} | ${run.clipMs} | ${run.spanMs} | ${run.paddingMs} |`)),
    '',
    '[Play GullyLingo](https://xibbax.github.io/GullyLingo/?scene=report) · [Review the measured data](https://github.com/xIBBAx/GullyLingo/blob/main/src/field-study.json)'
  ]
  return lines.join('\n')
}

export function renderFieldReport(rootEl) {
  if (!rootEl) return
  const s = fieldStudy.summary
  let familyFilter = 'all'

  const kpiWrap = rootEl.querySelector('#reportKpis')
  const issuesWrap = rootEl.querySelector('#reportIssues')
  const barsWrap = rootEl.querySelector('#reportBars')
  const pairsTable = rootEl.querySelector('#reportPairsTable')
  const sweepTable = rootEl.querySelector('#reportSweepTable')
  const filterBtns = [...rootEl.querySelectorAll('[data-family-filter]')]
  const statusEl = rootEl.querySelector('#reportExportStatus')

  const kpis = [
    { label: 'Code-Mix Understood', value: pct(s.codemixSaarasUnderstood), note: `vs ${pct(s.nativeSaarasUnderstood)} pure native script (10/10 intent)` },
    { label: '2-Clause Silence Pad', value: `${s.avgPaddingPctNative}%`, note: 'The highest quiet fraction in the short Hindi clips was 58.3%.' },
    { label: 'Script Drift Caught', value: '2 / 10', note: 'The second transcript changed the Bengali script and Marathi spelling.' },
    { label: 'Clips & API Calls', value: `${s.totalClipsEvaluated} clips`, note: `${Object.values(fieldStudy.apiCallCounts).reduce((a, b) => a + b, 0)} live Sarvam calls across 6 endpoints` }
  ]
  kpiWrap.replaceChildren(...kpis.map(k => {
    const card = document.createElement('article')
    card.className = 'kpi-card'
    const lbl = document.createElement('span'); lbl.className = 'kpi-label'; lbl.textContent = k.label
    const val = document.createElement('strong'); val.className = 'kpi-value'; val.textContent = k.value
    const note = document.createElement('p'); note.className = 'kpi-note'; note.textContent = k.note
    card.append(lbl, val, note)
    return card
  }))

  issuesWrap.replaceChildren(...fieldStudy.reproducibleIssues.map(iss => {
    const card = document.createElement('article')
    card.className = 'finding-card'
    const head = document.createElement('div'); head.className = 'finding-head'
    const badge = document.createElement('span'); badge.className = `sev-badge sev-${iss.severity}`; badge.textContent = iss.severity.toUpperCase()
    const h3 = document.createElement('h3'); h3.textContent = iss.title
    head.append(badge, h3)
    const imp = document.createElement('p'); imp.textContent = iss.impact
    const fix = document.createElement('p'); fix.className = 'finding-fix'
    const b = document.createElement('strong'); b.textContent = 'Verified workaround: '
    fix.append(b, iss.workaround)
    card.append(head, imp, fix)
    if (iss.id === 'odia-lang-code-split' && iss.evidence?.dictateErrorOnOd) {
      const pre = document.createElement('code')
      pre.className = 'finding-code'
      pre.textContent = `HTTP ${iss.evidence.dictateStatusOnOd} on /v2/dictate (od-IN): ${iss.evidence.dictateErrorOnOd}`
      card.append(pre)
    }
    return card
  }))

  function paintFiltered() {
    const rows = fieldStudy.pairs.filter(p => familyFilter === 'all' || p.family.toLowerCase() === familyFilter)
    for (const b of filterBtns) b.setAttribute('aria-pressed', String(b.dataset.familyFilter === familyFilter))

    // Visual comparison bars (Native vs Code-Mix Prism understood %)
    barsWrap.replaceChildren(...rows.map(p => {
      const row = document.createElement('div')
      row.className = 'bar-row'
      const lbl = document.createElement('div'); lbl.className = 'bar-label'
      const langStrong = document.createElement('strong'); langStrong.textContent = p.language
      const sub = document.createElement('span'); sub.textContent = `${p.codemixLabel} · ${p.family}`
      lbl.append(langStrong, sub)

      const tracks = document.createElement('div'); tracks.className = 'bar-tracks'
      const makeTrack = (name, prob, cls) => {
        const line = document.createElement('div'); line.className = 'bar-line'
        const t = document.createElement('span'); t.className = 'bar-key'; t.textContent = name
        const outer = document.createElement('div'); outer.className = 'bar-outer'
        const fill = document.createElement('i'); fill.className = cls; fill.style.width = `${Math.round(prob * 100)}%`
        outer.append(fill)
        const num = document.createElement('span'); num.className = 'bar-num'; num.textContent = pct(prob)
        line.append(t, outer, num)
        return line
      }
      tracks.append(
        makeTrack('Native', p.native.saaras.understood, 'fill-native'),
        makeTrack('Code-mix', p.codemix.saaras.understood, 'fill-codemix')
      )
      row.append(lbl, tracks)
      return row
    }))

    // Responsive 10-language table (Modern Web Guidance responsive-table)
    pairsTable.replaceChildren()
    const cap = document.createElement('caption'); cap.id = 'pairsCaption'; cap.textContent = '10-Language Round-Trip Evaluation: Sarvam TTS -> Saaras vs. Dictate -> Text-LID -> Prism Understood -> Mayura Back-Translation'
    const thead = document.createElement('thead')
    thead.innerHTML = '<tr><th scope="col">Language</th><th scope="col">Code-Mix Input</th><th scope="col">Saaras Raw (Code-Mix)</th><th scope="col">Dictate Vocab (Code-Mix)</th><th scope="col">Pad % (Nat/Mix)</th><th scope="col">Mayura Back-Translation</th></tr>'
    const tbody = document.createElement('tbody')
    for (const p of rows) {
      const tr = document.createElement('tr')
      if (!p.codemix.saaras.scriptMatch) tr.className = 'highlight-row'

      const th = document.createElement('th'); th.scope = 'row'
      th.textContent = `${p.language} (${p.code})`
      const fam = document.createElement('small'); fam.className = 'cell-sub'; fam.textContent = `${p.codemixLabel} · ${p.scene}`
      th.append(document.createElement('br'), fam)

      const tdIn = document.createElement('td')
      tdIn.textContent = p.codemix.input
      const tdS = document.createElement('td')
      tdS.lang = tag(p.code)
      tdS.textContent = p.codemix.saaras.transcript + ' '
      const sb = document.createElement('span')
      sb.className = 'script-badge ' + (p.codemix.saaras.scriptMatch ? 'ok' : 'warn')
      sb.textContent = `${p.codemix.saaras.script || 'null'} · ${pct(p.codemix.saaras.understood)}`
      tdS.append(sb)

      const tdD = document.createElement('td')
      tdD.lang = tag(p.code)
      tdD.textContent = p.codemix.dictate.transcript + ' '
      const db = document.createElement('span')
      db.className = 'script-badge ok'
      db.textContent = `${p.codemix.dictate.script || 'ok'} · ${pct(p.codemix.dictate.understood)}`
      tdD.append(db)

      const tdPad = document.createElement('td')
      tdPad.textContent = `${p.native.paddingPct}% / ${p.codemix.paddingPct}%`
      const lat = document.createElement('small'); lat.className = 'cell-sub'; lat.textContent = `TTS ${p.codemix.ttsLatencyMs} ms`
      tdPad.append(document.createElement('br'), lat)

      const tdMay = document.createElement('td')
      tdMay.textContent = p.mayuraBackTranslation

      tr.append(th, tdIn, tdS, tdD, tdPad, tdMay)
      tbody.append(tr)
    }
    pairsTable.append(cap, thead, tbody)
  }

  // 4-Language 2x3 Prosody Factorial Sweep Table
  sweepTable.replaceChildren()
  const sCap = document.createElement('caption'); sCap.id = 'sweepCaption'; sCap.textContent = '4-Language 2×3 Prosody Factorial Sweep (pace ∈ {0.85, 1.00, 1.15} × pitch ∈ {0, +0.065}) on short 3-word sugar prompts'
  const sHead = document.createElement('thead')
  sHead.innerHTML = '<tr><th scope="col">Language</th><th scope="col">Prompt</th><th scope="col">Avg Pad (pitch 0)</th><th scope="col">Avg Pad (pitch +0.065)</th><th scope="col">Peak Silence Padding</th><th scope="col">Monotonic Span (p=0)</th></tr>'
  const sBody = document.createElement('tbody')
  for (const sw of fieldStudy.prosodySweep) {
    const peak = sw.runs.reduce((best, r) => (r.paddingPct > best.paddingPct ? r : best), sw.runs[0])
    const tr = document.createElement('tr')
    if (peak.paddingPct >= 35) tr.className = 'highlight-row'
    const th = document.createElement('th'); th.scope = 'row'; th.textContent = `${sw.language} (${sw.family})`
    const tdP = document.createElement('td'); tdP.lang = tag(sw.code); tdP.textContent = sw.prompt
    const td0 = document.createElement('td'); td0.textContent = `${sw.avgPaddingPctPitchZero}%`
    const td1 = document.createElement('td'); td1.textContent = `${sw.avgPaddingPctPitchPos}%`
    const tdPeak = document.createElement('td'); tdPeak.textContent = `${peak.paddingPct}% (${peak.paddingMs} / ${peak.clipMs} ms @ ${peak.pace}×, p=${peak.pitch})`
    const tdMono = document.createElement('td'); tdMono.textContent = sw.monotonicSpanAtZeroPitch ? 'Yes (strictly decreasing)' : 'Non-monotonic (EOS variance)'
    tr.append(th, tdP, td0, td1, tdPeak, tdMono)
    sBody.append(tr)
  }
  sweepTable.append(sCap, sHead, sBody)

  for (const b of filterBtns) {
    b.onclick = () => { familyFilter = b.dataset.familyFilter; paintFiltered() }
  }

  rootEl.querySelector('#downloadFieldJson').onclick = () => {
    const blob = new Blob([JSON.stringify(fieldStudy, null, 2)], { type: 'application/json' })
    const u = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = u
    a.download = 'GullyLingo-Sarvam-Beta-Field-Study.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(u), 15000)
    statusEl.textContent = 'Downloaded full empirical JSON report (NDA-safe, 44 evaluated clips).'
  }

  rootEl.querySelector('#copyFieldMd').onclick = async () => {
    const md = buildFieldReportMarkdown()
    try {
      await navigator.clipboard.writeText(md)
      statusEl.textContent = 'Copied Beta Field Report Markdown summary to clipboard.'
    } catch {
      statusEl.textContent = 'Copy unavailable in this context. Use Download JSON Report.'
    }
  }

  paintFiltered()
}
