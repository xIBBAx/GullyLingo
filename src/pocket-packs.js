// "Just Moved Here" Offline Pocket Survival Packs for 6 major Indian relocation cities.
// Every phrase maps directly to verified Sarvam TTS WAV clips in ./voices/ (zero extra API cost,
// instant 1-tap offline caching for dead-zone autos, metro basements, and crowded bazaars).
import { getScene, getSceneRows } from './scenes.js'
import { languages } from './languages.js'

export const POCKET_CITIES = [
  {
    id: 'bengaluru',
    city: 'Bengaluru',
    area: 'Indiranagar · Koramangala · Metro',
    lang: 'kn',
    greeting: 'Namaskara · Anna / Akka',
    fareTip: 'Before you sit down, ask “Anna, meter haaki” to request the meter.',
    upiTip: 'If the signal drops near a Metro station, ask if the driver can take cash.',
    picks: [
      { scene: 'auto', step: 0, tag: 'Auto Meter' },
      { scene: 'auto', step: 1, tag: 'Hold Firm' },
      { scene: 'auto', step: 2, tag: 'Metro Drop' },
      { scene: 'chai', step: 0, tag: 'Darshini Tea' },
      { scene: 'pharmacy', step: 0, tag: 'Chemist Fever' },
      { scene: 'pharmacy', step: 2, tag: 'Bill & Total' }
    ]
  },
  {
    id: 'mumbai',
    city: 'Mumbai',
    area: 'Dadar · Bandra · Andheri',
    lang: 'hi',
    altLang: 'mr',
    greeting: 'Namaste · Bhaiya / Dada / Tai',
    fareTip: 'At a Mumbai tea stall, ask for “cutting chai” for a small serving.',
    upiTip: 'Ask the driver to use the meter before starting the trip. Check how you can pay.',
    picks: [
      { scene: 'chai', step: 0, tag: 'Cutting Chai' },
      { scene: 'chai', step: 1, tag: 'Less Sugar' },
      { scene: 'chai', step: 2, tag: 'Ask Price' },
      { scene: 'auto', step: 0, tag: 'Auto Meter' },
      { scene: 'pharmacy', step: 0, tag: 'Chemist Fever' },
      { scene: 'pharmacy', step: 1, tag: 'After Food' }
    ]
  },
  {
    id: 'chennai',
    city: 'Chennai',
    area: 'T. Nagar · Adyar · Guindy',
    lang: 'ta',
    greeting: 'Vanakkam · Anna / Akka',
    fareTip: 'Ask for the meter, then name the Metro gate or landmark where you want to get out.',
    upiTip: 'At a tea counter, try “konjam kammi” to ask for a little less sugar.',
    picks: [
      { scene: 'auto', step: 0, tag: 'Auto Meter' },
      { scene: 'auto', step: 1, tag: 'Hold Firm' },
      { scene: 'auto', step: 2, tag: 'Metro Drop' },
      { scene: 'chai', step: 0, tag: 'Tea Stall' },
      { scene: 'pharmacy', step: 0, tag: 'Chemist Fever' },
      { scene: 'pharmacy', step: 1, tag: 'After Food' }
    ]
  },
  {
    id: 'hyderabad',
    city: 'Hyderabad',
    area: 'HITEC City · Madhapur · Secunderabad',
    lang: 'te',
    greeting: 'Namaskaram · Anna / Akka',
    fareTip: 'Agree on a drop landmark near the Metro gate before you set off.',
    upiTip: 'At an Irani chai counter, practise asking for less sugar and checking the total.',
    picks: [
      { scene: 'auto', step: 0, tag: 'Auto Meter' },
      { scene: 'auto', step: 2, tag: 'Metro Drop' },
      { scene: 'chai', step: 0, tag: 'Chai Counter' },
      { scene: 'chai', step: 1, tag: 'Less Sugar' },
      { scene: 'pharmacy', step: 0, tag: 'Chemist Fever' },
      { scene: 'pharmacy', step: 2, tag: 'Bill & Total' }
    ]
  },
  {
    id: 'kolkata',
    city: 'Kolkata',
    area: 'Park Street · Salt Lake · Ballygunge',
    lang: 'bn',
    greeting: 'Nomoshkar · Dada / Didi',
    fareTip: 'Try “Dada” when greeting a driver. Check whether the auto is shared before boarding.',
    upiTip: 'For a less sweet cup of tea, ask for “chini ektu kom”.',
    picks: [
      { scene: 'chai', step: 0, tag: 'Bhaar Cha' },
      { scene: 'chai', step: 1, tag: 'Less Sugar' },
      { scene: 'auto', step: 0, tag: 'Meter Fare' },
      { scene: 'auto', step: 2, tag: 'Metro Drop' },
      { scene: 'pharmacy', step: 0, tag: 'Chemist Fever' },
      { scene: 'pharmacy', step: 2, tag: 'Bill & Total' }
    ]
  },
  {
    id: 'ahmedabad',
    city: 'Ahmedabad',
    area: 'Navrangpura · SG Highway · Maninagar',
    lang: 'gu',
    greeting: 'Kem Cho · Bhai / Ben',
    fareTip: 'Start with “Bhai” and ask the driver to use the meter.',
    upiTip: 'At the chemist, ask for a printed bill and repeat the instructions back to the pharmacist.',
    picks: [
      { scene: 'chai', step: 0, tag: 'Cutting Chaa' },
      { scene: 'chai', step: 1, tag: 'Less Sugar' },
      { scene: 'auto', step: 0, tag: 'Rickshaw Meter' },
      { scene: 'auto', step: 2, tag: 'Metro Drop' },
      { scene: 'pharmacy', step: 0, tag: 'Chemist Fever' },
      { scene: 'pharmacy', step: 1, tag: 'After Food' }
    ]
  }
]

export function clipFileFor(sceneId, lang, step, kind) {
  return sceneId === 'chai'
    ? `./voices/${lang}-${step}-${kind}.wav`
    : `./voices/${sceneId}-${lang}-${step}-${kind}.wav`
}

export function getPocketPack(cityId = 'bengaluru') {
  const city = POCKET_CITIES.find(c => c.id === cityId) || POCKET_CITIES[0]
  const langName = languages[city.lang][0]
  const langNative = languages[city.lang][1]
  const phrases = city.picks.map(pick => {
    const row = getSceneRows(pick.scene, city.lang)[pick.step]
    return {
      ...pick,
      title: row.title,
      english: getScene(pick.scene).englishMeaning[pick.step],
      sayNative: row.model,
      sayPhonetic: row.phonetic,
      vendorLine: row.line,
      vendorLatin: row.latin,
      vendorMeaning: row.meaning,
      modelClip: clipFileFor(pick.scene, city.lang, pick.step, 'model-clear'),
      vendorClip: clipFileFor(pick.scene, city.lang, pick.step, 'line-street')
    }
  })
  const clipUrls = [...new Set(phrases.flatMap(p => [p.modelClip, p.vendorClip]))]
  return { ...city, langName, langNative, phrases, clipUrls }
}
