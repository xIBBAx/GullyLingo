import results from './reversed-pair.json' with { type: 'json' }
import { practiceExchange, withReply } from './study-audio.js'

// These measurements apply only to the two named takes. Check the sources
// and the audibly compared files before playing anything under these labels.
async function verify(bytes, metadata) {
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== metadata.bytes) throw Error('Unknown voice file')
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const hex = Array.from(digest, value => value.toString(16).padStart(2, '0')).join('')
  if (hex !== metadata.sha256) throw Error('The voice file changed')
}

export async function reverseVoices(punjabi, odia) {
  const pa = punjabi.slice(0)
  const od = odia.slice(0)
  await Promise.all([verify(pa, results.sources.pa), verify(od, results.sources.od)])
  async function pair(first, second, measured) {
    const raw = withReply(first, second)
    const aligned = practiceExchange(first, second, results.requestedMs).audio
    await Promise.all([verify(raw, measured.raw), verify(aligned, measured.aligned)])
    return { raw, aligned }
  }
  return {
    'pa-od': await pair(pa, od, results.directions['pa-od']),
    'od-pa': await pair(od, pa, results.directions['od-pa'])
  }
}
