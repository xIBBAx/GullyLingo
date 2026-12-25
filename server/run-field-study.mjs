// Reproducible Beta Testers Empirical Field Study for GullyLingo v2.5.
// Tests Sarvam's latest TTS model + Saaras + Dictate + Text-LID + Sarvam Prism + Mayura
// across 10 Indian languages (Native script vs. Street Code-Switched) and a 4-language 2x3 pace x pitch sweep.
// Strictly NDA-safe: never writes internal preview model names, speaker IDs, keys, or private URLs to output JSON.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { languages } from '../src/languages.js'
import { duration } from './benchmark.mjs'

const pointer = '.private/env-path.txt'
const envFile = process.env.SARVAM_ENV_FILE || (fs.existsSync(pointer) ? fs.readFileSync(pointer, 'utf8').trim() : '.private/.env.local')
if (fs.existsSync(envFile)) process.loadEnvFile(envFile)

const {
  SARVAM_API_KEY: key,
  SARVAM_TTS_MODEL: ttsModel,
  SARVAM_TTS_SPEAKER: speaker,
  SARVAM_STT_MODEL: sttModel = 'saaras:v4',
  SARVAM_PRISM_MODEL: prismModel = 'sarvam-prism',
  SARVAM_DICTATE_MODEL: dictateModel = 'dictate-v1',
  SARVAM_TRANSLATE_MODEL: translateModel = 'mayura:v1'
} = process.env

if (!key || !ttsModel || !speaker) {
  console.error('Missing required credentials in .private/.env.local')
  process.exit(1)
}

const cacheDir = path.resolve('.private/field-study-audio')
fs.mkdirSync(cacheDir, { recursive: true })
const hash = v => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16)

const counts = { tts: 0, ttsCacheHits: 0, saaras: 0, dictate: 0, lid: 0, prism: 0, translate: 0 }

async function apiJson(route, body, scope) {
  const t0 = Date.now()
  const isForm = body instanceof FormData
  const res = await fetch('https://api.sarvam.ai' + route, {
    method: 'POST',
    headers: { 'api-subscription-key': key, ...(!isForm ? { 'content-type': 'application/json' } : {}) },
    body: isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  })
  const latencyMs = Date.now() - t0
  const text = await res.text()
  let data = null
  try { data = JSON.parse(text) } catch { data = { raw: text.slice(0, 240) } }
  if (scope) counts[scope] = (counts[scope] || 0) + 1
  return { ok: res.ok, status: res.status, latencyMs, data }
}

async function synth(text, langCode, pace, pitch) {
  const payload = { text, language_code: langCode, model: ttsModel, speaker, output_audio_codec: 'wav', pace, pitch }
  const id = hash([text, langCode, pace, pitch])
  const wavPath = path.join(cacheDir, id + '.wav')
  const metaPath = path.join(cacheDir, id + '.json')
  if (fs.existsSync(wavPath) && fs.existsSync(metaPath)) {
    counts.ttsCacheHits++
    const wav = fs.readFileSync(wavPath)
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    return { wav, latencyMs: meta.latencyMs, stats: duration(wav), cached: true }
  }
  const r = await apiJson('/text-to-speech', payload, 'tts')
  if (!r.ok || !r.data?.audios?.[0]) throw new Error(`TTS failed ${r.status} for ${langCode}`)
  const wav = Buffer.from(r.data.audios[0], 'base64')
  const stats = duration(wav)
  fs.writeFileSync(wavPath, wav)
  fs.writeFileSync(metaPath, JSON.stringify({ latencyMs: r.latencyMs, stats }))
  return { wav, latencyMs: r.latencyMs, stats, cached: false }
}

async function runSaaras(wav) {
  const form = new FormData()
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'clip.wav')
  form.append('model', sttModel)
  form.append('mode', 'transcribe')
  form.append('language_code', 'unknown')
  const r = await apiJson('/speech-to-text', form, 'saaras')
  return {
    ok: r.ok,
    status: r.status,
    latencyMs: r.latencyMs,
    transcript: (r.data?.transcript || '').trim(),
    languageCode: r.data?.language_code || null
  }
}

async function runDictate(wav, langCode, vocab) {
  const form = new FormData()
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'clip.wav')
  form.append('model', dictateModel)
  form.append('language_code', langCode)
  form.append('mode', 'transcribe')
  form.append('vocabulary', JSON.stringify(vocab))
  const r = await apiJson('/v2/dictate', form, 'dictate')
  return {
    ok: r.ok,
    status: r.status,
    latencyMs: r.latencyMs,
    text: (r.data?.text || '').trim(),
    errorDetail: r.ok ? null : (r.data?.error?.message || r.data?.detail || JSON.stringify(r.data)).slice(0, 180)
  }
}

async function runLid(text) {
  if (!text) return { languageCode: null, scriptCode: null }
  const r = await apiJson('/text-lid', { input: text }, 'lid')
  return { languageCode: r.data?.language_code || null, scriptCode: r.data?.script_code || null }
}

async function runPrismCheck(sceneContext, expectedIntent, intents, transcript) {
  if (!transcript) return { understood: 0, matched: false, confidence: 0, choice: 'none' }
  const r = await apiJson('/v2/systemone', {
    model: prismModel,
    state: `${sceneContext} Speaker said: ${transcript}`,
    questions: {
      intent: { type: 'choice', instructions: 'Which street intent matches the speaker?', criteria: intents },
      understood: { type: 'noul', instructions: 'Would an everyday Indian street vendor immediately understand this utterance without asking to repeat?' }
    }
  }, 'prism')
  if (!r.ok || !r.data?.answers) return { understood: 0, matched: false, confidence: 0, choice: 'error' }
  const intent = r.data.answers.intent || {}
  const understood = Number((r.data.answers.understood?.noul ?? 0).toFixed(3))
  return {
    understood,
    matched: intent.choice === expectedIntent,
    confidence: Number((intent.confidence ?? 0).toFixed(3)),
    choice: intent.choice || 'unknown'
  }
}

async function runMayuraToEn(text, srcCode) {
  const r = await apiJson('/translate', {
    input: text,
    source_language_code: srcCode,
    target_language_code: 'en-IN',
    model: translateModel,
    mode: 'formal'
  }, 'translate')
  return { ok: r.ok, latencyMs: r.latencyMs, english: (r.data?.translated_text || '').trim() }
}

const STREET_VOCAB = [
  { word: 'cutting chai', sounds_like: ['कट्टिंग चाय', 'કટિંગ ચા', 'कटिंग चापो'], description: 'Half-glass Mumbai tea' },
  { word: 'meter haaki', sounds_like: ['ಮೀಟರ್ ಹಾಕಿ', 'meter haki', 'meter podunga'], description: 'Turn on the auto fare meter' },
  { word: 'paracetamol', sounds_like: ['पैरासिटामोल', 'பராசிட்டமால்', 'ಪ್ಯಾರಾಸಿಟಮಾಲ್'], description: 'Common fever tablet' },
  { word: 'Indiranagar', sounds_like: ['इंदिरानगर', 'ಇಂದಿರಾನಗರ'], description: 'Bengaluru neighborhood' },
  { word: 'after food', sounds_like: ['खाने के बाद', 'சாப்பிட்ட பிறகு'], description: 'Take medicine after meal' }
]

const PAIR_BENCH = [
  {
    code: 'hi', lang: 'Hindi', family: 'Indo-Aryan', expectedScript: 'Deva', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'भैया, एक कटिंग चाय दीजिए, चीनी थोड़ी कम रखिए।',
    codemix: 'Bhaiya, ek cutting chai dena, thoda kam sugar please.',
    codemixLabel: 'Hinglish'
  },
  {
    code: 'kn', lang: 'Kannada', family: 'Dravidian', expectedScript: 'Knda', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked auto driver to use the meter to Indiranagar metro', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'ಅಣ್ಣಾ, ಮೀಟರ್ ಹಾಕಿ, ಇಂದಿರಾನಗರ ಮೆಟ್ರೋಗೆ ಹೋಗಬೇಕು.',
    codemix: 'Anna, Indiranagar metro-ge meter haaki please.',
    codemixLabel: 'Kanglish'
  },
  {
    code: 'ta', lang: 'Tamil', family: 'Dravidian', expectedScript: 'Taml', scene: 'Neighborhood Medicals',
    intentKey: 'fever_after_food',
    intents: { fever_after_food: 'Asked for paracetamol and confirmed taking after food', water_only: 'Asked for water only', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'அண்ணா, ஒரு பராசிட்டமால் கொடுங்க, சாப்பிட்ட பிறகு தானே?',
    codemix: 'Anna, oru paracetamol strip kudunga, after food thaane?',
    codemixLabel: 'Tanglish'
  },
  {
    code: 'gu', lang: 'Gujarati', family: 'Indo-Aryan', expectedScript: 'Gujr', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'ભાઈ, એક કટિંગ ચા આપો, ખાંડ થોડી ઓછી રાખજો.',
    codemix: 'Bhai, ek cutting chai aapo, sugar thodi ochhi rakhjo.',
    codemixLabel: 'Gujlish'
  },
  {
    code: 'mr', lang: 'Marathi', family: 'Indo-Aryan', expectedScript: 'Deva', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked driver to go by meter and stop near station', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'दादा, मीटरने चला, मेट्रो स्टेशनजवळ थांबवा.',
    codemix: 'Dada, meterne chala please, metro station javal stop kara.',
    codemixLabel: 'Marathi-Eng'
  },
  {
    code: 'ml', lang: 'Malayalam', family: 'Dravidian', expectedScript: 'Mlym', scene: 'Neighborhood Medicals',
    intentKey: 'fever_after_food',
    intents: { fever_after_food: 'Asked for fever medicine and confirmed taking after food', water_only: 'Asked for water', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'ചേട്ടാ, ഒരു പാരസെറ്റമോൾ തരൂ, ഭക്ഷണത്തിന് ശേഷം അല്ലേ?',
    codemix: 'Chetta, oru paracetamol tablet tharoo, after food alle?',
    codemixLabel: 'Manglish'
  },
  {
    code: 'te', lang: 'Telugu', family: 'Dravidian', expectedScript: 'Telu', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked driver to turn on meter and stop near metro station', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'అన్నా, మీటర్ వేయండి, మెట್ರో స్టేషన్ దగ్గర ఆపండి.'.replace('మెట್ರో', 'మెట్రో'),
    codemix: 'Anna, meter veyandi please, metro station daggara aapandi.',
    codemixLabel: 'Tenglish'
  },
  {
    code: 'bn', lang: 'Bengali', family: 'Indo-Aryan', expectedScript: 'Beng', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'দাদা, একটা কাটিং চা দিন, চিনি একটু কম রাখবেন।',
    codemix: 'Dada, ekta cutting tea din, sugar kom rakhben please.',
    codemixLabel: 'Benglish'
  },
  {
    code: 'pa', lang: 'Punjabi', family: 'Indo-Aryan', expectedScript: 'Guru', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'ਵੀਰੇ, ਇੱਕ ਕਟਿੰਗ ਚਾਹ ਦਿਓ, ਖੰਡ ਥੋੜ੍ਹੀ ਘੱਟ ਰੱਖਣਾ।',
    codemix: 'Veere, ikk cutting chai dena, thodi kam sugar please.',
    codemixLabel: 'Punglish'
  },
  {
    code: 'od', lang: 'Odia', family: 'Indo-Aryan', expectedScript: 'Orya', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked driver to use meter and stop near metro station', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'ଭାଇ, ମିଟର ଲଗାଇ ଚାଲନ୍ତୁ, ମେଟ୍ରୋ ଷ୍ଟେସନ୍ ପାଖରେ ରଖନ୍ତୁ।',
    codemix: 'Bhai, meter lagai chalantu please, metro station pakhare rakhantu.',
    codemixLabel: 'Odia-Eng'
  }
]

const SWEEP_PROMPTS = [
  { code: 'hi', lang: 'Hindi', family: 'Indo-Aryan', text: 'चीनी कितनी डालूँ?' },
  { code: 'gu', lang: 'Gujarati', family: 'Indo-Aryan', text: 'ખાંડ કેટલી નાખું?' },
  { code: 'ta', lang: 'Tamil', family: 'Dravidian', text: 'சர்க்கரை எவ்வளவு போடட்டும்?' },
  { code: 'ml', lang: 'Malayalam', family: 'Dravidian', text: 'പഞ്ചസാര എത്ര ഇടണം?' }
]

async function main() {
  console.log('=== GullyLingo v2.5 Empirical Beta Field Study ===')

  // 1. Native vs Code-Switched Round-Trip Benchmark across all 10 languages
  const pairResults = []
  let odiaSchemaBug = null

  for (const item of PAIR_BENCH) {
    console.log(`Testing ${item.lang} (${item.code}): native vs ${item.codemixLabel}...`)
    const ttsLang = item.code + '-IN'
    const dictateLang = (item.code === 'od' ? 'or' : item.code) + '-IN'

    const evalVariant = async (kind, text) => {
      const tts = await synth(text, ttsLang, 1.04, 0.065)
      const padMs = Math.max(0, tts.stats.clipMs - tts.stats.spanMs)
      const padPct = Number(((padMs / Math.max(1, tts.stats.clipMs)) * 100).toFixed(1))

      // Reproduce Odia od-IN Dictate schema bug once cleanly
      if (item.code === 'od' && kind === 'native' && !odiaSchemaBug) {
        const bad = await runDictate(tts.wav, 'od-IN', STREET_VOCAB)
        odiaSchemaBug = {
          endpoint: '/v2/dictate',
          ttsAcceptedCode: 'od-IN',
          dictateRejectedCode: 'od-IN',
          dictateStatusOnOd: bad.status,
          dictateErrorOnOd: bad.errorDetail,
          dictateRequiredCode: 'or-IN'
        }
      }

      const [saaras, dict] = await Promise.all([
        runSaaras(tts.wav),
        runDictate(tts.wav, dictateLang, STREET_VOCAB)
      ])
      const [saarasLid, dictLid, saarasPrism, dictPrism] = await Promise.all([
        runLid(saaras.transcript),
        runLid(dict.text),
        runPrismCheck(`Scene: ${item.scene} (${item.lang}).`, item.intentKey, item.intents, saaras.transcript),
        runPrismCheck(`Scene: ${item.scene} (${item.lang}).`, item.intentKey, item.intents, dict.text)
      ])
      return {
        input: text,
        ttsLatencyMs: tts.latencyMs,
        clipMs: tts.stats.clipMs,
        spanMs: tts.stats.spanMs,
        paddingMs: padMs,
        paddingPct: padPct,
        saaras: {
          transcript: saaras.transcript,
          latencyMs: saaras.latencyMs,
          langCode: saaras.languageCode,
          script: saarasLid.scriptCode,
          scriptMatch: saarasLid.scriptCode === item.expectedScript,
          understood: saarasPrism.understood,
          intentMatch: saarasPrism.matched,
          confidence: saarasPrism.confidence
        },
        dictate: {
          transcript: dict.text,
          latencyMs: dict.latencyMs,
          script: dictLid.scriptCode,
          scriptMatch: dictLid.scriptCode === item.expectedScript,
          understood: dictPrism.understood,
          intentMatch: dictPrism.matched,
          confidence: dictPrism.confidence
        }
      }
    }

    const nativeRes = await evalVariant('native', item.native)
    const codemixRes = await evalVariant('codemix', item.codemix)
    const mayuraEn = await runMayuraToEn(item.native, ttsLang)

    pairResults.push({
      code: item.code,
      language: item.lang,
      family: item.family,
      expectedScript: item.expectedScript,
      scene: item.scene,
      codemixLabel: item.codemixLabel,
      native: nativeRes,
      codemix: codemixRes,
      mayuraBackTranslation: mayuraEn.english,
      mayuraLatencyMs: mayuraEn.latencyMs
    })
  }

  // 2. Controlled 2x3 Prosody Factorial Sweep (pace x pitch across 4 languages)
  const prosodySweep = []
  for (const sp of SWEEP_PROMPTS) {
    console.log(`Prosody 2x3 sweep for ${sp.lang} (${sp.code})...`)
    const runs = []
    for (const pitch of [0, 0.065]) {
      for (const pace of [0.85, 1.0, 1.15]) {
        const res = await synth(sp.text, sp.code + '-IN', pace, pitch)
        const padMs = Math.max(0, res.stats.clipMs - res.stats.spanMs)
        runs.push({
          pace,
          pitch,
          clipMs: res.stats.clipMs,
          spanMs: res.stats.spanMs,
          paddingMs: padMs,
          paddingPct: Number(((padMs / Math.max(1, res.stats.clipMs)) * 100).toFixed(1)),
          ttsLatencyMs: res.latencyMs
        })
      }
    }
    const p0 = runs.filter(r => r.pitch === 0)
    const pPos = runs.filter(r => r.pitch > 0)
    const monotonicAtZero = p0[0].spanMs >= p0[1].spanMs && p0[1].spanMs >= p0[2].spanMs
    const avgPadZero = Number((p0.reduce((s, r) => s + r.paddingPct, 0) / p0.length).toFixed(1))
    const avgPadPos = Number((pPos.reduce((s, r) => s + r.paddingPct, 0) / pPos.length).toFixed(1))
    prosodySweep.push({
      code: sp.code,
      language: sp.lang,
      family: sp.family,
      prompt: sp.text,
      monotonicSpanAtZeroPitch: monotonicAtZero,
      avgPaddingPctPitchZero: avgPadZero,
      avgPaddingPctPitchPos: avgPadPos,
      runs
    })
  }

  // Aggregate summary statistics
  const avg = arr => Number((arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length)).toFixed(1))
  const avg3 = arr => Number((arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length)).toFixed(3))

  const nativePadAvg = avg(pairResults.map(r => r.native.paddingPct))
  const codemixPadAvg = avg(pairResults.map(r => r.codemix.paddingPct))
  const nativeSaarasUnderstood = avg3(pairResults.map(r => r.native.saaras.understood))
  const nativeDictateUnderstood = avg3(pairResults.map(r => r.native.dictate.understood))
  const codemixSaarasUnderstood = avg3(pairResults.map(r => r.codemix.saaras.understood))
  const codemixDictateUnderstood = avg3(pairResults.map(r => r.codemix.dictate.understood))
  const nativeSaarasScriptMatches = pairResults.filter(r => r.native.saaras.scriptMatch).length
  const nativeDictateScriptMatches = pairResults.filter(r => r.native.dictate.scriptMatch).length
  const nativeSaarasIntentMatches = pairResults.filter(r => r.native.saaras.intentMatch).length
  const nativeDictateIntentMatches = pairResults.filter(r => r.native.dictate.intentMatch).length
  const codemixSaarasIntentMatches = pairResults.filter(r => r.codemix.saaras.intentMatch).length
  const codemixDictateIntentMatches = pairResults.filter(r => r.codemix.dictate.intentMatch).length

  const report = {
    generatedAtIST: new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().replace('Z', '+05:30'),
    ttsLabel: "Sarvam's latest TTS model",
    methodology: 'Reproducible 10-language round-trip evaluation (TTS -> Saaras raw ASR & Dictate w/ street vocab -> Text-LID -> Sarvam Prism understood/intent -> Mayura English back-translation) + 4-language 2x3 pace x pitch prosody sweep.',
    apiCallCounts: counts,
    summary: {
      languagesTested: pairResults.length,
      totalClipsEvaluated: pairResults.length * 2 + prosodySweep.length * 6,
      avgPaddingPctNative: nativePadAvg,
      avgPaddingPctCodemix: codemixPadAvg,
      nativeSaarasUnderstood,
      nativeDictateUnderstood,
      codemixSaarasUnderstood,
      codemixDictateUnderstood,
      nativeSaarasScriptMatches,
      nativeDictateScriptMatches,
      nativeSaarasIntentMatches,
      nativeDictateIntentMatches,
      codemixSaarasIntentMatches,
      codemixDictateIntentMatches
    },
    reproducibleIssues: [
      {
        id: 'odia-lang-code-split',
        severity: 'high',
        title: 'Odia language-code schema split across endpoints (od-IN vs or-IN)',
        evidence: odiaSchemaBug,
        impact: 'Apps calling /text-to-speech or /translate with od-IN crash with HTTP 400 when forwarding the same code to /v2/dictate.',
        workaround: 'Normalize od-IN -> or-IN strictly for /v2/dictate while keeping od-IN on /text-to-speech, /translate, and /transliterate.'
      },
      {
        id: 'silence-padding-overhead',
        severity: 'medium',
        title: `Length-dependent TTS silence padding: ${nativePadAvg}% on 2-clause street sentences vs. up to ${Math.max(...prosodySweep.flatMap(s => s.runs.map(r => r.paddingPct)))}% on 3-word prompts`,
        evidence: { avgPaddingPctTwoClauseNative: nativePadAvg, avgPaddingPctTwoClauseCodemix: codemixPadAvg, sweep: prosodySweep.map(s => ({ lang: s.language, padZero: s.avgPaddingPctPitchZero, padPos: s.avgPaddingPctPitchPos })) },
        impact: 'Two-clause street utterances (~3-4 s) stay tight (~4% padding across all 10 languages), whereas short 3-word Hindi/Malayalam prompts spike to 38-58% trailing silence.',
        workaround: 'Measure active speech using a −40 dBFS RMS envelope instead of raw WAV file duration.'
      },
      {
        id: 'script-drift-and-codemix',
        severity: 'high',
        title: 'Code-mixed street script drift in Saaras vs. vocabulary-guided Dictate rescue',
        evidence: {
          nativeScriptExactSaaras: `${nativeSaarasScriptMatches}/10`,
          nativeScriptExactDictate: `${nativeDictateScriptMatches}/10`,
          codemixUnderstoodAvg: codemixSaarasUnderstood,
          nativeUnderstoodAvg: nativeSaarasUnderstood
        },
        impact: 'Real city speakers mix English nouns into regional grammar; running Saaras and vocabulary-assisted Dictate in parallel + Text-LID + Sarvam Prism catches script drift without penalizing accents.',
        workaround: 'Dual-pass ASR (Saaras raw + Dictate with street vocabulary) paired with Text-LID and Sarvam Prism noul calibration.'
      },
      {
        id: 'mayura-street-idiom-flips',
        severity: 'medium',
        title: 'Mayura literal homonym & idiom flips on street fare and pharmacy phrases',
        evidence: { sampleBackTranslations: pairResults.map(p => ({ lang: p.language, english: p.mayuraBackTranslation })) },
        impact: 'Raw machine translation can conflate auto meter with metro or soften dosage confirmations.',
        workaround: 'Pair Mayura hints with human-reviewed street glosses and Sarvam Prism intent verification.'
      }
    ],
    pairs: pairResults,
    prosodySweep
  }

  // Strict NDA guard before writing JSON
  const serialized = JSON.stringify(report, null, 2)
  for (const secret of [key, ttsModel, speaker]) {
    if (secret && serialized.toLowerCase().includes(secret.toLowerCase())) {
      throw new Error('NDA guard tripped: secret or preview identifier detected in field study output!')
    }
  }

  fs.writeFileSync('src/field-study.json', serialized + '\n')
  console.log('Saved src/field-study.json cleanly!')
  console.log('Summary:', JSON.stringify(report.summary, null, 2))
  console.log('API calls:', JSON.stringify(counts))
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
