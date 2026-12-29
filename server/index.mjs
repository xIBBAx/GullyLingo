import http from 'node:http'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ready, PRODUCT_CATALOG, talk, talkCustom, listen, judge, fault,
  translateHint, translateSentence, transliterateLine, detectLanguageScript,
  decideIntent, dictate, culturalNote, semanticSimilarity,
  scanStreetCard, agentTurn, orderTurn, liveTurn, coworkPlan
} from './sarvam.mjs'

export function pageWithOrigin(html, base) {
  if (!base) return html
  const site = new URL(base)
  if (site.protocol !== 'https:' || site.username || site.password || site.host !== site.hostname || site.pathname !== '/' || site.search || site.hash) throw new Error('Use an HTTPS site origin')
  return html.replaceAll('content="/share.png"', 'content="' + site.origin + '/share.png"')
    .replace('</head>', '<link rel="canonical" href="' + site.origin + '/"><meta property="og:url" content="' + site.origin + '/"></head>')
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
}

const publicDirectories = new Set(['/watch', '/watch/pune', '/watch/order', '/watch/bill', '/watch/fare', '/watch/turn', '/watch/aapo', '/watch/reply', '/watch/listen', '/mohan', '/first-look'])
const filmFiles = new Set()
for (const [film, tracks] of Object.entries({
  'two-teas': ['en', 'hi', 'kn'],
  'tea-in-pune': ['en', 'hi', 'mr'],
  'one-small-tea': ['en', 'pa', 'or'],
  'check-the-bill': ['en', 'hi'],
  'the-fare': ['en', 'mr'],
  'your-turn': ['en', 'mr'],
  aapo: ['en', 'gu'],
  'your-voice': ['en', 'mr'],
  listen: ['en', 'hi', 'mr']
})) {
  for (const suffix of ['mp4', 'jpg', ...tracks.map(lang => lang + '.vtt')]) {
    filmFiles.add('practice/' + film + '.' + suffix)
  }
}

async function read(req, maxBytes) {
  let n = 0
  const parts = []
  for await (const part of req) {
    n += part.length
    if (n > maxBytes) throw fault(413)
    parts.push(part)
  }
  return Buffer.concat(parts)
}

const recent = new Map()

// Native players often seek to a chapter before downloading a whole video.
// Serve a single byte range and stream it, including short suffix requests.
// A request with multiple ranges or an unknown validator gets the full file.
function serveVideo(req, res, file) {
  const size = fs.statSync(file).size
  const range = req.method === 'GET' && !req.headers['if-range']
    ? /^bytes=(\d*)-(\d*)$/i.exec(req.headers.range?.trim() || '')
    : null
  const partial = range && (range[1] || range[2])
  const start = !partial ? 0 : range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
  const end = partial && range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
  res.setHeader('Accept-Ranges', 'bytes')
  if (partial && (start > end || start >= size)) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + size, 'Content-Length': 0 })
    return res.end()
  }
  if (partial) res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
  res.writeHead(partial ? 206 : 200, {
    'Content-Type': types[path.extname(file)],
    'Content-Length': end - start + 1
  })
  if (req.method === 'HEAD' || !size) return res.end()
  const stream = fs.createReadStream(file, { start, end })
  res.once('close', () => stream.destroy())
  stream.once('error', () => res.destroy())
  stream.pipe(res)
}

export function createServer({ assetRoot = new URL('../dist/', import.meta.url) } = {}) {
  const root = fileURLToPath(new URL('./', assetRoot))
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Permissions-Policy', 'microphone=(self),camera=(self),geolocation=()')
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data: blob:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    const json = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname.startsWith('/api/')) {
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw fault(403)
        if (req.headers['sec-fetch-site'] === 'cross-site') throw fault(403)
        if (url.pathname === '/api/status' && req.method === 'GET') return json(200, { ready })
        if (url.pathname === '/api/capabilities' && req.method === 'GET') return json(200, { ready, productCount: PRODUCT_CATALOG.length, products: PRODUCT_CATALOG })
        if (req.method !== 'POST') throw fault(405)
        if (req.headers['x-gullylingo'] !== '1') throw fault(403)
        const from = req.socket.remoteAddress, now = Date.now()
        const seen = (recent.get(from) || []).filter(t => now - t < 60000)
        if (seen.length >= 80) throw fault(429)
        if (recent.size >= 500) recent.clear()
        recent.set(from, [...seen, now])

        const type = (req.headers['content-type'] || '').split(';')[0].trim()
        if (url.pathname === '/api/live-turn') {
          const lang = url.searchParams.get('lang') || 'hi'
          const scene = url.searchParams.get('scene') || 'chai'
          const step = Number(url.searchParams.get('step') || 0)
          const wantAudio = url.searchParams.get('replyAudio') !== '0'
          return json(200, await liveTurn(await read(req, 1_000_000), type, lang, scene, step, wantAudio))
        }
        if (url.pathname === '/api/listen') return json(200, await listen(await read(req, 1_000_000), type))
        if (url.pathname === '/api/dictate') {
          const lang = url.searchParams.get('lang') || 'hi'
          const scene = url.searchParams.get('scene') || 'chai'
          const mode = url.searchParams.get('mode') || 'transcribe'
          return json(200, await dictate(await read(req, 1_000_000), type, lang, scene, mode))
        }
        if (url.pathname === '/api/scan-menu') {
          const filename = url.searchParams.get('name') || 'menu.png'
          const lang = url.searchParams.get('lang') || 'en-IN'
          const targetLang = url.searchParams.get('targetLang') || 'hi'
          return json(200, await scanStreetCard(await read(req, 4_000_000), filename, type, lang, targetLang))
        }

        if (type !== 'application/json') throw fault(415)
        let body
        const bytes = await read(req, url.pathname === '/api/order' ? 9000 : 3000)
        try { body = JSON.parse(bytes) } catch { throw fault(400) }
        if (!body || typeof body !== 'object') throw fault(400)

        if (url.pathname === '/api/say') {
          const result = await talk(body.step, body.part, body.mode, body.speed, body.lang, body.scene || 'chai')
          res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': result.bytes.length, 'Cache-Control': 'private, no-store', 'X-Audio-Cache': result.hit ? 'hit' : 'miss' })
          return res.end(result.bytes)
        }
        if (url.pathname === '/api/say-custom') {
          const result = await talkCustom({ text: body.text, lang: body.lang || 'hi', mode: body.mode || 'street', pace: body.pace, pitch: body.pitch })
          res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': result.bytes.length, 'Cache-Control': 'private, no-store', 'X-GullyLingo-Cache': result.hit ? 'hit' : 'miss', 'X-Sarvam-Latency-Ms': String(result.latencyMs || 1) })
          return res.end(result.bytes)
        }
        if (url.pathname === '/api/grade') return json(200, await judge(body.step, body.text, body.lang, body.scene || 'chai'))
        if (url.pathname === '/api/decide') return json(200, await decideIntent(body.step, body.text, body.lang, body.scene || 'chai'))
        if (url.pathname === '/api/translate') return json(200, body.sentence === true
          ? await translateSentence(body.text, body.target, body.source || 'auto', body.speaker) : await translateHint(body.text, body.target, body.source || 'en'))
        if (url.pathname === '/api/transliterate') return json(200, await transliterateLine(body.text, body.source || 'hi', body.target || 'en', body.spoken !== false))
        if (url.pathname === '/api/detect-language') return json(200, await detectLanguageScript(body.text))
        if (url.pathname === '/api/culture') return json(200, await culturalNote(body.step, body.lang, body.scene || 'chai'))
        if (url.pathname === '/api/similarity') return json(200, await semanticSimilarity(body.utterance, body.expected))
        if (url.pathname === '/api/order') return json(200, await orderTurn(body))
        if (url.pathname === '/api/agent-turn') {
          const r = await agentTurn(body.scene || 'chai', body.lang || 'hi', body.history || [], body.utterance || '')
          if (body.speak && r.reply && r.source !== 'guided-counter') {
            try {
              const tts = await talkCustom({ text: r.reply, lang: body.lang || 'hi', mode: 'street' })
              return json(200, { ...r, audioBase64: tts.bytes.toString('base64'), ttsLatencyMs: tts.latencyMs || 1 })
            } catch {}
          }
          return json(200, r)
        }
        if (url.pathname === '/api/dub') throw fault(ready ? 404 : 503)
        if (url.pathname === '/api/cowork-plan') return json(200, await coworkPlan({ city: body.city || 'Bengaluru', lang: body.lang || 'kn', goal: body.goal || '' }))
        throw fault(404)
      }

      if (!['GET', 'HEAD'].includes(req.method)) throw fault(405)
      if (publicDirectories.has(url.pathname)) {
        res.writeHead(308, { Location: url.pathname + '/' + url.search })
        return res.end()
      }
      const rel = url.pathname.slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '')
      const page = rel.endsWith('/index.html') && publicDirectories.has('/' + rel.slice(0, -'/index.html'.length))
      if (!page && !filmFiles.has(rel) &&
          !/^(?:assets\/[\w.-]+|voices\/[\w.-]+\.wav|practice\/(?:(?:chai|bill|say|heard|sight|meera|stall)-[\w-]+\.wav|study\/[a-z]{2}-(?:native|codemix|p\d+-t\d+)\.wav|voice-lab-hindi\.(?:mp4|vtt))|scenes\/[\w/-]+\.(?:avif|webp|png|jpg|webm|mp4)|index\.html|share\.png|kettle\.svg|icon-192\.png|icon-512\.png|manifest\.webmanifest|sw\.js|robots\.txt|sitemap\.xml|llms\.txt)$/.test(rel)) throw fault(404)
      const file = path.resolve(root, rel)
      if (!file.startsWith(root) || !types[path.extname(file)] || !fs.existsSync(file)) throw fault(404)
      if (file.endsWith('.mp4') || file.endsWith('.webm')) return serveVideo(req, res, file)
      const buffer = rel === 'index.html' ? Buffer.from(pageWithOrigin(fs.readFileSync(file, 'utf8'), process.env.PUBLIC_ORIGIN)) : fs.readFileSync(file)
      if (rel === 'index.html') {
        // Authorise only the shipped poster preload. Browsers normalise CRLF
        // before computing the script digest even on Windows checkouts.
        const preload = /<script id="stage-preload">([\s\S]*?)<\/script>/.exec(buffer.toString('utf8'))?.[1]
        if (preload) {
          const digest = createHash('sha256').update(preload.replace(/\r\n?/g, '\n')).digest('base64')
          const policy = res.getHeader('Content-Security-Policy')
          res.setHeader('Content-Security-Policy', policy.replace("script-src 'self'", "script-src 'self' 'sha256-" + digest + "'"))
        }
      }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)], 'Content-Length': buffer.length })
      res.end(req.method === 'HEAD' ? undefined : buffer)
    } catch (e) {
      json([400, 403, 404, 405, 413, 415, 422, 429, 503].includes(e.status) ? e.status : 502, { error: 'Unable to complete this turn.' })
    }
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--dev')) {
    const { build } = await import('vite')
    const watcher = await build({ build: { watch: {} } })
    await new Promise(resolve => watcher.on('event', e => { if (e.code === 'END') resolve() }))
  }
  const port = Number(process.env.PORT || 4173)
  const host = process.env.HOST_BIND || '127.0.0.1'
  createServer().listen(port, host, () => console.log('Gully Lingo listening on http://' + host + ':' + port))
}
