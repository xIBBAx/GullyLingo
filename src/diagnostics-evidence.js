import diagnostics from './diagnostics.json' with { type: 'json' }
import examples from './examples.json' with { type: 'json' }

// The collector embeds the lesson's phonetic spelling and this English
// reference. The transliteration service sometimes produced different words.
export const referencePhrase = 'one cutting chai tea please'
export const recordings = Object.entries(diagnostics.languages).map(([id, row]) => ({ id, language: row.language }))
export const scriptLabel = code => code || 'Script unreported'

const words = line => line.normalize('NFC').replace(/\p{P}/gu, '').trim().replace(/\s+/g, ' ')

// These are reading aids for the three deviations in the transcript text.
// Keep them separate from the service output and from the embedding input.
const readings = new Map([
  ['एक कटिंग चापो।', 'Ek cutting chaapo.'],
  ['एक कटिंग चाय द्या.', 'Ek cutting chai dya.'],
  ['একটা ছোট চা দেন।', 'Ekta chhoto cha den.']
])

// Two recordings have competing transcripts. For the other eight, show the
// shared transcript once and compare it with the words in the written order.
export function diagnosticOrder(code) {
  if (!Object.hasOwn(diagnostics.languages, code)) throw new RangeError('Unknown recording')
  const row = diagnostics.languages[code]
  const sample = examples[code][0]
  const pair = row.saarasHeard !== row.dictateHeard
  const same = words(row.saarasHeard) === words(row.original)
  const tag = code === 'od' ? 'or' : code
  const gujarati = code === 'gu'
  const question = pair
    ? {
        title: gujarati ? 'Which line keeps aapo?' : 'Which line keeps chaha?',
        prompt: gujarati ? 'The customer asks for one tea. Pick the transcript that keeps the polite ending aapo separate.'
          : 'The customer says chaha for tea. Pick the transcript that keeps the Marathi word.',
        options: ['Saaras', 'Dictate'],
        answer: same ? 'Saaras' : 'Dictate',
        explanation: gujarati ? 'Dictate kept aapo separate. Saaras joined the last two words and switched scripts.'
          : 'Saaras kept chaha. Dictate wrote chai instead.'
      }
    : {
        title: 'Did the wording change?',
        prompt: 'Both services wrote the same transcript. Compare it with the order, ignoring punctuation.',
        options: ['Same words', 'Different words'],
        answer: same ? 'Same words' : 'Different words',
        explanation: !same ? 'The last word changed. Listen for din in the original Bengali request.'
          : row.original !== row.saarasHeard ? 'The words match. Only the punctuation changed.'
            : 'The words match. ' + sample.cue
      }

  return {
    row, tag, question, pair,
    saarasReading: readings.get(row.saarasHeard) ?? row.phonetic,
    dictateReading: readings.get(row.dictateHeard) ?? row.phonetic,
    clip: './voices/' + code + '-0-model-clear.wav',
    // Label the actual writing system for speech readers independently of
    // the missing Text-LID code, which remains unreported in the evidence.
    saarasTag: gujarati ? 'gu-Deva' : tag,
    coachAccepted: sample.heard === row.saarasHeard ? sample.accepted : undefined,
    // Only the Gujarati transcript received a separate Prism check here.
    transcriptPrism: gujarati ? diagnostics.edgeCases.gujaratiDevaTranscript : undefined
  }
}
