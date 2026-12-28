// Words a translation may not swap. In our own test one Sarvam model turned loose
// motions into constipation, and the other turned a son into a daughter. Both
// lines read well. A learner would never know. So before a line is spoken, this
// looks for the illness and the person in both languages.
export const COMPLAINTS = ['cough', 'cold', 'fever', 'headache', 'toothache', 'stomach ache', 'vomiting', 'loose motions', 'constipation', 'sore throat']
export const PEOPLE = ['son', 'daughter', 'brother', 'sister', 'father', 'mother', 'husband', 'wife', 'child']

// Every way we have seen each word written, inflected forms included.
const ILLNESS = {
  en: ['cough', '\\bcolds?\\b|runny nose', 'fever', 'head ?ache|head (?:hurts|pain)', 'tooth ?ache|tooth (?:hurts|pain)', '(?:stomach|tummy|belly) ?(?:ache|hurts|pain)', 'vomit|throwing up', 'loose motion|diarrh|loose stool', 'constipat', 'sore throat|throat (?:hurts|pain)'],
  hi: ['खाँसी|खांसी|खासी', 'ज़ुकाम|जुकाम|सर्दी|ठंड', 'बुखार|ज्वर', 'सिर ?दर्द|सरदर्द|सिर में दर्द', 'दाँत|दांत', 'पेट ?दर्द|पेट में दर्द', 'उल्टी|उलटी|उल्टिय', 'दस्त|डायरिया|ढील[ेा]', 'कब्ज', 'गले|गला'],
  mr: ['खोकला|खोकल्या', 'सर्दी|थंडी', 'ताप', 'डोके|डोक', 'दात', 'पोटदुखी|पोटाच्या|पोटात|पोट दुख', 'उलटी|उलट्या|वांती', 'जुलाब|पातळ शौच|अतिसार|हगवण', 'बद्धकोष्ठ', 'घसा|घशा'],
  ta: ['இரும', 'சளி|ஜலதோஷ|தடுமன்|\\bcold\\b', 'காய்ச்ச', 'தலைவலி|தலை வலி', 'பல்வலி|பல் வலி|பற்', 'வயிற்று ?வலி|வயிறு வலி', 'வாந்தி', 'வயிற்றுப்போக்|பேதி', 'மலச்சிக்க', 'தொண்டை'],
  te: ['దగ్గు', 'జలుబు', 'జ్వర', 'తల ?నొప్పి', 'పంటి|పన్ను|దంత', 'కడుపు ?నొప్పి|కడుపులో నొప్పి', 'వాంతు|వాంతి', 'విరేచన|విరోచన|అతిసార', 'మలబద్ధ|constipation', 'గొంతు'],
  kn: ['ಕೆಮ್ಮ', 'ನೆಗಡಿ|ಶೀತ', 'ಜ್ವರ', 'ತಲೆ ?ನೋವ', 'ಹಲ್ಲು|ದಂತ', 'ಹೊಟ್ಟೆ(?:ಯ)? ?ನೋವ', 'ವಾಂತಿ', 'ಭೇದಿ|ಅತಿಸಾರ|ಬೇಧಿ', 'ಮಲಬದ್ಧ', 'ಗಂಟಲ'],
  ml: ['ചുമ', 'ജലദോഷ', 'പനി', 'തലവേദന', 'പല്ല', 'വയറ്? ?വേദന|വയറുവേദന|വയറു വേദന', 'ഛർദ്ദ|ഛർദി', 'വയറിളക്ക|അതിസാര|അയഞ്ഞ മല', 'മലബന്ധ', 'തൊണ്ട'],
  bn: ['কাশি|কাশ', 'সর্দি|ঠান্ডা', 'জ্বর', 'মাথা', 'দাঁত', 'পেট ?ব্যথা|পেটের ব্যথা|পেটে ব্য', 'বমি(?! বমি ভাব)', 'পাতলা পায়খানা|ডায়রিয়া|ডাইরিয়া|পেট খারাপ', 'কোষ্ঠকাঠিন্য', 'গলা'],
  gu: ['ઉધરસ|ખાંસી|કફ', 'શરદી', 'તાવ', 'માથા|માથું', 'દાંત', 'પેટનો દુખાવો|પેટના દુખાવા|પેટમાં', 'ઊલટી|ઉલટી', 'ઝાડા', 'કબજિયાત', 'ગળા|ગળું'],
  pa: ['ਖੰਘ|ਖਾਂਸੀ', 'ਜ਼ੁਕਾਮ|ਠੰਡ|ਸਰਦੀ', 'ਬੁਖਾਰ|ਬੁਖ਼ਾਰ', 'ਸਿਰ', 'ਦੰਦ', 'ਪੇਟ|ਢਿੱਡ', 'ਉਲਟੀ', 'ਦਸਤ', 'ਕਬਜ਼', 'ਗਲੇ|ਗਲਾ|ਗਲ਼'],
  od: ['କାଶ', 'ଥଣ୍ଡା|ସର୍ଦ୍ଦି', 'ଜ୍ୱର|ଜ୍ବର', 'ମୁଣ୍ଡ', 'ଦାନ୍ତ', 'ପେଟ', 'ବାନ୍ତି', 'ଝାଡ଼ା', 'କୋଷ୍ଠକାଠିନ୍ୟ', 'ଗଳା|ତଣ୍ଟି']
}
const alone = word => `(?<![\\p{L}\\p{M}])(?:${word})(?![\\p{L}\\p{M}])`
const FAMILY = {
  en: ['\\bson\\b|\\bboy\\b', '\\bdaughter\\b|\\bgirl\\b', '\\bbrother\\b', '\\bsister\\b', '\\bfather\\b|\\bdad\\b', '\\bmother\\b|\\bm[ou]m\\b', '\\bhusband\\b', '\\bwife\\b', '\\b(?:child|kid|baby|toddler)\\b'],
  hi: ['बेट[ेा]|पुत्र(?!ी)|लड़क[ेा]', 'बेटी|पुत्री|लड़की|बच्ची', 'भाई|भैया', 'बहन|दीदी', 'पिता|पापा', 'माँ|मां|माता|मम्मी', alone('पति'), 'पत्नी|बीवी', 'बच्च[ेा]'],
  mr: ['मुलगा|मुलाल|मुलाच|मुलास', 'मुलगी|मुली', 'भाऊ|भावा', 'बहीण|बहिणी', 'वडील|वडिलां|बाबा', alone('आई|आईला|आईच्या|आईचे'), 'नवरा|नवऱ्या|पती', 'बायको|पत्नी', 'मूल|बाळ|मुलाल|मुलाच|मुलास'],
  ta: ['மகன|பையன', 'மகள|பொண்ணு|பெண் குழந்தை', 'சகோதரன|அண்ணன|தம்பி', 'சகோதரி|அக்கா|தங்கை', 'அப்பா|தந்தை', 'அம்மா|தாய்', 'கணவ', 'மனைவி', 'குழந்தை'],
  te: ['కొడుకు|కుమారు|అబ్బాయి', 'కూతుర|కుమార్తె|అమ్మాయి', 'అన్న|తమ్ము|సోదరు', 'అక్క|చెల్లె|చెల్లి|సోదరి', 'నాన్న|తండ్రి', 'అమ్మ(?!ాయి)|తల్లి', 'భర్త|ఆయన', 'భార్య|ఆవిడ', 'బిడ్డ|పిల్ల'],
  kn: ['ಮಗನ|ಪುತ್ರ(?!ಿ)|' + alone('ಮಗ'), 'ಮಗಳ|ಪುತ್ರಿ', 'ಅಣ್ಣ|ತಮ್ಮ|ಸಹೋದರ(?!ಿ)', 'ಅಕ್ಕ|ತಂಗಿ|ಸಹೋದರಿ', 'ತಂದೆ|ಅಪ್ಪ', 'ತಾಯಿ|ಅಮ್ಮ', 'ಗಂಡ|ಪತಿ', 'ಹೆಂಡತಿ|ಪತ್ನಿ', 'ಮಗುವ|' + alone('ಮಗು')],
  ml: ['മകന|മകൻ', 'മകള|മകൾ', 'സഹോദരന|സഹോദരൻ|ചേട്ട|അനിയന|അനിയൻ', 'സഹോദരി|ചേച്ചി|അനിയത്തി', 'അച്ഛ|പിതാ', 'അമ്മ', 'ഭർത്താ', 'ഭാര്യ', 'കുട്ടി|കുഞ്ഞ'],
  bn: ['ছেলে|পুত্র', 'মেয়ে|কন্যা', 'ভাই', 'বোন|দিদি', 'বাবা|পিতা', alone('মা|মায়ের|মাকে'), 'স্বামী', 'স্ত্রী', 'সন্তান|বাচ্চা|শিশু'],
  gu: ['દીકરા|દીકરો|પુત્ર(?!ી)', 'દીકરી|પુત્રી|બાળકી', 'ભાઈ', 'બહેન', 'પિતા|પપ્પા', 'માતા|મમ્મી', 'પતિ', 'પત્ની', 'બાળક(?!ી)'],
  pa: ['ਪੁੱਤ|ਬੇਟ[ੇਾ]|ਮੁੰਡੇ', 'ਧੀ|ਬੇਟੀ|ਬੱਚੀ|ਕੁੜੀ', 'ਭਰਾ|ਵੀਰ', 'ਭੈਣ', 'ਪਿਤਾ|ਪਾਪਾ|ਡੈਡੀ', 'ਮਾਂ|ਮਾਤਾ|ਮੰਮੀ', 'ਪਤੀ', 'ਪਤਨੀ', 'ਬੱਚ[ੇਾ]'],
  od: ['ପୁଅ|ପୁତ୍ର', 'ଝିଅ', 'ଭାଇ', 'ଭଉଣୀ', 'ବାପା|ପିତା', 'ମାଆ|' + alone('ମା|ମାଙ୍କ|ମାଙ୍କୁ|ମାଙ୍କର'), 'ସ୍ୱାମୀ', 'ସ୍ତ୍ରୀ|ପତ୍ନୀ', 'ପିଲା|ସନ୍ତାନ|ଶିଶୁ']
}
const compiled = new Map()
function found(table, text, lang) {
  if (!table[lang]) return []
  let rules = compiled.get(table[lang])
  if (!rules) compiled.set(table[lang], rules = table[lang].map(rule => new RegExp(rule.normalize('NFC'), 'iu')))
  const line = text.normalize('NFC')
  return rules.flatMap((rule, i) => rule.test(line) ? [i] : [])
}
export const illnessIn = (text, lang) => found(ILLNESS, text, lang)
export const peopleIn = (text, lang) => found(FAMILY, text, lang)

/**
 * What a translation changed, or null. `asked` and `got` are English names, and
 * `got` is empty when the word is simply gone.
 * @param {string} text @param {string} from @param {string} answer @param {string} to
 * @returns {{ kind: 'illness' | 'person' | 'child', asked: string, got: string } | null}
 */
export function whatChanged(text, from, answer, to) {
  const ill = illnessIn(text, from), named = illnessIn(answer, to)
  for (const i of ill) if (!named.includes(i)) return { kind: 'illness', asked: COMPLAINTS[i], got: COMPLAINTS[named.find(j => !ill.includes(j))] ?? '' }
  const people = peopleIn(text, from), there = peopleIn(answer, to)
  for (const i of people) {
    if (there.includes(i)) continue
    if (i === 8) { if (there.includes(0) || there.includes(1)) return { kind: 'child', asked: 'child', got: PEOPLE[there.includes(0) ? 0 : 1] }; continue }
    // Relatives come in pairs, a man and a woman. The other half of the pair is the mistake we know.
    if (there.includes(i ^ 1)) return { kind: 'person', asked: PEOPLE[i], got: PEOPLE[i ^ 1] }
  }
  return null
}

/**
 * Sarvam Translate asks for the speaker's gender and then changes the people
 * spoken about to match. So when a sentence names a relative, give it theirs.
 * @param {string} text @param {string} from @param {'Male' | 'Female' | undefined} [speaker]
 */
export function speakerFor(text, from, speaker) {
  const people = peopleIn(text, from).filter(i => i < 8)
  if (!people.length || people.some(i => i % 2 !== people[0] % 2)) return speaker
  return people[0] % 2 ? 'Female' : 'Male'
}
