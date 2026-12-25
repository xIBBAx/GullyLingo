// "Just Moved Here" Offline Pocket Survival Packs for 6 major Indian relocation cities.
// Every phrase maps directly to verified Sarvam TTS WAV clips in ./voices/ (zero extra API cost,
// instant 1-tap offline caching for dead-zone autos, metro basements, and crowded bazaars).
import { getSceneRows } from './scenes.js'
import { languages } from './languages.js'

export const POCKET_CITIES = [
  {
    id: 'bengaluru',
    city: 'Bengaluru',
    area: 'Indiranagar · Koramangala · Metro',
    lang: 'kn',
    greeting: 'Namaskara · Anna / Akka',
    fareTip: 'Day auto minimum ₹30 (first 2 km). Smile, say “Anna, meter haaki” before sitting.',
    upiTip: 'Nearly every darshini & auto takes UPI; keep ₹20–₹50 notes for basement signal drops.',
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
    fareTip: 'Suburban autos & kaali-peeli taxis go strictly by meter (min ₹26 / ₹31). Tapris serve half-glass “cutting” chai.',
    upiTip: 'Keep ₹10–₹20 coins handy for BEST buses and share-autos during monsoon rush.',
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
    fareTip: 'Start warmly with “Anna” before asking for the meter or confirming the landmark near the metro.',
    upiTip: 'At tiffin counters, asking clearly for less sugar (“konjam kammi”) and a printed chemist bill saves confusion.',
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
    fareTip: 'Agree on meter or exact drop landmark near the Metro gate before pulling away from busy IT corridors.',
    upiTip: 'Irani chai counters move fast—knowing “less sugar” and “how much” gets you served immediately.',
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
    fareTip: 'Calling drivers and tea sellers “Dada” instantly warms the conversation; carry small notes for auto routes.',
    upiTip: 'Cha in earthen bhaar cups is tiny & sweet by default—asking “chini ektu kom” helps right away.',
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
    fareTip: 'Polite “Bhai” + clear meter request keeps rickshaw negotiations friendly and fast.',
    upiTip: 'Always confirm dosage “jamya pachhi” (after food) at local chemists and ask for the printed bill.',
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
      english: row.goal,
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
