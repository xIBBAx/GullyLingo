import { menuUploadName } from './api.js'

// The saved boards have known meanings. A scanned label alone cannot tell us
// whether an entry is a dish, a rate, a medicine or something else.
const priceQuestions = {
  hi: ['इसकी कीमत कितनी है?', 'Iski keemat kitni hai?'],
  mr: ['याची किंमत किती आहे?', 'Yaachi kimmat kiti aahe?'],
  ta: ['இதன் விலை என்ன?', 'Idhan vilai enna?'],
  kn: ['ಇದರ ಬೆಲೆ ಎಷ್ಟು?', 'Idara bele eshtu?'],
  te: ['దీని ధర ఎంత?', 'Deeni dhara entha?'],
  ml: ['ഇതിന്റെ വില എത്രയാണ്?', 'Ithinte vila ethrayaanu?'],
  bn: ['এটার দাম কত?', 'Etar daam koto?'],
  gu: ['આની કિંમત કેટલી છે?', 'Aani kimmat ketli chhe?'],
  pa: ['ਇਸ ਦੀ ਕੀਮਤ ਕਿੰਨੀ ਹੈ?', 'Is di keemat kinni hai?'],
  od: ['ଏହାର ଦାମ କେତେ?', 'Ehara daama kete?']
}

const fares = {
  'Minimum Fare 2 km': {
    en: 'What is the fare for the first two kilometres?',
    hi: ['पहले दो किलोमीटर का किराया कितना है?', 'Pehle do kilometre ka kiraaya kitna hai?'],
    kn: ['ಮೊದಲ ಎರಡು ಕಿಲೋಮೀಟರ್‌ಗೆ ದರ ಎಷ್ಟು?', 'Modala eradu kilometre-ge dara eshtu?']
  },
  'Every Extra km': {
    en: 'How much is each extra kilometre?',
    hi: ['हर अतिरिक्त किलोमीटर का कितना लगेगा?', 'Har atirikt kilometre ka kitna lagega?'],
    kn: ['ಪ್ರತಿ ಹೆಚ್ಚುವರಿ ಕಿಲೋಮೀಟರ್‌ಗೆ ಎಷ್ಟು?', 'Prati hechchuvari kilometre-ge eshtu?']
  },
  'Waiting 15 mins': {
    en: 'How much is a fifteen-minute wait?',
    hi: ['पंद्रह मिनट रुकने का कितना लगेगा?', 'Pandrah minute rukne ka kitna lagega?'],
    kn: ['ಹದಿನೈದು ನಿಮಿಷ ಕಾಯಲು ಎಷ್ಟು?', 'Hadinaidu nimisha kaayalu eshtu?']
  },
  'Luggage Per Bag': {
    en: 'How much do you charge per bag?',
    hi: ['एक बैग का कितना लगेगा?', 'Ek bag ka kitna lagega?'],
    kn: ['ಒಂದು ಬ್ಯಾಗ್‌ಗೆ ಎಷ್ಟು?', 'Ondu bag-ge eshtu?']
  },
  'Night Meter Base': {
    en: 'What is the starting fare at night?',
    hi: ['रात में शुरुआती किराया कितना है?', 'Raat mein shuruaati kiraaya kitna hai?'],
    kn: ['ರಾತ್ರಿ ಆರಂಭದ ದರ ಎಷ್ಟು?', 'Raatri aarambhada dara eshtu?']
  }
}

// Keep dish names in the requested script even without a network connection.
// The Roman prompts preserve the menu names a learner will see on the board.
const dishNames = ['Cutting Chai', 'Adrak Masala Chai', 'Bun Maska', 'Kanda Poha', 'Filter Coffee']
const orders = {
  hi: ['एक % दीजिए।', 'Ek % dijiye.', 'कटिंग चाय', 'अदरक मसाला चाय', 'बन मस्का', 'प्लेट कांदा पोहा', 'फ़िल्टर कॉफ़ी'],
  mr: ['एक % द्या.', 'Ek % dya.', 'कटिंग चहा', 'आलं मसाला चहा', 'बन मस्का', 'प्लेट कांदे पोहे', 'फिल्टर कॉफी'],
  ta: ['ஒரு % கொடுங்க.', 'Oru % kodunga.', 'கட்டிங் சாய்', 'அத்ரக் மசாலா சாய்', 'பன் மஸ்கா', 'பிளேட் காந்தா போஹா', 'ஃபில்டர் காபி'],
  kn: ['ಒಂದು % ಕೊಡಿ.', 'Ondu % kodi.', 'ಕಟಿಂಗ್ ಚಾಯ್', 'ಅದ್ರಕ್ ಮಸಾಲಾ ಚಾಯ್', 'ಬನ್ ಮಸ್ಕಾ', 'ಪ್ಲೇಟ್ ಕಾಂದಾ ಪೋಹಾ', 'ಫಿಲ್ಟರ್ ಕಾಫಿ'],
  te: ['ఒక % ఇవ్వండి.', 'Oka % ivvandi.', 'కటింగ్ చాయ్', 'అద్రక్ మసాలా చాయ్', 'బన్ మస్కా', 'ప్లేట్ కాందా పోహా', 'ఫిల్టర్ కాఫీ'],
  ml: ['ഒരു % തരൂ.', 'Oru % tharoo.', 'കട്ടിങ് ചായ്', 'അദ്രക് മസാല ചായ്', 'ബൺ മസ്ക', 'പ്ലേറ്റ് കാന്ദാ പോഹ', 'ഫിൽറ്റർ കോഫി'],
  bn: ['এক % দিন।', 'Ek % din.', 'কাপ কাটিং চা', 'কাপ আদা মশলা চা', 'পিস বান মাস্কা', 'প্লেট কান্দা পোহা', 'কাপ ফিল্টার কফি'],
  gu: ['એક % આપો.', 'Ek % aapo.', 'કટિંગ ચા', 'આદુ મસાલા ચા', 'બન મસ્કા', 'પ્લેટ કાંદા પોહા', 'ફિલ્ટર કોફી'],
  pa: ['ਇੱਕ % ਦਿਓ ਜੀ।', 'Ikk % dio ji.', 'ਕਟਿੰਗ ਚਾਹ', 'ਅਦਰਕ ਮਸਾਲਾ ਚਾਹ', 'ਬਨ ਮਸਕਾ', 'ਪਲੇਟ ਕਾਂਦਾ ਪੋਹਾ', 'ਫਿਲਟਰ ਕੌਫ਼ੀ'],
  od: ['ଗୋଟେ % ଦିଅନ୍ତୁ।', 'Gote % diantu.', 'କଟିଂ ଚା', 'ଅଦା ମସଲା ଚା', 'ବନ୍ ମସ୍କା', 'ପ୍ଲେଟ କାନ୍ଦା ପୋହା', 'ଫିଲ୍ଟର କଫି']
}

const spokenDishes = {
  mr: ['cutting chaha', 'aalan masala chaha', 'bun maska', 'plate kande pohe', 'filter coffee'],
  bn: ['cup cutting cha', 'cup ada moshla cha', 'piece bun maska', 'plate kanda poha', 'cup filter coffee'],
  gu: ['cutting cha', 'aadu masala cha', 'bun maska', 'plate kanda poha', 'filter coffee'],
  pa: ['cutting chaah', 'adrak masala chaah', 'bun maska', 'plate kanda poha', 'filter coffee'],
  od: ['cutting cha', 'ada masala cha', 'bun maska', 'plate kanda poha', 'filter coffee']
}

export function scannerPhrase(board, name, language) {
  const lang = Object.hasOwn(priceQuestions, language) ? language : 'hi'
  const dish = board === 'mumbai-tapri' ? dishNames.indexOf(name) : -1
  if (dish >= 0) {
    const [nativeOrder, romanOrder, ...dishes] = orders[lang]
    const plate = name === 'Kanda Poha'
    const roman = spokenDishes[lang]?.[dish] ?? (plate ? 'plate ' : '') + name.toLowerCase()
    return {
      kind: 'order',
      native: nativeOrder.replace('%', dishes[dish]),
      spoken: romanOrder.replace('%', roman),
      english: 'One ' + (plate ? 'plate of ' : '') + name.toLowerCase() + ', please.'
    }
  }
  const fare = board === 'bengaluru-auto' && Object.hasOwn(fares, name) ? fares[name] : null
  const [native, spoken] = fare?.[lang] ?? priceQuestions[lang]
  return {
    kind: fare ? 'fare' : 'price', native, spoken,
    english: fare?.[lang] ? fare.en : 'How much does this cost?'
  }
}

// Display only the bounded label and amount from OCR. Never send response
// prose, titles, IDs or extracted labels to translation or speech services.
export function scannedRows(rows) {
  if (!Array.isArray(rows)) return []
  const items = []
  for (const row of rows.slice(0, 6)) {
    if (typeof row?.name !== 'string' || row.name.length > 100) continue
    const name = row.name.normalize('NFC').replace(/\s+/gu, ' ').trim()
    const price = row.price
    if (!/\p{L}/u.test(name) || !/^[\p{L}\p{M}\p{N}\u200c\u200d ()&'+,./%-]+$/u.test(name)) continue
    if (!Number.isFinite(price) || price < 0 || price > 99999999.99 || Number(price.toFixed(2)) !== price) continue
    items.push({ name, price })
  }
  return items
}

export function matchesRupees(value, price) {
  const amount = value.trim().replace(/^₹\s*/, '').replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g,
    digit => String((digit.charCodeAt(0) - 0x0966) % 128))
  return /^\d+(?:\.\d{1,2})?$/.test(amount) && Number(amount) === price
}

const uploadLimit = 4_000_000

// Canvas exports pixels, dropping original EXIF (including location), comments
// and filename. Never fall back to sending the source photo on decode failure.
// A PDF must retain its original contents for document extraction.
export async function prepareMenuUpload(blob) {
  if (!blob.size || blob.size > uploadLimit || !menuUploadName(blob.type)) throw new Error('Invalid file')
  if (blob.type === 'application/pdf') {
    if (await blob.slice(0, 5).text() !== '%PDF-') throw new Error('Invalid PDF')
    return blob.slice(0, blob.size, blob.type)
  }
  const image = await createImageBitmap(blob)
  try {
    const scale = Math.min(1, 3200 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Cannot prepare image')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const encode = (type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality))
    let output = await encode(blob.type, 0.94)
    if (!output || output.size > uploadLimit) output = await encode('image/jpeg', 0.85)
    if (!output?.size || output.size > uploadLimit || !menuUploadName(output.type)) throw new Error('Image too large')
    return output
  } finally {
    image.close()
  }
}
