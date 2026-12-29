// Two things a plain file host does not do by itself.
// 1. The app saves "index.html" for offline use, and a saved redirect cannot open a page.
//    So the page is answered at that name too, without sending the browser somewhere else.
// 2. Safari only plays a film that it can fetch in parts.
import sizes from './film-sizes.json' with { type: 'json' }

const PART = /^bytes=(\d*)-(\d*)$/

export function partOf(header, size) {
  const [, first, last] = PART.exec(header ?? '') ?? []
  if (first === undefined || (!first && !last)) return null
  const from = first ? Number(first) : Math.max(0, size - Number(last))
  const to = first && last ? Math.min(size - 1, Number(last)) : size - 1
  return from <= to && from < size ? [from, to] : 'none'
}

/** Pass on only some bytes of a film, without keeping the film in memory. */
function between(from, to) {
  let at = 0
  return new TransformStream({
    transform(chunk, out) {
      const a = Math.max(0, from - at), b = Math.min(chunk.byteLength, to + 1 - at)
      at += chunk.byteLength
      if (a < b) out.enqueue(chunk.subarray(a, b))
      if (at > to) out.terminate()
    }
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.endsWith('/index.html')) {
      url.pathname = url.pathname.slice(0, -'index.html'.length)
      return env.ASSETS.fetch(new Request(url, request))
    }
    const wanted = request.headers.get('Range')
    const headers = new Headers(request.headers)
    headers.delete('Range')
    const film = await env.ASSETS.fetch(new Request(request, { headers }))
    if (film.status !== 200) return film
    const answer = new Headers(film.headers), size = sizes[url.pathname]
    answer.set('Accept-Ranges', 'bytes')
    const part = size && request.method === 'GET' ? partOf(wanted, size) : null
    if (!part) return new Response(film.body, { status: 200, headers: answer })
    if (part === 'none') { answer.set('Content-Range', `bytes */${size}`); answer.delete('Content-Length'); return new Response(null, { status: 416, headers: answer }) }
    const [from, to] = part
    answer.set('Content-Range', `bytes ${from}-${to}/${size}`)
    answer.set('Content-Length', String(to - from + 1))
    return new Response(from === 0 && to === size - 1 ? film.body : film.body.pipeThrough(between(from, to)), { status: 206, headers: answer })
  }
}
