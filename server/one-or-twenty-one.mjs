// Does "just one" sound like "twenty-one" in Punjabi? Two sentences, six takes
// each, two listening models. Publisher task. Uses your own credits.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { dictate, listen, phrase, ready } from './sarvam.mjs'
import { duration } from './benchmark.mjs'

if (!process.argv.includes('--record')) throw Error('Use --record to generate speech with your own credits.')
if (!ready) throw Error('Check the publisher environment.')
const lines = { just: 'ਓ ਨਹੀਂ, ਇੱਕ ਹੀ ਦਿਓ ਜੀ। ਖੰਡ ਘੱਟ।', only: 'ਓ ਨਹੀਂ, ਬਸ ਇੱਕ ਦਿਓ ਜੀ। ਖੰਡ ਘੱਟ।', twenty: 'ਓ ਨਹੀਂ, ਇੱਕੀ ਦਿਓ ਜੀ। ਖੰਡ ਘੱਟ।' }
const cache = '.private/one-or-twenty-one'
mkdirSync(cache, { recursive: true, mode: 0o700 })
const takes = []
for (const [line, text] of Object.entries(lines)) for (const pace of [.85, 1, 1.15]) for (const pitch of [0, .065]) {
  const body = { ...phrase(0, 'line', 'street', 1, 'pa', 'chai'), text, pace, pitch }
  const file = `${cache}/${line}-${pace}-${pitch}-${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 10)}.wav`
  if (!existsSync(file)) {
    const response = await fetch('https://api.sarvam.ai/text-to-speech', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!response.ok) throw Error('Speech returned HTTP ' + response.status)
    writeFileSync(file, Buffer.from((await response.json()).audios?.[0] || '', 'base64'), { flag: 'wx', mode: 0o600 })
    await pause(700)
  }
  const bytes = readFileSync(file)
  const saaras = (await listen(bytes, 'audio/wav')).text
  await pause(250)
  const dictated = (await dictate(bytes, 'audio/wav', 'pa', 'chai')).text
  await pause(250)
  takes.push({ line, text, pace, pitch, ms: duration(bytes).clipMs, file, saaras, dictate: dictated })
  console.log(line, pace, pitch, '| S', saaras, '| D', dictated)
}
writeFileSync(cache + '/report.json', JSON.stringify(takes, null, 1), { mode: 0o600 })
