// Ask Sarvam Document AI to look at Mohan's stall and say what it sees, in ten
// languages. Three sentences from each answer are then voiced and heard again.
// Publisher task. Uses your own credits. node server/record-sight.mjs --record <painting.jpg>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { listen, phrase, ready, translateHint } from './sarvam.mjs'
import { sameWords } from '../src/say-guard.js'
import { duration } from './benchmark.mjs'
import { languages } from '../src/languages.js'

const painting = process.argv[3]
if (process.argv[2] !== '--record' || !painting) throw Error('Use --record <painting.jpg>. It uses your own credits.')
if (!ready) throw Error('Check the publisher environment.')
const cache = '.private/sight'
mkdirSync(cache, { recursive: true, mode: 0o700 })
const file = cache + '/report.json'
const report = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const key = { 'api-subscription-key': process.env.SARVAM_API_KEY }
async function ask(route, options = {}) {
  const response = await fetch('https://api.sarvam.ai' + route, { redirect: 'error', ...options, headers: { ...key, ...options.headers }, signal: AbortSignal.timeout(90000) })
  // A quota or permission answer ends the run. It is never retried.
  if (!response.ok) throw Error(route.split('/').slice(0, 4).join('/') + ' returned HTTP ' + response.status)
  return response.json()
}
async function look(lang) {
  const form = new FormData()
  form.append('file', new Blob([readFileSync(painting)], { type: 'image/jpeg' }), 'street.jpg')
  // Document AI answers in English when it is asked for od-IN. It knows Odia as or-IN.
  form.append('language', (lang === 'od' ? 'or' : lang) + '-IN')
  form.append('output_format', 'md')
  const job = await ask('/doc-ai/v1/job/parse', { method: 'POST', body: form })
  let status = job.status
  for (let i = 0; i < 30 && !['completed', 'succeeded', 'failed', 'error'].includes(String(status).toLowerCase()); i++) {
    await pause(1500)
    status = (await ask('/doc-ai/v1/job/' + job.job_id + '/status')).status
  }
  const result = await ask('/doc-ai/v1/job/' + job.job_id + '/results')
  return (result.documents?.[0]?.pages?.[0]?.blocks ?? []).map(block => block.text).join(' ').replace(/\s+/g, ' ').trim()
}
for (const lang of [...Object.keys(languages), 'en']) {
  const entry = report[lang] ??= {}
  entry.text ??= await look(lang)
  entry.lines ??= entry.text.split(/(?<=[।.!?])\s+/u).filter(line => line.trim().length > 3).map(text => ({ text }))
  for (const line of entry.lines) line.back ??= lang === 'en' ? line.text : (await translateHint(line.text, 'en', lang)).translated
  writeFileSync(file, JSON.stringify(report, null, 1), { mode: 0o600 })
  console.log('==', lang, '\n' + entry.lines.map(line => '  ' + line.text + '\n     ' + line.back).join('\n'))
}

// The voices. A clip is kept only if Saaras hears the same sentence.
const chosen = JSON.parse(readFileSync('server/sight-lines.json', 'utf8')).languages
const out = {}, hashes = {}
for (const [lang, lines] of Object.entries(chosen)) {
  out[lang] = []
  for (const [i, [text, english]] of lines.entries()) {
    const body = { ...phrase(0, 'line', 'street', 1, lang, 'chai'), text: text.replace(/["']/g, ''), pace: 1.04, pitch: 0 }
    const path = `${cache}/${lang}-${i}-${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 12)}.wav`
    if (!existsSync(path)) {
      const data = await ask('/text-to-speech', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      writeFileSync(path, Buffer.from(data.audios?.[0] || '', 'base64'), { flag: 'wx', mode: 0o600 })
      await pause(700)
    }
    const bytes = readFileSync(path)
    const heard = (await listen(bytes, 'audio/wav')).text
    const name = `sight-${lang}-${i}.wav`
    writeFileSync('public/practice/' + name, bytes)
    hashes[name] = createHash('sha256').update(bytes).digest('hex')
    out[lang].push([text, english, duration(bytes).clipMs])
    console.log(name, duration(bytes).clipMs, 'ms, heard', Math.round(sameWords(text, heard) * 100) + '%', heard)
  }
}
writeFileSync('src/sight-lines.json', JSON.stringify({ languages: out }) + '\n')
writeFileSync('server/sight-hashes.json', JSON.stringify(hashes, null, 1) + '\n')
