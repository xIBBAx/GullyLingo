import { getScene, getSceneRows } from './scenes.js'

// Only the bill exchange belongs in Meera's counter practice. The prompt and
// the earlier lesson turns are separate exercises.
const counter = getScene('pharmacy')
const receiptStep = 2

const referral = {
  hi: 'दवाओं के बारे में फ़ार्मासिस्ट से पूछें।',
  mr: 'औषधांबद्दल फार्मासिस्टला विचारा.',
  ta: 'மருந்துகள் பற்றி மருந்தாளரிடம் கேளுங்கள்.',
  kn: 'ಔಷಧಿಗಳ ಬಗ್ಗೆ ಔಷಧ ತಜ್ಞರನ್ನು ಕೇಳಿ.',
  te: 'మందుల గురించి ఫార్మసిస్ట్‌ను అడగండి.',
  ml: 'മരുന്നുകളെക്കുറിച്ച് ഫാർമസിസ്റ്റിനോട് ചോദിക്കുക.',
  bn: 'ওষুধ সম্পর্কে ফার্মাসিস্টকে জিজ্ঞাসা করুন।',
  gu: 'દવાઓ વિશે ફાર્માસિસ્ટને પૂછો.',
  pa: 'ਦਵਾਈਆਂ ਬਾਰੇ ਫਾਰਮਾਸਿਸਟ ਨੂੰ ਪੁੱਛੋ।',
  od: 'ଔଷଧ ବିଷୟରେ ଫାର୍ମାସିଷ୍ଟଙ୍କୁ ପଚାରନ୍ତୁ।'
}

const billWord = {
  hi: 'बिल', mr: 'बिल', ta: 'பில்', kn: 'ಬಿಲ್', te: 'బిల్లు',
  ml: 'ബിൽ', bn: 'বিল', gu: 'બિલ', pa: 'ਬਿੱਲ', od: 'ବିଲ୍'
}

function counterRow(lang) {
  if (typeof lang !== 'string' || !Object.hasOwn(referral, lang)) throw new RangeError('Unknown counter language')
  return getSceneRows('pharmacy', lang)[receiptStep]
}

export function counterQuestion(lang) {
  const row = counterRow(lang)
  return { text: row.model, roman: row.phonetic, gloss: counter.englishMeaning[receiptStep] }
}

function words(text) {
  return text.normalize('NFC').toLowerCase().replace(/[’‘]/gu, "'").replace(/[.,!?।॥]/gu, ' ').replace(/\s+/gu, ' ').trim()
}

// Each reviewed question has a closing phrase, a total and a bill request.
// Accept the two requests together or separately. Never search for a keyword
// inside a longer message that could also contain a health question.
function matchesLesson(text, question) {
  if (text === words(question)) return true
  const [, total, bill] = question.split(/[,?]/u)
  if (!total || !bill) return false
  return text === words(total) || text === words(bill) || text === words(total + ' ' + bill)
}

// Common shorter requests and spelling variants. Match a whole request so
// an extra question in the same message never receives a canned price.
const shortRequests = {
  hi: ['बिल दीजिये', 'कितना हुआ', 'kitna hua', 'kitne hue', 'bill de do', 'bill dijiye'],
  mr: ['बिल द्या', 'किती झाले', 'bill dya', 'kiti zale', 'kiti jhale'],
  ta: ['பில் குடுங்க', 'bill kudunga', 'evlo aachu'],
  kn: ['ಬಿಲ್ ಕೊಡಿ', 'bill kodi', 'eshtaytu', 'eshtu aayitu'],
  te: ['బిల్లు ఇవ్వండి', 'bill ivvandi', 'bill ivandi', 'entha ayindi'],
  ml: ['ബിൽ തരൂ', 'bill tharoo', 'bill tharamo', 'ethrayayi'],
  bn: ['বিল দিন', 'bill din', 'koto holo'],
  gu: ['બિલ આપો', 'bill aapo', 'ketla thaya'],
  pa: ['ਬਿੱਲ ਦਿਓ', 'bill deo', 'bill dio', 'kinne paise hoye'],
  od: ['ବିଲ୍ ଦିଅନ୍ତୁ', 'bill diantu', 'kete hela']
}

function requestsReceipt(lang, row, text) {
  const request = text.replace(/^please | please$/gu, '')
  if (request === words(billWord[lang]) || shortRequests[lang].includes(request)) return true
  if ([row.model, row.phonetic, counter.englishMeaning[receiptStep]].some(line =>
    matchesLesson(text, line) || (request !== text && matchesLesson(request, line)))) return true
  const english = request.replace(/^(?:(?:can|could|may) i (?:please )?(?:get|have)|(?:(?:can|could) you (?:please )?)?(?:give|show) me) /u, '')
  if (/^(?:(?:a|the|my) )?(?:printed )?(?:bill|receipt)$/u.test(english)) return true
  if (/^(?:total|how much (?:is (?:it|that|the bill|the total)|do i owe)|what(?: is|'s) (?:the|my) (?:total|bill))$/u.test(request)) return true
  return lang === 'hi' && /^(?:बिल|रसीद|bill|rasid|raseed)(?: (?:दे )?दीजिए| (?:de )?dijiye| दो| do)?$/u.test(request)
}

// Attribute the supported inputs by matching the lesson before the English
// fallback. Some Roman clauses also contain the English word "bill".
export function counterTextLang(lang, utterance) {
  const row = counterRow(lang)
  const tag = lang === 'od' ? 'or' : lang
  if (typeof utterance !== 'string') return ''
  const text = words(utterance)
  if (/[^\p{Script=Latin}\p{P}\p{N}\p{Z}₹]/u.test(text)) return tag
  const plain = text.replace(/^please | please$/gu, '')
  if (shortRequests[lang].includes(plain) || matchesLesson(text, row.phonetic) || matchesLesson(plain, row.phonetic) ||
      (lang === 'hi' && /^(?:raseed|rasid|bill (?:de |do|dijiye))/.test(plain))) return tag + '-Latn'
  if (requestsReceipt(lang, row, text)) return 'en'
  return ''
}

export function counterTurn(lang, utterance) {
  const row = counterRow(lang)
  const text = typeof utterance === 'string' && utterance.length <= 200 ? words(utterance) : ''
  const receipt = requestsReceipt(lang, row, text)
  return {
    vendor: counter.vendor,
    source: 'guided-counter',
    model: 'guided-counter',
    intent: receipt ? 'receipt' : 'redirect',
    reply: receipt ? row.response : referral[lang],
    gloss: receipt ? row.english : 'Ask a pharmacist about real medicines.',
    latencyMs: 0
  }
}
