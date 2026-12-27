import { vendorExample } from './vendor-example.js'
import { practiceExchange, measureStudyClip } from './study-audio.js'
import { clipFileFor } from './pocket-packs.js'
import { clipBytes } from './lesson-integrity.js'
import { meterReadings } from './fare-offers.js'
import endings from './fare-endings.json' with { type: 'json' }

export function dealLines(lang, ending) {
  if (typeof lang !== 'string' || !Object.hasOwn(endings, lang)) throw RangeError('Unknown ride language.')
  if (ending !== 'yes' && ending !== 'no') throw RangeError('Choose a recorded ending.')
  const { tag, turns } = vendorExample('auto', lang)
  const { text, roman } = endings[lang]
  turns[1].speaker = 'Passenger'
  if (ending === 'no') turns[2] = { speaker: 'Ravi', text, roman, gloss: 'No, please find another auto.' }
  return { tag, turns }
}

export function dealResult(ending, choice, meter) {
  if (!meterReadings.includes(meter) || !['yes', 'no'].includes(ending) ||
      !['meter', 'extra', 'none'].includes(choice)) throw RangeError('Check the conversation and fare.')
  const accepted = ending === 'yes'
  return {
    correct: choice === (accepted ? 'meter' : 'none'),
    requested: meter + 20,
    agreed: accepted ? meter : null
  }
}

// Only the third file changes. Pad the shorter file at the end so neither
// the player duration nor the appearance of the buttons reveals the answer.
// Playback keeps the original samples and the different rhythms of speech.
export function closingAudio(lang, ending, clip) {
  if (typeof lang !== 'string' || !Object.hasOwn(endings, lang)) throw RangeError('Unknown ride language.')
  const yes = clipBytes(clipFileFor('auto', lang, 1, 'response-street'))
  const no = endings[lang].bytes
  if (!(clip instanceof ArrayBuffer) || clip.byteLength !== (ending === 'yes' ? yes : ending === 'no' ? no : 0)) {
    throw Error('Unexpected closing line')
  }
  const lastSound = measureStudyClip(clip).activeEnd / 22050
  const bytes = padTo(clip, Math.max(yes, no))
  return { bytes, lastSound }
}

function padTo(clip, length) {
  const bytes = new ArrayBuffer(length)
  new Uint8Array(bytes).set(new Uint8Array(clip))
  const header = new DataView(bytes)
  header.setUint32(4, bytes.byteLength - 8, true)
  header.setUint32(40, bytes.byteLength - 44, true)
  return bytes
}

export function dealAudio(opening, reply, closing) {
  const first = practiceExchange(opening, reply, 350)
  const second = practiceExchange(first.audio, closing.bytes, 350)
  // The gap calculation accounts for the opening quiet in the final take.
  // Also neutralize that difference in the duration of the entire conversation.
  const bytes = padTo(second.audio, Math.round(second.replyAt * 22050) * 2 + closing.bytes.byteLength)
  return {
    bytes,
    openingEnd: first.questionEnd,
    passengerAt: first.replyAt,
    passengerEnd: second.questionEnd,
    driverAt: second.replyAt,
    lastSound: measureStudyClip(second.audio).activeEnd / 22050
  }
}
