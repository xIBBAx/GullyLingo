// Local editorial recordings. Only approved fictional dialogue is synthesised.
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { phrase, ready } from './sarvam.mjs'
import { duration } from './benchmark.mjs'

if (!process.argv.includes('--record')) throw Error('Use --record to generate speech with your own credits.')
const orders = JSON.parse(readFileSync('src/mohan-orders.json', 'utf8'))
const lines = [...orders.split.lines, ...orders.both.lines, orders.suggestedReply]
const cache = '.private/mohan-contrast/voice'
const sha = data => createHash('sha256').update(data).digest('hex')
if (!ready || lines.length !== 7 || lines.some(row => !/^(?:(?:both|split)-(?:ask|change|confirm)|check-bill)$/.test(row.key))) {
  throw Error('Check the publisher environment and the seven fictional lines.')
}
mkdirSync(cache, { recursive: true, mode: 0o700 })
const preview = process.argv.includes('--preview')
const customer = process.env.SARVAM_CUSTOMER_SPEAKER
for (const { key, role, text } of lines) {
  if (preview && key !== 'both-change') continue
  const body = { ...phrase(0, 'line', 'street', 1, 'hi', 'chai'), text, pitch: 0, pace: 1 }
  if (role === 'user' && customer) body.speaker = customer
  const path = cache + '/' + key + '-' + sha(JSON.stringify(body)).slice(0, 16) + '.wav'
  if (existsSync(path)) continue
  const response = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
    headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!response.ok) throw Error('Recording request returned HTTP ' + response.status + '.')
  const bytes = Buffer.from((await response.json()).audios?.[0] || '', 'base64')
  const stats = duration(bytes)
  if (stats.spanMs < 200 || stats.clipMs > 16000) throw Error('Listen to ' + key + ' before proceeding.')
  writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 })
  console.log(key, stats.clipMs, 'ms', stats.spanMs, 'ms active span')
  await pause(1250)
}
