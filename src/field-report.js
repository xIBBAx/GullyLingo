// Export from the original study, including links to the measured recordings.
// Uses real measured outputs from src/field-study.json across all 10 Indian languages.
import fieldStudy from './field-study.json' with { type: 'json' }
import { pairedStudy, formatPoints } from './paired-study.js'

const pct = v => Number.isFinite(v) ? (v * 100).toFixed(1) + '%' : 'Unavailable'

function pairFindings() {
  const a = pairedStudy(fieldStudy, 'saaras')
  const b = pairedStudy(fieldStudy, 'dictate')
  if (!a || !b) return []
  const lines = [
    '## What happens when one pair is left out?',
    '',
    'Each language contributes one pair of synthetic recordings. For each recogniser, subtract the Prism score for the native-script line from the score for the mixed line. This score estimates whether a vendor would understand the transcript on the first try. The averages below use equal weights and a 0 to 100 scale. No human listening scores are involved.',
    '',
    `The mean gap across all ${a.n} pairs was ${formatPoints(a.mean)} points for Saaras and ${formatPoints(b.mean)} for Dictate. Each row shows the gap for one pair and the average gap when it is omitted.`,
    '',
    '| Pair | Saaras gap | Without pair | Dictate gap | Without pair | Recordings |',
    '| --- | ---: | ---: | ---: | ---: | --- |'
  ]
  for (const [i, row] of a.rows.entries()) {
    const other = b.rows[i]
    const link = 'https://gullylingo.ibrahimsultan.com/?scene=report&listen=' + row.code
    lines.push(`| ${row.language} | ${formatPoints(row.gap)} | ${formatPoints(row.without)} | ${formatPoints(other.gap)} | ${formatPoints(other.without)} | [Native](${link}-native) · [Mixed](${link}-codemix) |`)
  }
  return [...lines, '', '[Change the language and recogniser](https://gullylingo.ibrahimsultan.com/?scene=report&compare=ml-saaras)', '',
    'Mayura translated the ten original native-script texts in a separate check. It did not translate the speech transcripts.', '']
}

export function buildFieldReportMarkdown() {
  const s = fieldStudy.summary
  const lines = [
    '# Gully Lingo speech study',
    '',
    `Recorded ${fieldStudy.generatedAtIST} with ${fieldStudy.ttsLabel}.`,
    '',
    `This run used ${s.totalClipsEvaluated} synthetic clips. We tested one pair of prompts in each of ${s.languagesTested} languages and varied pace and pitch on 24 short questions. No human listeners were scored.`,
    '',
    '[Hear the same Hindi exchange with both pauses](https://gullylingo.ibrahimsultan.com/?scene=report&listen=hi-p100-t65) · [Compare the Bengali transcripts](https://gullylingo.ibrahimsultan.com/?scene=report&listen=bn-codemix) · [Check all recording hashes](https://github.com/xIBBAx/GullyLingo/blob/main/src/study-index.json)',
    '',
    '## What changed',
    '',
    `On the Saaras transcripts, Prism gave the mixed-language lines a mean understanding score of ${pct(s.codemixSaarasUnderstood)} and the native-script lines ${pct(s.nativeSaarasUnderstood)}. Prism selected the intended meaning for ${s.codemixSaarasIntentMatches}/${s.languagesTested} mixed and ${s.nativeSaarasIntentMatches}/${s.languagesTested} native samples. These model estimates do not establish a preference for either speaking style.`,
    '',
    ...fieldStudy.reproducibleIssues.map((iss, idx) => `${idx + 1}. **${iss.title}.** ${iss.impact} ${iss.workaround}`),
    '',
    ...pairFindings(),
    '## Measurements for ten languages',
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
    '[Try the Mumbai exercise](https://gullylingo.ibrahimsultan.com/?scene=pocket&city=mumbai&practice=recall) · [Check all 180 replays](https://github.com/xIBBAx/GullyLingo/blob/main/docs/PRACTICE_TIMING.md#reproduce-the-result)',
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
    '[Play Gully Lingo](https://gullylingo.ibrahimsultan.com/?scene=report) · [Review the measured data](https://github.com/xIBBAx/GullyLingo/blob/main/src/field-study.json)'
  ]
  return lines.join('\n')
}
