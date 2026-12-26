// Each Pocket pack pairs six street prompts with six learner replies from the released WAVs.
import { getScene, getSceneRows, SCENE_IDS } from './scenes.js'
import { languages } from './languages.js'

// These packs use the complete tea exchange, a negotiation with no named route
// and two counter questions. The fare in the recording is part of the exercise.
function teaAndTravelPack({ id, city, lang, greeting, upiTip }) {
  return {
    id, city, lang, greeting, upiTip,
    area: 'Tea stall · Auto · Pharmacy',
    fareTip: 'The driver asks for extra in this example. Practise asking to pay only the meter fare.',
    picks: [
      { scene: 'chai', step: 0, tag: 'Order Tea' },
      { scene: 'chai', step: 1, tag: 'Less Sugar' },
      { scene: 'chai', step: 2, tag: 'Ask Price' },
      { scene: 'auto', step: 1, tag: 'Meter Fare' },
      { scene: 'pharmacy', step: 0, tag: 'Ask at the Pharmacy' },
      { scene: 'pharmacy', step: 2, tag: 'Bill & Total' }
    ]
  }
}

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
  },
  teaAndTravelPack({
    id: 'pune', city: 'Pune', lang: 'mr',
    greeting: 'Listen for “Dada” when the customer addresses the tea seller.',
    upiTip: '“Kiti zhaale?” asks for the total. Try it at both counters.'
  }),
  teaAndTravelPack({
    id: 'kochi', city: 'Kochi', lang: 'ml',
    greeting: 'Listen for “Chetta” when the customer addresses the tea seller.',
    upiTip: 'Try “Ethrayaayi?” at the tea stall, then listen for it again at the pharmacy.'
  }),
  teaAndTravelPack({
    id: 'amritsar', city: 'Amritsar', lang: 'pa',
    greeting: 'Listen for “Veere” when the customer addresses the tea seller.',
    upiTip: '“Thodi ghatt” means a little less. Try saying it when the seller asks about sugar.'
  }),
  teaAndTravelPack({
    id: 'bhubaneswar', city: 'Bhubaneswar', lang: 'od',
    greeting: 'Listen for “Bhai” when the customer addresses the tea seller.',
    upiTip: '“Kete hela?” asks for the total. Try it at both counters.'
  })
]

// Match the recorded language, never an alternative language mentioned by a city.
export function pocketCityForLanguage(lang) {
  return POCKET_CITIES.find(city => city.lang === lang)?.id ?? null
}

export function clipFileFor(sceneId, lang, step, kind) {
  return sceneId === 'chai'
    ? `./voices/${lang}-${step}-${kind}.wav`
    : `./voices/${sceneId}-${lang}-${step}-${kind}.wav`
}

export function getPocketPack(cityId = 'bengaluru', hints = 'en') {
  const city = POCKET_CITIES.find(c => c.id === cityId) || POCKET_CITIES[0]
  const langName = languages[city.lang][0]
  const langNative = languages[city.lang][1]
  // Match the intent by scene and step. City lists have different selections
  // and orders, so a position in a second city's list cannot identify a reply.
  const hintCode = typeof hints === 'string' && hints !== city.lang && Object.hasOwn(languages, hints) ? hints : null
  const hintName = hintCode ? languages[hintCode][0] : null
  const phrases = city.picks.map(pick => {
    const row = getSceneRows(pick.scene, city.lang)[pick.step]
    const familiar = hintCode ? getSceneRows(pick.scene, hintCode)[pick.step] : null
    return {
      ...pick,
      title: row.title,
      hint: familiar ? {
        text: familiar.model,
        phonetic: familiar.phonetic,
        clip: clipFileFor(pick.scene, hintCode, pick.step, 'model-clear')
      } : null,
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
  const hintClips = phrases.flatMap(p => p.hint ? [p.hint.clip] : [])
  // Keep the original six exchanges first, so existing city packs and
  // interrupted saves remain usable. The remaining clips cover every control
  // in all three scenes. A quoted question replays the model instead of a
  // pharmacist's answer, so that turn never needs a confirmation recording.
  const sceneClips = SCENE_IDS.flatMap(scene => getScene(scene).stepsMeta.flatMap((row, step) => {
    const roles = ['line-street', 'model-clear', 'line-clear']
    if (!row.questionOnly) roles.push('response-street')
    return roles.map(role => clipFileFor(scene, city.lang, step, role))
  })).filter(url => !clipUrls.includes(url))
  const downloadClips = [...clipUrls, ...hintClips, ...sceneClips]
  return { ...city, langName, langNative, phrases, clipUrls, hintCode, hintName, hintClips, sceneClips, downloadClips }
}

// Only use this fallback on a bare offline launch. A shared link that names
// a city or a hint language must always keep the sender's selection.
export async function restoredHints(cityId, choices, countClips) {
  for (const code of new Set(choices)) {
    if (!code) continue
    if (code === 'en') return 'en'
    const pack = getPocketPack(cityId, code)
    if (code === pack.lang) return code
    if (pack.hintCode && await countClips(pack.hintClips) === pack.hintClips.length) return code
  }
  return 'en'
}

// The installed Pocket shortcut does not name a city. Honour any more
// specific address, including saved exercises, language links and fragments.
export function canRestorePocket({ search, hash }) {
  return !hash && (!search || search === '?scene=pocket')
}

// An incomplete download must never displace a working pack at offline launch.
export async function firstCompletePack(preferred, countClips) {
  const choices = new Set([preferred, ...POCKET_CITIES.map(c => c.id)])
  for (const id of choices) {
    if (!POCKET_CITIES.some(city => city.id === id)) continue
    const pack = getPocketPack(id)
    if (await countClips(pack.clipUrls) === pack.clipUrls.length) return pack
  }
  return null
}
