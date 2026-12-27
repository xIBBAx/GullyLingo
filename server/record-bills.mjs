// Voice Mohan's three orders in the nine languages besides Hindi, then check every
// clip with models that never see the script. Publisher task. Uses your own credits.
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { dictate, listen, phrase, ready, translateHint } from './sarvam.mjs'
import { duration } from './benchmark.mjs'

if (!process.argv.includes('--record')) throw Error('Use --record to generate speech with your own credits.')
if (!ready) throw Error('Check the publisher environment.')
const { english, languages } = JSON.parse(readFileSync('server/bill-lines.json', 'utf8'))
const only = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
const cache = '.private/bill-voices'
mkdirSync(cache, { recursive: true, mode: 0o700 })
const reportFile = cache + '/report.json'
const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : {}
const sha = data => createHash('sha256').update(data).digest('hex')
const customer = process.env.SARVAM_CUSTOMER_SPEAKER
let fresh = 0
for (const [lang, { lines }] of Object.entries(languages)) {
  if (only.length && !only.includes(lang)) continue
  for (const [key, [text]] of Object.entries(lines)) {
    const body = { ...phrase(0, 'line', 'street', 1, lang, 'chai'), text, pitch: 0, pace: 1 }
    if ((key.endsWith('-change') || key === 'check-bill') && customer) body.speaker = customer
    const id = sha(JSON.stringify(body)).slice(0, 16)
    const file = `${cache}/${lang}-${key}-${id}.wav`
    if (!existsSync(file)) {
      const response = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
        headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body)
      })
      // A quota or permission answer ends the run. It is never retried.
      if (!response.ok) throw Error(`${lang} ${key}: recording returned HTTP ${response.status}`)
      const bytes = Buffer.from((await response.json()).audios?.[0] || '', 'base64')
      const stats = duration(bytes)
      if (stats.spanMs < 300 || stats.clipMs > 16000) throw Error(`${lang} ${key}: check the duration`)
      writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 })
      fresh++
      await pause(900)
    }
    const entry = report[lang + '-' + key] ??= {}
    if (entry.id === id && entry.saaras && entry.back) continue
    const bytes = readFileSync(file)
    const stats = duration(bytes)
    Object.assign(entry, { id, file, ms: stats.clipMs, spanMs: stats.spanMs, text, english: english[key] })
    for (const [name, run] of [['saaras', () => listen(bytes, 'audio/wav')], ['dictate', () => dictate(bytes, 'audio/wav', lang, 'chai')], ['back', () => translateHint(text, 'en', lang)]]) {
      try {
        const result = await run()
        entry[name] = result.text ?? result.translated ?? null
        if (name === 'saaras') entry.heardAs = result.languageCode
      } catch (error) { entry[name] = null; entry[name + 'Error'] = String(error.status || error.message).slice(0, 60) }
      await pause(250)
    }
    writeFileSync(reportFile, JSON.stringify(report, null, 1), { mode: 0o600 })
    console.log(lang, key, stats.clipMs + ' ms')
  }
}
console.log('Fresh recordings', fresh, '· checked', Object.keys(report).length)
