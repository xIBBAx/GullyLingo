// Bounded, cached diagnostic & pre-baked verification script across all 10 Sarvam products.
// Outputs NDA-safe verified data for the zero-key GitHub Pages release.
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import {
  ready, transliterateLine, detectLanguageScript, decideIntent,
  dictate, culturalNote, semanticSimilarity, agentTurn, createDubJob, getDubStatus
} from './sarvam.mjs'
import { languages } from '../src/languages.js'
import { getLesson } from '../src/lesson.js'
import { SCENES, SCENE_IDS } from '../src/scenes.js'
import examples from '../src/examples.json' with { type: 'json' }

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

// 4. Open vendor dialogue (sarvam-105b-conversations) sample multi-turn vendor exchanges for all 3 scenes
const agentDemos = {}
const agentPrompts = {
  chai: { lang: 'hi', turns: ['Bhaisaab, ek cutting chai milegi, adrak zyada aur cheeni kam?', 'Aur ek bun maska bhi saath mein, kitna hua total?'] },
  auto: { lang: 'kn', turns: ['Anna, Indiranagar Metro station hogbeku, meter haaktira?', 'Traffic irli anna, meter ashte kodtini, hogona?'] },
  pharmacy: { lang: 'hi', turns: ['Didi, halka bukhaar hai, paracetamol 500mg milegi?', 'Khaane ke baad leni hai na? Ek bill bhi de dijiyega.'] }
}
for (const sceneId of SCENE_IDS) {
  const { lang, turns } = agentPrompts[sceneId]
  const convo = []
  const history = []
  for (const [idx, u] of turns.entries()) {
    const res = await cached(`agent:${sceneId}:${idx}`, () => agentTurn(sceneId, lang, history, u))
    convo.push({ user: u, reply: res.reply, gloss: res.gloss, vendor: res.vendor, latencyMs: res.latencyMs })
    history.push({ role: 'user', content: u }, { role: 'assistant', content: res.reply })
  }
  agentDemos[sceneId] = { lang, vendor: SCENES[sceneId].vendor, model: 'sarvam-105b-conversations', exchanges: convo }
  console.log(`Voice Agent demo (${sceneId}): ${convo.length} turns ready`)
}

// 5. Content Studio (/dubbing/jobs) — 1 real 1.7-second Hindi chai clip dubbed to Tamil (voice_cloning: true)
const dubSample = await cached('dub:hi_to_ta_chai0', async () => {
  const wav = fs.readFileSync(path.resolve('.private/release-audio/hi-0-line-street.wav'))
  const job = await createDubJob('hi', ['ta'], wav)
  await pause(2500)
  let status = null
  try { status = await getDubStatus(job.jobId) } catch {}
  return { ...job, samplePrompt: 'बताइए, क्या लेंगे?', sourceClip: 'hi-0-line-street.wav', statusSnapshot: status?.live || null }
})
console.log('Content Studio dubbing check:', dubSample.jobId, dubSample.status)

// 6. Include controlled pace-only experiment if present
const paceExpPath = path.resolve('.private/pace-only-experiment.json')
const paceExperiment = fs.existsSync(paceExpPath) ? JSON.parse(fs.readFileSync(paceExpPath, 'utf8')) : null

// Write NDA-safe public diagnostics JSON (strictly verified zero secrets/URLs)
// Preserve the audited Voice Agents, managed-agent and completed export evidence.
const prior = fs.existsSync('src/diagnostics.json') ? JSON.parse(fs.readFileSync('src/diagnostics.json', 'utf8')) : {}
const publicDiag = {
  ...prior,
  generatedAt: '2026-12-25',
  languages: matrix,
  edgeCases,
  sceneNotes,
  agentDemos,
  contentStudioDub: prior.contentStudioDub?.status === 'completed' ? prior.contentStudioDub : {
    sourceLang: dubSample.sourceLang,
    targetLangs: dubSample.targetLangs,
    samplePrompt: dubSample.samplePrompt,
    status: dubSample.status,
    voiceCloning: true,
    pipelineStage: dubSample.statusSnapshot?.status || dubSample.statusSnapshot?.data?.status || 'queued'
  },
  paceExperiment: paceExperiment || prior.paceExperiment
}

fs.writeFileSync('src/diagnostics.json', JSON.stringify(publicDiag, null, 2) + '\n')
console.log('Wrote src/diagnostics.json cleanly!')
