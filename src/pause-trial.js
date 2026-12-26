import catalog from './pause-recordings.json' with { type: 'json' }
import { getScene, getSceneRows } from './scenes.js'
import { clipFileFor } from './pocket-packs.js'
import { measureStudyClip, practiceExchange, withReply } from './study-audio.js'

const RATE = 22050
const HEADER = 44
const ms = frames => Math.round(frames * 1000 / RATE)
// Keep the measurements in frames. Round gaps only after subtraction.
function gap({ spans: [first, middle, last] }, move) {
  return { beforeMs: ms(middle[0] - first[1] - move), afterMs: ms(last[0] - middle[1] + move) }
}

/** @returns {Span[]} */
function timeline({ spans }, move) {
  return spans.map(([from, to], index) => {
    const shift = index === 1 ? move : 0
    return [ms(from - shift), ms(to - shift)]
  })
}

/** @typedef {'A' | 'B' | 'same' | 'unsure' | 'read' | 'skip'} Choice */
/** @typedef {{ beforeMs: number, afterMs: number }} Gaps */
/** @typedef {[number, number]} Span */
/** @typedef {{ speaker: string, text: string, meaning: string }} TranscriptLine */
/** @typedef {{ id: string, lang: keyof typeof catalog, step: number, warmup: boolean,
 * choice: Choice, durationMs: number, transcript: TranscriptLine[],
 * gaps: { A: Gaps, B: Gaps } | null, spans: { A: Span[], B: Span[] } | null }} Reveal */

function transcript(lang, step) {
  const scene = getScene('chai')
  const row = getSceneRows('chai', lang)[step]
  return [
    { speaker: scene.vendor, text: row.line, meaning: row.meaning },
    { speaker: 'You', text: row.model, meaning: scene.englishMeaning[step] },
    { speaker: scene.vendor, text: row.response, meaning: row.english }
  ]
}

async function checked(buffer, expected) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength > RATE * 30 + HEADER) {
    throw Error('Invalid recording.')
  }
  // Keep the bytes used for playback identical to the bytes we check.
  const copy = buffer.slice(0)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', copy))
  if (Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== expected) {
    throw Error('This recording has changed. Read the timings or try again.')
  }
  return copy
}

// Keep the seller's opening and final words in the same places. The middle
// reply moves earlier by exactly the number of digital zero frames moved.
function makePair([prompt, reply, closing], item) {
  const turn = practiceExchange(prompt, reply, 350)
  const clips = [prompt, reply, closing].map(measureStudyClip)
  let offset = 0
  for (const [i, clip] of clips.entries()) {
    const [from, to] = item.spans[i]
    if (from !== offset + clip.activeStart || to !== offset + clip.activeEnd) {
      throw Error('These recording timings have changed.')
    }
    offset += clip.frames
  }
  const { afterMs } = gap(item, 0)
  const original = withReply(withReply(prompt, reply), closing)
  const edited = original.slice(0)
  const { moved } = item
  if (offset !== item.frames) {
    throw Error('These recording timings have changed.')
  }
  if (moved) {
    if (turn.trimEnd !== moved || turn.trimStart || turn.insert || turn.gapMs !== 350 ||
        turn.recordedMs <= afterMs || gap(item, moved).afterMs <= turn.gapMs) {
      throw Error('These clips do not have a matching pause.')
    }
    // A quiet cut approved for Pocket can still contain nonzero samples.
    const silence = new Uint8Array(prompt, prompt.byteLength - moved * 2)
    if (silence.some(byte => byte !== 0)) throw Error('The pause contains audio.')
    const out = new Uint8Array(edited)
    out.set(new Uint8Array(turn.audio, HEADER), HEADER)
    out.set(silence, turn.audio.byteLength)
  }
  return [original, edited]
}

// Keep one instance through the session. Two item orders × three unchanged
// positions × two A/B orientations. No storage, playback or network on import.
export function createPauseTrial(random = Math.random, recordings = catalog) {
  const draw = random()
  if (!Number.isFinite(draw) || draw < 0 || draw >= 1) throw RangeError('Invalid trial draw')
  const key = Math.floor(draw * 12)
  /** @type {Array<keyof typeof catalog>} */
  const order = key < 6 ? ['ta', 'gu'] : ['gu', 'ta']
  const editedFirst = key % 2 ? order[0] : order[1]
  order.splice(Math.floor(key / 2) % 3, 0, 'bn')
  order.unshift('hi')
  /** @type {Reveal[]} */
  const results = []
  let current = next()

  function next() {
    const lang = order[results.length]
    if (!lang) return null
    const item = recordings[lang]
    const { step, frames, moved } = item
    const flipped = lang === editedFirst
    const id = 'chai/' + lang + '/' + step
    const warmup = lang === 'hi'
    const urls = ['line-street', 'model-clear', 'response-street'].map(kind =>
      clipFileFor('chai', lang, step, kind))
    let playback, generation = 0
    const round = {
      id, lang, step, warmup, urls: Object.freeze(urls), transcript: transcript(lang, step),
      /** @param {ArrayBuffer[]} buffers */
      async prepare(buffers) {
        if (current !== round) throw Error('This turn has ended.')
        playback = null
        const request = ++generation
        if (buffers.length !== 3) throw Error('Expected three recordings.')
        const audio = await Promise.all(item.sha256.map((hash, i) => checked(buffers[i], hash)))
        if (current !== round || generation !== request) throw Error('This play request has ended.')
        const pair = makePair(audio, item)
        if (flipped) pair.reverse()
        const heard = new Set()
        let play = 0
        const player = {
          A: pair[0], B: pair[1],
          // Pass this one-use callback to onended. A new play, stop, retry
          // or change of turn invalidates every older completion.
          /** @param {'A' | 'B'} side */
          start(side) {
            if (side !== 'A' && side !== 'B') throw RangeError('Choose A or B.')
            const ticket = ++play
            return () => {
              if (playback !== player || ticket !== play) return false
              play++
              heard.add(side)
              return true
            }
          },
          stop() { play++ },
          get ready() { return playback === player && heard.size === 2 }
        }
        playback = player
        return player
      },
      /** @param {Choice} choice */
      choose(choice) {
        if (current !== round || !['A', 'B', 'same', 'unsure', 'read', 'skip'].includes(choice)) return false
        if (choice !== 'read' && choice !== 'skip' && !playback?.ready) return false
        const a = flipped ? moved : 0
        const b = flipped ? 0 : moved
        const gaps = choice === 'skip' ? null : { A: gap(item, a), B: gap(item, b) }
        const spans = choice === 'skip' ? null : { A: timeline(item, a), B: timeline(item, b) }
        results.push({ id, lang, step, warmup, choice, gaps, spans,
          durationMs: ms(frames), transcript: round.transcript })
        playback = null
        current = next()
        return true
      }
    }
    return round
  }
  return {
    get current() { return current },
    get reveals() { return results.filter(r => !current || r.warmup || r.choice === 'read') }
  }
}
