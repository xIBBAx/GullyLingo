// Explicit, bounded publisher task. No live credentials are shipped to players.
// Outputs contain just the scripted synthesized WAVs and numerical reports.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { phrase, ready } from './sarvam.mjs'
import { languages } from '../src/languages.js'
import { getLesson } from '../src/lesson.js'
import { SCENE_IDS } from '../src/scenes.js'
import { duration } from './benchmark.mjs'

const args = process.argv.slice(2)
const sceneArg = args.find(a => a.startsWith('--scene='))?.slice('--scene='.length)
const runPaceOnly = args.includes('--pace-only')
const selectedLangs = args.filter(a => !a.startsWith('--'))

if (!ready) throw Error('Configure an authorized server first.')
const scenesToRun = sceneArg ? [sceneArg] : ['chai']
if (scenesToRun.some(s => !SCENE_IDS.includes(s))) throw Error('Unsupported scene: ' + sceneArg)
const codes = selectedLangs.length ? Array.from(new Set(selectedLangs)) : Object.keys(languages)
if (codes.some(c => !Object.hasOwn(languages, c))) throw Error('Unsupported language')

const out = path.resolve('.private/release-audio')
fs.mkdirSync(out, { recursive: true })
const cache = path.resolve('.private/audio')
fs.mkdirSync(cache, { recursive: true })

async function synthOnce(body) {
  const id = createHash('sha256').update(JSON.stringify(body)).digest('hex')
  const file = path.join(cache, id + '.wav')
  if (fs.existsSync(file)) return { bytes: fs.readFileSync(file), hit: true }
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(90000)
  })
  if (!res.ok) {
    console.warn('TTS HTTP', res.status, body.language_code)
    if ([401, 402, 403, 429].includes(res.status)) process.exit(1)
    throw Error('TTS HTTP ' + res.status)
  }
  const wav = Buffer.from((await res.json()).audios?.[0] || '', 'base64')
  const stats = duration(wav)
  if (stats.clipMs > 16000 || stats.spanMs < 150) throw Error('Unexpected duration: ' + JSON.stringify(stats))
  fs.writeFileSync(file, wav, { mode: 0o600 })
  await pause(520)
  return { bytes: wav, hit: false }
}

let calls = 0, failed = 0
const durationReport = {}

for (const sceneId of scenesToRun) {
  durationReport[sceneId] = {}
  for (const code of codes) {
    const rows = getLesson(code, sceneId)
    let done = 0
    durationReport[sceneId][code] = []
    for (const i of rows.keys()) {
      const turnStats = {}
      for (const [part, mode] of [['line', 'clear'], ['line', 'street'], ['model', 'clear'], ['response', 'street']]) {
        const data = phrase(i, part, mode, 1, code, sceneId)
        try {
          const { bytes, hit } = await synthOnce(data)
          if (!hit) calls++
          const stats = duration(bytes)
          if (stats.spanMs < 150 || stats.clipMs > 16000) throw Error('Audio check failed')
          const filename = sceneId === 'chai'
            ? [code, i, part, mode].join('-') + '.wav'
            : [sceneId, code, i, part, mode].join('-') + '.wav'
          fs.writeFileSync(path.join(out, filename), bytes)
          if (part === 'line') turnStats[mode] = stats
          done++
        } catch (err) {
          console.warn(sceneId, code, i, part, mode, err.message)
          if (++failed > 3) process.exit(1)
        }
      }
      durationReport[sceneId][code].push(turnStats)
    }
    console.log(sceneId, languages[code][0], done, 'verified clips')
  }
}

if (runPaceOnly) {
  console.log('Running controlled pitch-fixed pace-only experiment (pitch = 0)...')
  const base = phrase(1, 'line', 'clear', 1, 'hi', 'chai')
  const expFile = path.resolve('.private/pace-only-experiment.json')
  const results = []
  for (const pace of [0.85, 1.0, 1.15]) {
    const body = { ...base, pace, pitch: 0 }
    const t0 = performance.now()
    const { bytes, hit } = await synthOnce(body)
    const latencyMs = Math.round(performance.now() - t0)
    if (!hit) calls++
    const stats = duration(bytes)
    results.push({
      text: base.text,
      language: 'hi-IN',
      pitch: 0,
      pace,
      clipMs: stats.clipMs,
      spanMs: stats.spanMs,
      paddingMs: Math.max(0, stats.clipMs - stats.spanMs),
      rateHz: stats.rateHz,
      latencyMs: hit ? null : latencyMs
    })
  }
  fs.writeFileSync(expFile, JSON.stringify({ prompt: base.text, runs: results }, null, 2) + '\n', { mode: 0o600 })
  console.table(results)
}

const reportPath = path.resolve('.private/scene-durations.json')
const prev = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : {}
Object.assign(prev, durationReport)
fs.writeFileSync(reportPath, JSON.stringify(prev, null, 2) + '\n', { mode: 0o600 })
console.log(calls, 'remote requests.', failed, 'failed.')
if (failed) process.exitCode = 1
