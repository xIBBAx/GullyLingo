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
export function sampleAnswer(step, text) {
  const row = lesson[step]
  const s = text.normalize('NFC').trim().toLowerCase().replace(/[.,!?।]/gu,'').replace(/\s+/g,' ')
  const compare = a => a.toLowerCase().replace(/[.,!?।]/gu,'')
  const match = [row.model,row.phonetic].some(v=>compare(v)===s)
  if (!match && !row.helps.some(v=>compare(v)===s)) return null
  return {pass:match, feedback:match?row.tip:'That changes the order. Try “'+row.phonetic+'”', style:'example'}
}
