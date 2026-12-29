// Unified API transport for Gully Lingo (local Node server OR deployed Cloudflare Worker proxy)
// with automatic, zero-breakage fallback to the 360 verified static clips & pre-scanned cards.

const DEFAULT_WORKER_ORIGIN = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE) || 'https://gullylingo-api.ibrahim-sultan.workers.dev'

export function resolveApiBase(mode = (typeof import.meta !== 'undefined' ? import.meta.env?.MODE : 'development'), search = typeof location !== 'undefined' ? location.search : '') {
  if (mode !== 'pages') return ''
  try {
    const q = new URLSearchParams(search).get('api')
    if (q) {
      const u = new URL(q)
      const localPage = typeof location === 'undefined' || ['127.0.0.1', 'localhost'].includes(location.hostname)
      const okHost = u.origin === new URL(DEFAULT_WORKER_ORIGIN).origin || (localPage && ['127.0.0.1', 'localhost'].includes(u.hostname))
      if ((u.protocol === 'https:' || u.hostname === '127.0.0.1' || u.hostname === 'localhost') && okHost) {
        return u.origin
      }
    }
  } catch {}
  return DEFAULT_WORKER_ORIGIN
}

// The server needs a file extension, never the photo or document's original name.
export function menuUploadName(mime) {
  switch (mime) {
    case 'image/jpeg': return 'menu.jpg'
    case 'image/png': return 'menu.png'
    case 'image/webp': return 'menu.webp'
    case 'application/pdf': return 'menu.pdf'
    default: return null
  }
}

// A rejected input (including silence) can be retried on the same connection.
// Transport, quota and service failures need an explicit fresh readiness check.
export function coachUnavailable(error) {
  const status = error?.status
  return !status || [401, 403, 404, 408, 429].includes(status) || status >= 500
}

export function createApiClient(apiBase = resolveApiBase()) {
  let liveReady = false
  let modeLabel = 'offline'
  let budgetPct = null
  let probeId = 0

  function markOffline() {
    ++probeId
    liveReady = false
    modeLabel = 'offline'
    budgetPct = null
    return { ready: liveReady, mode: modeLabel, budgetPct }
  }

  async function probe(timeoutMs = 3200) {
    const id = ++probeId
    try {
      const res = await fetch(apiBase + '/api/status', { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) throw new Error('status ' + res.status)
      const data = await res.json()
      if (id !== probeId) return { ready: liveReady, mode: modeLabel, budgetPct }
      liveReady = Boolean(data.ready)
      modeLabel = data.mode || (apiBase ? 'cloudflare-worker' : 'local-server')
      budgetPct = data.budget?.remainingPct ?? null
      return { ready: liveReady, mode: modeLabel, budgetPct }
    } catch {
      if (id !== probeId) return { ready: liveReady, mode: modeLabel, budgetPct }
      return markOffline()
    }
  }

  async function postJson(route, payload, timeoutMs = 25000) {
    const t0 = performance.now()
    const res = await fetch(apiBase + '/api/' + route, {
      method: 'POST',
      headers: { 'X-GullyLingo': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs)
    })
    const latencyHeader = Number(res.headers.get('X-Sarvam-Latency-Ms') || 0)
    const cacheHeader = res.headers.get('X-GullyLingo-Cache') || ''
    const remain = res.headers.get('X-Budget-Remaining-Pct')
    if (remain !== null && remain !== '') budgetPct = Number(remain)
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}))
      const err = new Error(errBody.error || String(res.status))
      err.status = res.status
      throw err
    }
    const data = await res.json()
    return { data, latencyMs: latencyHeader || Math.round(performance.now() - t0), cache: cacheHeader }
  }

  async function postBlob(route, blob, qs = '', timeoutMs = 35000) {
    const t0 = performance.now()
    const res = await fetch(apiBase + '/api/' + route + qs, {
      method: 'POST',
      headers: { 'X-GullyLingo': '1', 'Content-Type': blob.type || 'application/octet-stream' },
      body: blob,
      signal: AbortSignal.timeout(timeoutMs)
    })
    const latencyHeader = Number(res.headers.get('X-Sarvam-Latency-Ms') || 0)
    const remain = res.headers.get('X-Budget-Remaining-Pct')
    if (remain !== null && remain !== '') budgetPct = Number(remain)
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}))
      const err = new Error(errBody.error || String(res.status))
      err.status = res.status
      throw err
    }
    const data = await res.json()
    return { data, latencyMs: latencyHeader || Math.round(performance.now() - t0) }
  }

  async function fetchWav(route, payload, timeoutMs = 45000) {
    const t0 = performance.now()
    const res = await fetch(apiBase + '/api/' + route, {
      method: 'POST',
      headers: { 'X-GullyLingo': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs)
    })
    const latencyHeader = Number(res.headers.get('X-Sarvam-Latency-Ms') || 0)
    const cacheHeader = res.headers.get('X-GullyLingo-Cache') || ''
    const remain = res.headers.get('X-Budget-Remaining-Pct')
    if (remain !== null && remain !== '') budgetPct = Number(remain)
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}))
      const err = new Error(errBody.error || String(res.status))
      err.status = res.status
      throw err
    }
    const blob = await res.blob()
    return { blob, latencyMs: latencyHeader || Math.round(performance.now() - t0), cache: cacheHeader }
  }

  return {
    apiBase,
    probe,
    markOffline,
    postJson,
    postBlob,
    fetchWav,
    isLive: () => liveReady,
    mode: () => modeLabel,
    budgetRemainingPct: () => budgetPct
  }
}

export function base64WavToBlob(b64) {
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: 'audio/wav' })
}
