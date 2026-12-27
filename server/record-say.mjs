// Saved examples for "Say anything", four everyday lines in ten languages. Sarvam
// voices them, translates each one back and listens to the recording.
// Publisher task. Uses your own credits. node server/record-say.mjs --record
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { listen, phrase, ready, translateHint } from './sarvam.mjs'
import { duration } from './benchmark.mjs'

if (!process.argv.includes('--record')) throw Error('Use --record to generate speech with your own credits.')
if (!ready) throw Error('Check the publisher environment.')
const { english, languages } = JSON.parse(readFileSync('server/say-lines.json', 'utf8'))
const cache = '.private/say'
mkdirSync(cache, { recursive: true, mode: 0o700 })
const file = cache + '/report.json'
const report = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const ask = async (route, body) => {
  const response = await fetch('https://api.sarvam.ai' + route, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body)
  })
  // A quota or permission answer ends the run. It is never retried.
  if (!response.ok) throw Error(route + ' returned HTTP ' + response.status)
  return response.json()
}
for (const [lang, lines] of Object.entries(languages)) for (const [i, [native, roman]] of lines.entries()) {
  const key = lang + '-' + i
  if (report[key]?.native !== native) report[key] = { english: english[i], native, roman }
  const entry = report[key]
  entry.back ??= (await translateHint(native, 'en', lang)).translated
  for (const [name, pace, pitch] of [['street', 1, 0], ['slow', .78, 0]]) {
    const body = { ...phrase(0, 'line', 'street', 1, lang, 'chai'), text: entry.native, pace, pitch }
    const id = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16)
    const path = `${cache}/${key}-${name}-${id}.wav`
    if (!existsSync(path)) {
      const bytes = Buffer.from((await ask('/text-to-speech', body)).audios?.[0] || '', 'base64')
      if (duration(bytes).spanMs < 250) throw Error(key + ': check the clip')
      writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 })
      await pause(700)
    }
    entry[name] = { path, ms: duration(readFileSync(path)).clipMs }
  }
  entry.heard ??= (await listen(readFileSync(entry.street.path), 'audio/wav')).text
  writeFileSync(file, JSON.stringify(report, null, 1), { mode: 0o600 })
  console.log(key, '|', entry.native, '|', entry.back, '|', entry.heard)
}
