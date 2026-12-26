import {languages, scripts} from './languages.js'
import {getSceneRows, matchSceneSample} from './scenes.js'

export const lesson = [
  {
    title: 'Order a cutting chai',
    goal: 'Ask for one small glass of tea.',
    line: 'बताइए, क्या लेंगे?', latin: 'Bataiye, kya lenge?', meaning: 'What would you like?',
    model: 'एक कटिंग चाय, प्लीज़।', phonetic: 'Ek cutting chai, please.',
    helps: ['Ek cutting chai, please.', 'Do coffee, please.'],
    response: 'जी, एक कटिंग।', english: 'One cutting, coming up.',
    tip: 'In Mumbai, a cutting is a small serving of chai.',
    criterion: 'Requests one small tea or one cutting chai. Ek cutting alone is enough. Reject coffee, multiple cups, or a full-size tea.'
  },
  {
    title: 'Go easy on sugar',
    goal: 'Ask for a little less sugar.',
    line: 'चीनी कितनी डालूँ?', latin: 'Cheeni kitni daalun?', meaning: 'How much sugar should I add?',
    model: 'चीनी थोड़ी कम रखिए।', phonetic: 'Cheeni thodi kam rakhiye.',
    helps: ['Zyada cheeni, please.', 'Cheeni thodi kam rakhiye.'],
    response: 'ठीक है, कम चीनी।', english: 'Sure, less sugar.',
    tip: 'Thodi kam means a little less. Rakhiye makes the request polite.',
    criterion: 'Asks for less or only a little sugar. Zero sugar and extra sugar are different choices.'
  },
  {
    title: 'Ask for the price',
    goal: 'Find out how much you owe.',
    line: 'ये लीजिए, आपकी चाय।', latin: 'Ye lijiye, aapki chai.', meaning: 'Here’s your tea.',
    model: 'भैया, कितने हुए?', phonetic: 'Bhaiya, kitne hue?',
    helps: ['Bhaiya, kitne hue?', 'Ek aur chai, please.'],
    response: 'दस रुपये, शुक्रिया!', english: 'Ten rupees, thank you!',
    tip: 'Kitne hue asks for the total. You can also say kitne paise?',
    criterion: 'Asks for the price or total, including a question about the cost in rupees. Do not accept ordering more tea.'
  }
]
export const settings = ['clear','street']
export const speeds = [0.85,1,1.15]

export function sampleAnswer(step, text, code = 'hi', sceneId = 'chai', hints = 'en') {
  const target = matchSceneSample(sceneId, step, text, code)
  if (target || hints === code || typeof hints !== 'string' || !Object.hasOwn(languages, hints)) return target

  // Only the complete native or Roman example for this turn can bridge
  // languages. Aliases and distractors from another lesson do not qualify.
  const familiar = matchSceneSample(sceneId, step, text, hints)
  if (!familiar?.pass || familiar.style !== 'example') return null
  return {
    pass: true,
    style: 'meaning',
    matchedHint: hints,
    feedback: 'That matches the ' + languages[hints][0] + ' reply. Listen to the ' + languages[code][0] + ' example and try it yourself.'
  }
}

// Use the written script of the reply, even if the practice language differs.
// Devanagari is shared by Hindi and Marathi, so avoid guessing between them.
export function replyLanguage(text, language, meaningOnly = false) {
  const characters = text.match(/[\u0900-\u0d7f]/u)
  if (!characters) return meaningOnly ? 'und-Latn' : (language === 'od' ? 'or' : language) + '-Latn'
  const block = Math.floor((characters[0].charCodeAt(0) - 0x900) / 128)
  if (block === 0) return ['hi', 'mr'].includes(language) && !meaningOnly ? language : 'und-Deva'
  return ['und-Deva', 'bn', 'pa', 'gu', 'or', 'ta', 'te', 'kn', 'ml'][block]
}

export function getLesson(code='hi', sceneId='chai') {
  if(sceneId !== 'chai') return getSceneRows(sceneId, code)
  if(code==='hi')return lesson
  if(!Object.hasOwn(scripts,code))throw new RangeError('Unknown lesson language')
  return scripts[code].map(([line,latin,model,phonetic,response,other],step)=>({
    ...lesson[step],line,latin,model,phonetic,response,
    helps:step===1?[other,phonetic]:[phonetic,other],
    tip:['At this stall a cutting means one small serving of tea.','Ask for a little less, so the seller knows you still want some sugar.','An easy way to finish is to ask the total and say thank you.'][step]
  }))
}
