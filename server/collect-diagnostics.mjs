// Refresh the public language diagnostics while keeping the recorded evidence.
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import {
  ready, transliterateLine, detectLanguageScript, decideIntent,
  dictate, culturalNote, semanticSimilarity, createDubJob, getDubStatus
} from './sarvam.mjs'
import { languages } from '../src/languages.js'
import { getLesson } from '../src/lesson.js'
import { SCENES } from '../src/scenes.js'
import examples from '../src/examples.json' with { type: 'json' }
import prior from '../src/diagnostics.json' with { type: 'json' }

if (!ready) throw Error('Configure .private/.env.local before running diagnostics.')

const cacheFile = path.resolve('.private/multi-product-diagnostics.json')
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {}
const saveCache = () => fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2) + '\n', { mode: 0o600 })

async function cached(key, fn) {
  if (cache[key]) return cache[key]
  const t0 = performance.now()
  const val = await fn()
  const ms = Math.round(performance.now() - t0)
  cache[key] = { ...val, latencyMs: ms }
  saveCache()
  await pause(300)
  return cache[key]
}

// 1. 10-Language Turn-1 Diagnostic Matrix: Transliterate + Text-LID + Dictate vs Saaras + Prism + EmbeddingGemma-2
const matrix = {}
for (const [code, [langName]] of Object.entries(languages)) {
  const row = getLesson(code, 'chai')[0]
  const ex = examples[code][0]
  const wavPath = path.resolve('.private/release-audio', `${code}-0-model-clear.wav`)
  const wav = fs.readFileSync(wavPath)

  const translit = await cached(`translit:${code}`, () => transliterateLine(row.model, code, 'en', true))
  const origLid = await cached(`lid:orig:${code}`, () => detectLanguageScript(row.model))
  const saarasLid = await cached(`lid:saaras:${code}`, () => detectLanguageScript(ex.heard))
  const dictRes = await cached(`dictate:${code}`, () => dictate(wav, 'audio/wav', code, 'chai', 'transcribe'))
  const dictLid = await cached(`lid:dictate:${code}`, () => detectLanguageScript(dictRes.text))
  const prismOk = await cached(`prism:ok:${code}`, () => decideIntent(0, row.model, code, 'chai'))
  const sim = await cached(`sim:${code}`, () => semanticSimilarity(row.phonetic, 'one cutting chai tea please'))
  const culture = await cached(`culture:chai:${code}`, () => culturalNote(0, code, 'chai'))

  const saarasScriptMismatch = Boolean(origLid.scriptCode && saarasLid.scriptCode !== origLid.scriptCode)
  const dictateFixed = Boolean(origLid.scriptCode && dictLid.scriptCode === origLid.scriptCode)

  matrix[code] = {
    language: langName,
    original: row.model,
    phonetic: row.phonetic,
    mayuraSpokenRoman: translit.romanized,
    origScript: origLid.scriptCode,
    saarasHeard: ex.heard,
    saarasScript: saarasLid.scriptCode,
    saarasScriptMismatch,
    dictateHeard: dictRes.text,
    dictateScript: dictLid.scriptCode,
    dictateFixed,
    prism: {
      intent: prismOk.topIntent,
      confidence: prismOk.confidence,
      probabilities: prismOk.probabilities,
      politenessScore: prismOk.politenessScore,
      politenessLabel: prismOk.politenessLabel,
      understoodProb: prismOk.understoodProb,
      needsRepair: prismOk.needsRepair
    },
    embeddingSimilarity: sim.score,
    culturalNote: culture.note
  }
  console.log(`${langName}: Saaras(${saarasLid.scriptCode}) vs Dictate(${dictLid.scriptCode}) | Prism ${Math.round(prismOk.confidence * 100)}% (${prismOk.politenessLabel}) | Sim ${sim.score}`)
}

// 2. Key Prism edge cases (mistaken coffee order, Gujarati Devanagari transcript, Auto & Pharmacy turns)
const edgeCases = {
  coffeeMistake: await cached('prism:edge:coffee', () => decideIntent(0, 'Do coffee, please.', 'hi', 'chai')),
  gujaratiDevaTranscript: await cached('prism:edge:gu_deva', () => decideIntent(0, 'एक कटिंग चापो।', 'gu', 'chai')),
  abruptSugar: await cached('prism:edge:abrupt', () => decideIntent(1, 'kam cheeni jaldi de', 'hi', 'chai')),
  autoMeterKn: await cached('prism:edge:auto_kn', () => decideIntent(0, 'Anna, meter haaki, please.', 'kn', 'auto')),
  autoOverpayTrap: await cached('prism:edge:auto_trap', () => decideIntent(0, 'Sari, 300 rupees kodtini.', 'kn', 'auto')),
  pharmacyFeverHi: await cached('prism:edge:pharm_hi', () => decideIntent(0, 'Bukhaar aur sar dard hai, paracetamol milegi?', 'hi', 'pharmacy'))
}

// 3. Regional cultural tips for Auto (kn, hi, ta) and Pharmacy (hi, kn, ta) via Token Factory (gemma4)
const sceneNotes = {}
for (const sceneId of ['auto', 'pharmacy']) {
  sceneNotes[sceneId] = {}
  for (const step of [0, 1, 2]) {
    const defLang = SCENES[sceneId].defaultLang
    const res = await cached(`culture:${sceneId}:${defLang}:${step}`, () => culturalNote(step, defLang, sceneId))
    sceneNotes[sceneId][step] = res.note
  }
}

// 4. A verified Content Studio export needs no new job, even on a fresh cache.
const dubSample = prior.contentStudioDub?.status === 'completed' ? null : await cached('dub:hi_to_ta_chai0', async () => {
  const wav = fs.readFileSync(path.resolve('.private/release-audio/hi-0-line-street.wav'))
  const job = await createDubJob('hi', ['ta'], wav)
  await pause(2500)
  let status = null
  try { status = await getDubStatus(job.jobId) } catch {}
  return { ...job, samplePrompt: 'बताइए, क्या लेंगे?', sourceClip: 'hi-0-line-street.wav', statusSnapshot: status?.live || null }
})

// 5. Include controlled pace-only experiment if present
const paceExpPath = path.resolve('.private/pace-only-experiment.json')
const paceExperiment = fs.existsSync(paceExpPath) ? JSON.parse(fs.readFileSync(paceExpPath, 'utf8')) : null

// Keep the original date, Voice Agents and Cowork evidence and all six historical
// Conversations replies in agentDemos. Replaying those prompts today would mix
// Meera's guided counter and Mohan's menu rules into the model timings.
const publicDiag = {
  ...prior,
  languages: matrix,
  edgeCases,
  sceneNotes,
  contentStudioDub: dubSample ? {
    sourceLang: dubSample.sourceLang,
    targetLangs: dubSample.targetLangs,
    samplePrompt: dubSample.samplePrompt,
    status: dubSample.status,
    voiceCloning: true,
    pipelineStage: dubSample.statusSnapshot?.status || dubSample.statusSnapshot?.data?.status || 'queued'
  } : prior.contentStudioDub,
  paceExperiment: paceExperiment || prior.paceExperiment
}

fs.writeFileSync('src/diagnostics.json', JSON.stringify(publicDiag, null, 2) + '\n')
console.log('Wrote src/diagnostics.json cleanly!')
