import { getLesson } from './lesson.js'
import { fareBreaks } from './internal-pause.js'

// These are words in the ten recordings, in the same spelling as the lesson.
// The Kannada speaker says "twenty extra" without naming a currency.
const words = {
  hi: ['बीस', 'bees', 'meter ke upar'],
  mr: ['वीस', 'vees', 'jaada'],
  ta: ['இருபது', 'irubadhu', 'meter mela'],
  kn: ['ಇಪ್ಪತ್ತು', 'ippattu', 'extra'],
  te: ['ఇరవై', 'iravai', 'extra'],
  ml: ['ഇരുപത്', 'irupathu', 'meterinu mukalil'],
  bn: ['কুড়ি', 'kuri', 'meterer opor'],
  gu: ['વીસ', 'vees', 'meter upar'],
  pa: ['ਵੀਹ', 'veeh', 'meter ton uppar'],
  od: ['କୋଡ଼ିଏ', 'kodie', 'adhika']
}

const split = line => {
  const [opening, ending] = line.split(', ')
  return [opening + '.', ending[0].toUpperCase() + ending.slice(1)]
}

export function fareLines(lang) {
  if (typeof lang !== 'string' || !Object.hasOwn(words, lang)) throw Error('Unknown lesson language')
  const row = getLesson(lang, 'auto')[1]
  const [native, twenty, extra] = words[lang]
  const [start, end] = split(row.line)
  const [first, last] = split(row.latin)
  const run = fareBreaks[lang]
  return {
    opening: { text: start, roman: first },
    full: { text: row.line, roman: row.latin },
    clause: { text: end, roman: last },
    reply: { text: row.model, roman: row.phonetic },
    native, twenty, extra,
    pauseMs: Math.round((run.end - run.start) * 1000 / 22050),
    reaches350: run.end - run.start >= Math.round(350 * 22050 / 1000),
    driver: './voices/auto-' + lang + '-1-line-street.wav',
    learner: './voices/auto-' + lang + '-1-model-clear.wav'
  }
}

export const fareQuestions = [
  {
    title: 'Has Ravi named a price?',
    choices: [
      { label: '₹150 for the ride', hint: 'That’s the flat fare from an earlier offer. Listen for a number here.' },
      { label: 'No price yet', hint: '' },
      { label: '₹20 extra', hint: 'Ravi has only mentioned traffic so far. Play it again and listen for a number.' }
    ]
  },
  {
    title: 'What does Ravi want now?',
    choices: [
      { label: 'Just the meter fare', hint: 'Listen past the word for meter. Ravi adds an amount.' },
      { label: '₹20 for the whole ride', hint: 'You caught the amount. Does it replace the meter fare or add to it?' },
      { label: '₹20 above the meter', hint: '' }
    ]
  }
]
