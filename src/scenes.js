// Three everyday Indian street scenes across 10 languages.
// Scene 1 (chai) reuses the verified Mumbai chai stall scripts in languages.js.
// Scene 2 (auto) models a Bengaluru auto-rickshaw fare negotiation (Indiranagar).
// Scene 3 (pharmacy) models a neighborhood medical store survival dialogue.
import {languages, scripts as chaiScripts} from './languages.js'

export const SCENE_IDS = ['chai', 'auto', 'pharmacy']

export const SCENES = {
  chai: {
    id: 'chai',
    name: 'Mumbai Chai Stall',
    shortName: 'Chai Stall',
    city: 'Mumbai',
    vendor: 'Mohan',
    venue: 'Mohan Chai Tapri',
    defaultLang: 'hi',
    badge: '₹10 cutting',
    finishTitle: 'Chai is served!',
    finishSummary: 'You ordered a cutting chai with less sugar and asked for the price. That’s ₹10.',
    finishAction: 'Get my chai',
    cardSubtitle: 'at the chai stall',
    englishMeaning: ['One small tea, please.', 'A little less sugar, please.', 'How much do I owe you?'],
    stepsMeta: [
      {
        title: 'Order a cutting chai',
        goal: 'Ask for one small glass of tea.',
        meaning: 'What would you like?',
        english: 'One cutting, coming up.',
        tip: 'In Mumbai, a cutting is a small serving of chai.',
        criterion: 'Requests one small tea or one cutting chai. Ek cutting alone is enough. Reject coffee, multiple cups, or a full-size tea.',
        intents: {
          cutting_chai: 'Ordered one small or cutting chai tea',
          coffee_mistake: 'Ordered coffee instead of tea',
          extra_items: 'Ordered multiple cups or unrelated snacks',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'cutting_chai'
      },
      {
        title: 'Go easy on sugar',
        goal: 'Ask for a little less sugar.',
        meaning: 'How much sugar should I add?',
        english: 'Sure, less sugar.',
        tip: 'Thodi kam means a little less. Polite endings soften the request.',
        criterion: 'Asks for less or only a little sugar. Zero sugar and extra sugar are different choices.',
        intents: {
          less_sugar: 'Asked for less or a little less sugar',
          extra_sugar: 'Asked for extra or more sugar',
          no_sugar: 'Asked for zero sugar at all',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'less_sugar'
      },
      {
        title: 'Ask for the price',
        goal: 'Find out how much you owe.',
        meaning: 'Here’s your tea.',
        english: 'Ten rupees, thank you!',
        tip: 'Asking the total and adding a polite address finishes the exchange naturally.',
        criterion: 'Asks for the price or total, including a question about the cost in rupees. Do not accept ordering more tea.',
        intents: {
          ask_price: 'Asked for the price or total bill',
          order_more: 'Ordered another cup of tea instead of asking the price',
          bargain: 'Argued about or refused the price',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'ask_price'
      }
    ],
    vocabulary: [
      {word: 'cutting chai', sounds_like: ['कट्टिंग चाय', 'કટિંગ ચા', 'कटिंग चापो'], description: 'Half-glass Mumbai tea'},
      {word: 'thodi kam', sounds_like: ['थोड़ी कम', 'thodi kami'], description: 'A little less'},
      {word: 'kitne hue', sounds_like: ['कितने हुए', 'kitne paise'], description: 'How much is the total'}
    ]
  },
  auto: {
    id: 'auto',
    name: 'Bengaluru Auto Stand',
    shortName: 'Auto Stand',
    city: 'Bengaluru',
    vendor: 'Ravi',
    venue: 'Indiranagar Auto Stand',
    defaultLang: 'kn',
    badge: 'Meter fare',
    finishTitle: 'Meter is on!',
    finishSummary: 'You insisted on the meter politely, held firm on the bump, and confirmed the metro landmark.',
    finishAction: 'Hop in the auto',
    cardSubtitle: 'at the auto stand',
    englishMeaning: ['Brother, please turn on the meter.', 'Meter fare only, or I will take another auto.', 'Yes, please stop near the metro station.'],
    stepsMeta: [
      {
        title: 'Ask for the meter',
        goal: 'Decline the ₹150 flat quote and ask to go by meter.',
        meaning: 'Indiranagar will be ₹150 flat.',
        english: 'Alright, meter, but traffic is heavy.',
        tip: 'Addressing the driver warmly (Anna / Bhaiya) before asking for the meter works far better than arguing.',
        criterion: 'Politely asks the auto driver to use the fare meter instead of paying ₹150 flat. Reject agreeing to ₹150 or ₹300.',
        intents: {
          use_meter: 'Politely requested going by the auto fare meter',
          overpay_flat: 'Agreed to pay ₹150, ₹300, or a high flat fare',
          cancel_ride: 'Refused to ride immediately without negotiating',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'use_meter'
      },
      {
        title: 'Stay politely firm',
        goal: 'Say you will pay meter fare only, or take another auto.',
        meaning: 'Traffic is heavy. Give me ₹20 over the meter.',
        english: 'Fine, hop in. Meter fare it is.',
        tip: 'Calmly offering to take another auto keeps the tone respectful while holding your boundary.',
        criterion: 'Politely insists on meter fare only or calmly says they will take another auto. Reject offering ₹100 extra.',
        intents: {
          firm_meter: 'Calmly insisted on meter fare only or taking another auto',
          pay_extra: 'Agreed to pay ₹100 or a big extra surcharge',
          rude_refusal: 'Insulted or shouted at the driver',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'firm_meter'
      },
      {
        title: 'Confirm the drop point',
        goal: 'Confirm stopping right near the metro station.',
        meaning: 'Should I drop you near 100 Feet Road?',
        english: 'Sure, I’ll stop by the metro station.',
        tip: 'Naming a clear landmark like the metro station prevents confusion at busy junctions.',
        criterion: 'Confirms stopping near the metro station or 100 Feet Road landmark. Reject changing destination to the airport.',
        intents: {
          confirm_metro: 'Confirmed drop near the metro station or 100 Feet Road',
          wrong_destination: 'Asked to go to the airport or a completely different area',
          ask_stop_now: 'Asked to stop immediately before moving',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'confirm_metro'
      }
    ],
    vocabulary: [
      {word: 'meter haaki', sounds_like: ['ಮೀಟರ್ ಹಾಕಿ', 'meter haki', 'meter'], description: 'Turn on the auto meter'},
      {word: 'Indiranagar', sounds_like: ['इंदिरानगर', 'ಇಂದಿರಾನಗರ'], description: 'Bengaluru neighborhood'},
      {word: 'metro station', sounds_like: ['मेट्रो स्टेशन', 'ಮೆಟ್ರೋ ಸ್ಟೇಷನ್'], description: 'Drop-off landmark'}
    ]
  },
  pharmacy: {
    id: 'pharmacy',
    name: 'Neighborhood Medicals',
    shortName: 'Pharmacy',
    city: 'Local Chemist',
    vendor: 'Meera',
    venue: 'Meera Medicals',
    defaultLang: 'hi',
    badge: 'Rx quick-ask',
    finishTitle: 'You got the bill.',
    finishSummary: 'You asked for medicine, checked what you heard and requested a bill.',
    finishAction: 'Take my bill',
    cardSubtitle: 'at the pharmacy',
    englishMeaning: ['I have a fever and headache. Do you have paracetamol?', 'Yes, after food, not on an empty stomach, right?', 'Just this, how much is it? Please give a bill.'],
    stepsMeta: [
      {
        title: 'Ask for fever relief',
        goal: 'Say you have a fever and ask for paracetamol.',
        meaning: 'What seems to be the problem?',
        english: 'Here’s the paracetamol.',
        tip: 'Naming your symptom briefly helps the pharmacist confirm the right strength.',
        criterion: 'Mentions fever or headache and asks for paracetamol or fever medicine. Reject asking only for water.',
        intents: {
          ask_paracetamol: 'Asked for paracetamol or fever and headache tablets',
          water_only: 'Asked only for a bottle of water',
          wrong_medicine: 'Asked for an unrelated item like cosmetics',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'ask_paracetamol'
      },
      {
        title: 'Check the words you heard',
        // This is a listening quotation, never a personal instruction.
        questionOnly: true,
        goal: 'Repeat the timing you heard and ask for confirmation.',
        meaning: 'Meera asks if “after food” is clear.',
        english: 'You checked what Meera said.',
        tip: 'Repeat the timing you heard in this conversation and ask for confirmation.',
        criterion: 'Confirms taking the tablet after food and not on an empty stomach. Reject taking four tablets on an empty stomach.',
        intents: {
          after_food: 'Confirmed taking the medicine after food, not empty stomach',
          unsafe_dose: 'Said to take four tablets on an empty stomach',
          skip_dose: 'Said they will not take the medicine',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'after_food'
      },
      {
        title: 'Ask for total & bill',
        goal: 'Say that is all, ask the total, and request a bill.',
        meaning: 'Here’s your medicine. Anything else?',
        english: 'Thirty-two rupees. Here is your bill. Take care!',
        tip: 'Asking for a printed bill makes reimbursements and checking batch dates effortless.',
        criterion: 'Says nothing else is needed and asks for the total price and bill. Reject asking for an injection.',
        intents: {
          ask_bill: 'Asked for the total cost and a bill or receipt',
          extra_injection: 'Asked for an injection instead of paying',
          order_more: 'Asked for more random items without paying',
          unrelated: 'Off-topic or unclear utterance'
        },
        targetIntent: 'ask_bill'
      }
    ],
    vocabulary: [
      {word: 'paracetamol', sounds_like: ['पैरासिटामोल', 'பராசிட்டமால்', 'ಪ್ಯಾರಾಸಿಟಮಾಲ್'], description: 'Common fever tablet'},
      {word: 'khaane ke baad', sounds_like: ['खाने के बाद', 'after food'], description: 'After eating a meal'},
      {word: 'bill', sounds_like: ['बिल', 'ರಶೀದಿ', 'ரசீது'], description: 'Printed pharmacy receipt'}
    ]
  }
}

// Format per turn: [vendorLine, vendorLatin, learnerModel, learnerPhonetic, vendorResponse, wrongTrap]
export const sceneScripts = {
  auto: {
    kn: [
      ['ಇಂದಿರಾನಗರಕ್ಕೆ ನೂರಾ ಐವತ್ತು ರೂಪಾಯಿ ಆಗುತ್ತೆ.', 'Indiranagar-ge noora aivattu rupaayi aagutte.', 'ಅಣ್ಣಾ, ಮೀಟರ್ ಹಾಕಿ, ಪ್ಲೀಸ್.', 'Anna, meter haaki, please.', 'ಸರಿ, ಮೀಟರ್ ಹಾಕ್ತೀನಿ, ಆದ್ರೆ ಟ್ರಾಫಿಕ್ ಜಾಸ್ತಿ.', 'Sari, munooru rupaayi kodtini.'],
      ['ಟ್ರಾಫಿಕ್ ಜಾಸ್ತಿ ಇದೆ, ಮೀಟರ್ ಮೇಲೆ ಇಪ್ಪತ್ತು ಎಕ್ಸ್ಟ್ರಾ ಕೊಡಿ.', 'Traffic jaasti ide, meter mele ippattu extra kodi.', 'ಮೀಟರ್ ಅಷ್ಟೇ ಕೊಡ್ತೀನಿ, ಇಲ್ಲಾಂದ್ರೆ ಬೇರೆ ಆಟೋ ನೋಡ್ತೀನಿ.', 'Meter ashte kodtini, illaandre bere auto nodtini.', 'ಸರಿ ಬನ್ನಿ, ಮೀಟರ್ ಅಷ್ಟೇ ಸಾಕು.', 'Nooru rupaayi extra togolli.'],
      ['ನೂರು ಅಡಿ ರೋಡ್ ಹತ್ರ ಇಳಿಸಬೇಕಾ?', 'Nooru adi road hatra ilisbeka?', 'ಹೌದು ಅಣ್ಣಾ, ಮೆಟ್ರೋ ಸ್ಟೇಷನ್ ಹತ್ರ ನಿಲ್ಲಿಸಿ.', 'Howdu anna, metro station hatra nillisi.', 'ಆಯ್ತು, ಮೆಟ್ರೋ ಸ್ಟೇಷನ್ ಹತ್ರ ನಿಲ್ಲಿಸ್ತೀನಿ!', 'Airport-ge hogi, anna.']
    ],
    hi: [
      ['इंदिरानगर का डेढ़ सौ रुपये लगेगा।', 'Indiranagar ka dedh sau rupaye lagega.', 'भैया, मीटर से चलिए, प्लीज़।', 'Bhaiya, meter se chaliye, please.', 'ठीक है मीटर लगाता हूँ, पर ट्रैफिक ज़्यादा है।', 'Theek hai, teen sau rupaye le lijiye.'],
      ['ट्रैफिक बहुत है, मीटर के ऊपर बीस रुपये देना।', 'Traffic bahut hai, meter ke upar bees rupaye dena.', 'मीटर का ही दूँगा, वरना दूसरा ऑटो ले लूँगा।', 'Meter ka hi doonga, warna doosra auto le loonga.', 'अच्छा बैठिए, मीटर से ही चलेंगे।', 'Sau rupaye extra le lijiye.'],
      ['सौ फीट रोड के पास उतारना है ना?', 'Sau feet road ke paas utaarna hai na?', 'हाँ भैया, मेट्रो स्टेशन के पास रोक दीजिए।', 'Haan bhaiya, metro station ke paas rok dijiye.', 'जी, मेट्रो स्टेशन पर उतार दूँगा!', 'Airport chaliye, bhaiya.']
    ],
    mr: [
      ['इंदिरानगरला दीडशे रुपये होतील.', 'Indiranagarla dedshe rupaye hotil.', 'दादा, मीटरने चला, प्लीज.', 'Dada, meterne chala, please.', 'ठीक आहे मीटर लावतो, पण ट्रॅफिक जास्त आहे.', 'Theek aahe, teenshe rupaye deto.'],
      ['ट्रॅफिक खूप आहे, मीटरवर वीस रुपये जादा द्या.', 'Traffic khoop aahe, metervar vees rupaye jaada dya.', 'फक्त मीटरचेच देईन, नाहीतर दुसरी रिक्षा बघतो.', 'Fakta meterchech dein, naahitar dusri rickshaw baghto.', 'चला बसा, मीटरप्रमाणेच जाऊ.', 'Shambhar rupaye jaada ghya.'],
      ['शंभर फूट रोडजवळ उतरायचे का?', 'Shambhar foot roadjaval utarayche ka?', 'हो दादा, मेट्रो स्टेशनजवळ थांबवा.', 'Ho dada, metro stationjaval thaambva.', 'हो, मेट्रो स्टेशनजवळ थांबवतो!', 'Airportla chala, dada.']
    ],
    ta: [
      ['இந்திராநகருக்கு நூற்று ஐம்பது ரூபாய் ஆகும்.', 'Indiranagarukku nootru aimbadhu roobai aagum.', 'அண்ணா, மீட்டர் போடுங்க, ப்ளீஸ்.', 'Anna, meter podunga, please.', 'சரி மீட்டர் போடுறேன், ஆனா டிராஃபிக் அதிகம்.', 'Sari, munooru roobai tharen.'],
      ['டிராஃபிக் அதிகமா இருக்கு, மீட்டர் மேல இருபது ரூபாய் கொடுங்க.', 'Traffic adhigama irukku, meter mela irubadhu roobai kodunga.', 'மீட்டர் காசுதான் தருவேன், இல்லன்னா வேற ஆட்டோ பாக்கிறேன்.', 'Meter kaasudhaan tharuven, illanna vera auto paakkiren.', 'சரி வாங்க, மீட்டர் காசு போதும்.', 'Nooru roobai extra vachikkonga.'],
      ['நூறு அடி ரோட் பக்கத்துல இறங்கணுமா?', 'Nooru adi road pakkathula iranganuma?', 'ஆமா அண்ணா, மெட்ரோ ஸ்டேஷன் பக்கத்துல நிறுத்துங்க.', 'Aama anna, metro station pakkathula niruthunga.', 'சரி, மெட்ரோ ஸ்டேஷன்ல நிறுத்திடுறேன்!', 'Airport ponga, anna.']
    ],
    te: [
      ['ఇందిరానగర్‌కు నూట యాభై రూపాయలు అవుతుంది.', 'Indiranagar-ku noota yaabhai rupaayalu avuthundi.', 'అన్నా, మీటర్ వేయండి, ప్లీజ్.', 'Anna, meter veyandi, please.', 'సరే మీటర్ వేస్తాను, కానీ ట్రాఫిక్ ఎక్కువగా ఉంది.', 'Sare, moodu vandalu istaanu.'],
      ['ట్రాఫిక్ ఎక్కువ ఉంది, మీటర్ మీద ఇరవై రూపాయలు ఎక్స్‌ట్రా ఇవ్వండి.', 'Traffic ekkuva undi, meter meeda iravai rupaayalu extra ivvandi.', 'మీటర్ డబ్బులే ఇస్తాను, లేకపోతే వేరే ఆటో చూస్తాను.', 'Meter dabbule istaanu, lekapothe vere auto choostaanu.', 'సరే ఎక్కండి, మీటర్ ప్రకారమే వెళ్దాం.', 'Vanda rupaayalu extra teesukondi.'],
      ['వంద అడుగుల రోడ్డు దగ్గర దిగాలా?', 'Vanda adugula road daggara digaala?', 'అవును అన్నా, మెట్రో స్టేషన్ దగ్గర ఆపండి.', 'Avunu anna, metro station daggara aapandi.', 'సరే, మెట్రో స్టేషన్ దగ్గర ఆపుతాను!', 'Airport-ku vellandi, anna.']
    ],
    ml: [
      ['ഇന്ദിരാനഗറിലേക്ക് നൂറ്റമ്പത് രൂപയാകും.', 'Indiranagarilekku noottambathu roopayaakum.', 'ചേട്ടാ, മീറ്റർ ഇടൂ, പ്ലീസ്.', 'Chetta, meter idoo, please.', 'ശരി മീറ്റർ ഇടാം, പക്ഷേ ട്രാഫിക് കൂടുതലാണ്.', 'Shari, munnooru roopa tharaam.'],
      ['ട്രാഫിക് കൂടുതലാണ്, മീറ്ററിന് മുകളിൽ ഇരുപത് രൂപ തരൂ.', 'Traffic kooduthalaanu, meterinu mukalil irupathu roopa tharoo.', 'മീറ്റർ ചാർജ് മാത്രമേ തരൂ, അല്ലെങ്കിൽ വേറെ ഓട്ടോ നോക്കാം.', 'Meter charge maathrame tharoo, allenkil vere auto nokkaam.', 'ശരി കയറൂ, മീറ്റർ ചാർജ് മതി.', 'Nooru roopa extra edutholoo.'],
      ['നൂറടി റോഡിനടുത്ത് ഇറങ്ങണോ?', 'Nooradi roadinaduthu irangano?', 'അതെ ചേട്ടാ, മെട്രോ സ്റ്റേഷന് അടുത്ത് നിർത്തൂ.', 'Athe chetta, metro station-u aduthu nirthoo.', 'ശരി, മെട്രോ സ്റ്റേഷനിൽ നിർത്താം!', 'Airport-il pokoo, chetta.']
    ],
    bn: [
      ['ইন্দিরানগর যেতে দেড়শো টাকা লাগবে।', 'Indiranagar jete dersho taka lagbe.', 'দাদা, মিটার চালু করুন, প্লিজ।', 'Dada, meter chalu korun, please.', 'ঠিক আছে মিটার দিচ্ছি, তবে ট্রাফিক বেশি।', 'Thik ache, tinsho taka debo.'],
      ['ট্রাফিক খুব বেশি, মিটারের ওপর কুড়ি টাকা দেবেন।', 'Traffic khub beshi, meterer opor kuri taka deben.', 'শুধু মিটারের ভাড়াই দেব, নইলে অন্য অটো দেখছি।', 'Shudhu meterer bharai debo, noile onno auto dekhchi.', 'আচ্ছা উঠুন, মিটারেই চলুন।', 'Eksho taka extra nin.'],
      ['একশো ফিট রোডের কাছে নামবেন তো?', 'Eksho feet roader kache namben to?', 'হ্যাঁ দাদা, মেট্রো স্টেশনের কাছে থামাবেন।', 'Haan dada, metro stationer kache thamaben.', 'ঠিক আছে, মেট্রো স্টেশনে নামিয়ে দেব!', 'Airport cholun, dada.']
    ],
    gu: [
      ['ઇન્દિરાનગરના દોઢસો રૂપિયા થશે.', 'Indiranagarna dodhso rupiya thashe.', 'ભાઈ, મીટર ચાલુ કરો, પ્લીઝ.', 'Bhai, meter chalu karo, please.', 'સારું મીટર કરું છું, પણ ટ્રાફિક વધારે છે.', 'Saaru, transo rupiya aapis.'],
      ['ટ્રાફિક વધારે છે, મીટર ઉપર વીસ રૂપિયા આપજો.', 'Traffic vadhaare chhe, meter upar vees rupiya aapjo.', 'હું ખાલી મીટર મુજબ આપીશ, નહીંતર બીજી રિક્ષા લઉં છું.', 'Hu khaali meter mujab aapish, nahitar biji rickshaw lau chhu.', 'સારું બેસી જાઓ, મીટર પ્રમાણે જઈશું.', 'So rupiya extra lejo.'],
      ['સો ફૂટ રોડ પાસે ઉતરવાનું છે ને?', 'So foot road paase utarvanu chhe ne?', 'હા ભાઈ, મેટ્રો સ્ટેશન પાસે ઊભી રાખજો.', 'Haa bhai, metro station paase ubhi raakhjo.', 'ભલે, મેટ્રો સ્ટેશન પાસે ઉતારી દઈશ!', 'Airport chalo, bhai.']
    ],
    pa: [
      ['ਇੰਦਿਰਾਨਗਰ ਦੇ ਡੇਢ ਸੌ ਰੁਪਏ ਲੱਗਣਗੇ।', 'Indiranagar de dedh sau rupaye lagange.', 'ਵੀਰੇ, ਮੀਟਰ ਲਾ ਕੇ ਚੱਲੋ, ਪਲੀਜ਼।', 'Veere, meter laa ke challo, please.', 'ਠੀਕ ਹੈ ਮੀਟਰ ਲਾਉਂਦਾ ਹਾਂ, ਪਰ ਟ੍ਰੈਫਿਕ ਜ਼ਿਆਦਾ ਹੈ।', 'Theek hai, tinn sau rupaye de devanga.'],
      ['ਟ੍ਰੈਫਿਕ ਬਹੁਤ ਹੈ, ਮੀਟਰ ਤੋਂ ਉੱਪਰ ਵੀਹ ਰੁਪਏ ਦੇਣਾ।', 'Traffic bahut hai, meter ton uppar veeh rupaye dena.', 'ਸਿਰਫ਼ ਮੀਟਰ ਦੇ ਪੈਸੇ ਦਿਆਂਗਾ, ਨਹੀਂ ਤਾਂ ਦੂਜਾ ਆਟੋ ਲੈ ਲਵਾਂਗਾ।', 'Sirf meter de paise dianga, nahin taan dooja auto lai lavanga.', 'ਚਲੋ ਬੈਠੋ, ਮੀਟਰ ਤੇ ਹੀ ਚੱਲਦੇ ਹਾਂ।', 'Sau rupaye extra lai lavo.'],
      ['ਸੌ ਫੁੱਟ ਰੋਡ ਕੋਲ ਉੱਤਰਨਾ ਹੈ ਨਾ?', 'Sau foot road kol utarna hai na?', 'ਹਾਂ ਵੀਰੇ, ਮੈਟਰੋ ਸਟੇਸ਼ਨ ਕੋਲ ਰੋਕ ਦਿਓ।', 'Haan veere, metro station kol rok dio.', 'ਜੀ, ਮੈਟਰੋ ਸਟੇਸ਼ਨ ਤੇ ਉਤਾਰ ਦਿਆਂਗਾ!', 'Airport chalo, veere.']
    ],
    od: [
      ['ଇନ୍ଦିରାନଗରକୁ ଦେଢ଼ଶହ ଟଙ୍କା ଲାଗିବ।', 'Indiranagarku dedhashaha tanka lagiba.', 'ଭାଇ, ମିଟର ଲଗାଇ ଚାଲନ୍ତୁ, ପ୍ଲିଜ୍।', 'Bhai, meter lagai chalantu, please.', 'ହଉ ମିଟର ଲଗାଉଛି, କିନ୍ତୁ ଟ୍ରାଫିକ୍ ଅଧିକ ଅଛି।', 'Hau, tinishaha tanka debi.'],
      ['ଟ୍ରାଫିକ୍ ବହୁତ ଅଛି, ମିଟର ଉପରେ କୋଡ଼ିଏ ଟଙ୍କା ଅଧିକ ଦେବେ।', 'Traffic bahut achi, meter upare kodie tanka adhika debe.', 'ଖାଲି ମିଟର ଭଡ଼ା ଦେବି, ନହେଲେ ଆଉ ଗୋଟେ ଅଟୋ ଦେଖିବି।', 'Khali meter bhada debi, nahele au gote auto dekhibi.', 'ଆଚ୍ଛା ବସନ୍ତୁ, ମିଟର ହିସାବରେ ଯିବା।', 'Shaha tanka extra niantu.'],
      ['ଶହେ ଫୁଟ ରୋଡ୍ ପାଖରେ ଓହ୍ଲାଇବେ କି?', 'Shahe foot road pakhare ohlaibe ki?', 'ହଁ ଭାଇ, ମେଟ୍ରୋ ଷ୍ଟେସନ୍ ପାଖରେ ରଖନ୍ତୁ।', 'Han bhai, metro station pakhare rakhantu.', 'ହଉ, ମେଟ୍ରୋ ଷ୍ଟେସନ୍ ପାଖରେ ରଖିଦେବି!', 'Airport chalantu, bhai.']
    ]
  },
  pharmacy: {
    hi: [
      ['हाँ जी, क्या तकलीफ़ है?', 'Haan ji, kya takleef hai?', 'बुखार और सिर दर्द है, पैरासिटामोल मिलेगी?', 'Bukhaar aur sar dard hai, paracetamol milegi?', 'जी, ये पैरासिटामोल का पत्ता है।', 'Sirf paani ki bottle dijiye.'],
      ['दिन में दो बार, खाने के बाद लेनी है। समझ गए?', 'Din mein do baar, khaane ke baad leni hai. Samajh gaye?', 'जी, खाने के बाद। खाली पेट नहीं लेनी ना?', 'Ji, khaane ke baad. Khaali pet nahi leni na?', 'बिल्कुल, हमेशा खाने के बाद ही लीजिए।', 'Subah khaali pet chaar goli loonga.'],
      ['ये लीजिए दवाई। और कुछ चाहिए?', 'Ye lijiye dawai. Aur kuch chahiye?', 'बस इतना ही, कितने पैसे हुए? बिल दे दीजिए।', 'Bas itna hi, kitne paise hue? Bill de dijiye.', 'बत्तीस रुपये और ये रहा आपका बिल। ख्याल रखिए!', 'Ek injection laga dijiye.']
    ],
    mr: [
      ['हो, काय त्रास होतोय?', 'Ho, kaay traas hotoy?', 'ताप आणि डोकेदुखी आहे, पॅरासिटामॉल मिळेल का?', 'Taap aani dokedukhi aahe, paracetamol milel ka?', 'हो, ही पॅरासिटामॉलची गोळी आहे.', 'Fakta paanyachi baatli dya.'],
      ['दिवसातून दोनदा जेवणानंतर घ्यायची आहे. समजले का?', 'Divsaatun donda jevanaantar ghyaaychi aahe. Samajle ka?', 'हो, जेवणानंतर. उपाशी पोटी घ्यायची नाही ना?', 'Ho, jevanaantar. Upaashi poti ghyaaychi naahi na?', 'बरोबर, नेहमी जेवणानंतरच घ्या.', 'Sakaali upaashi poti chaar golya gheto.'],
      ['हे घ्या औषध. अजून काही हवे का?', 'He ghya aushadh. Ajun kaahi have ka?', 'बस एवढेच, किती झाले? बिल द्या प्लीज.', 'Bas evdhech, kiti zhaale? Bill dya please.', 'बत्तीस रुपये आणि हे तुमचे बिल. काळजी घ्या!', 'Ek injection dya mala.']
    ],
    ta: [
      ['சொல்லுங்க, என்ன பிரச்சனை?', 'Sollunga, enna prachanai?', 'காய்ச்சலும் தலைவலியும் இருக்கு, பராசிட்டமால் கிடைக்குமா?', 'Kaaichalum thalaivaliyum irukku, paracetamol kidaikkuma?', 'ஆமா, இதோ பராசிட்டமால் மாத்திரை.', 'Verum thanni bottle podhum.'],
      ['தினமும் ரெண்டு வேளை சாப்பிட்ட பிறகு போடுங்க. புரிஞ்சுதா?', 'Dhinamum rendu velai saappitta piragu podunga. Purinjudha?', 'ஆமா, சாப்பிட்ட பிறகு. வெறும் வயித்துல போடக் கூடாது இல்லையா?', 'Aama, saappitta piragu. Verum vayithula poda koodaadhu illaiya?', 'சரிதான், எப்பவும் சாப்பிட்ட பிறகு போடுங்க.', 'Kaalaila verum vayithula naalu maathirai poduven.'],
      ['இந்தாங்க மாத்திரை. வேற ஏதாவது வேணுமா?', 'Indhaanga maathirai. Vera edhaavadhu venuma?', 'இவ்ளோதான், எவ்வளவு ஆச்சு? பில் கொடுங்க.', 'Ivlodhaan, evvalavu aachu? Bill kodunga.', 'முப்பத்தி ரெண்டு ரூபாய், இதோ பில். பத்திரமா இருங்க!', 'Oru injection podunga.']
    ],
    kn: [
      ['ಹೇಳಿ, ಏನು ತೊಂದರೆ ಇದೆ?', 'Heli, enu tondare ide?', 'ಜ್ವರ ಮತ್ತು ತಲೆನೋವು ಇದೆ, ಪ್ಯಾರಾಸಿಟಮಾಲ್ ಸಿಗುತ್ತಾ?', 'Jwara mattu talenovu ide, paracetamol sigutta?', 'ಹೌದು, ಇದೋ ಪ್ಯಾರಾಸಿಟಮಾಲ್ ಮಾತ್ರೆ.', 'Bari neerina bottle kodi.'],
      ['ದಿನಕ್ಕೆ ಎರಡು ಸಲ ಊಟದ ನಂತರ ತಗೋಬೇಕು. ಅರ್ಥ ಆಯ್ತಾ?', 'Dinakke eradu sala ootada nantara tagobeku. Artha aayta?', 'ಹೌದು, ಊಟದ ನಂತರ. ಖಾಲಿ ಹೊಟ್ಟೆಯಲ್ಲಿ ತಗೋಬಾರದು ಅಲ್ವಾ?', 'Howdu, ootada nantara. Khaali hotteyalli tagobaaradu alva?', 'ಸರಿ, ಯಾವಾಗಲೂ ಊಟದ ನಂತರ ತಗೊಳ್ಳಿ.', 'Beligge khaali hotteyalli naalku maatre tagotini.'],
      ['ತಗೊಳ್ಳಿ ಮಾತ್ರೆ. ಬೇರೆ ಏನಾದ್ರೂ ಬೇಕಾ?', 'Tagolli maatre. Bere enaadru beka?', 'ಇಷ್ಟೇ ಸಾಕು, ಎಷ್ಟಾಯಿತು? ಬಿಲ್ ಕೊಡಿ.', 'Ishte saaku, eshtaayitu? Bill kodi.', 'ಮೂವತ್ತೆರಡು ರೂಪಾಯಿ, ಇದೋ ಬಿಲ್. ಹುಷಾರಾಗಿರಿ!', 'Ondu injection haaki.']
    ],
    te: [
      ['చెప్పండి, ఏం ఇబ్బంది ఉంది?', 'Cheppandi, em ibbandi undi?', 'జ్వరం మరియు తలనొప్పి ఉంది, పారాసెటమాల్ దొరుకుతుందా?', 'Jwaram mariyu talanoppi undi, paracetamol dorukutunda?', 'అవును, ఇదిగో పారాసెటమాల్ ట్యాబ్లెట్స్.', 'Otti neella bottle ivvandi.'],
      ['రోజుకు రెండుసార్లు భోజనం తర్వాత వేసుకోవాలి. అర్థమైందా?', 'Rojuku rendusaarlu bhojanam tarvaata vesukovaali. Arthamainda?', 'అవును, భోజనం తర్వాత. ఖాళీ కడుపుతో వేసుకోకూడదు కదా?', 'Avunu, bhojanam tarvaata. Khaali kaduputho vesukokoodadu kada?', 'అంతే, ఎప్పుడూ తిన్న తర్వాతే వేసుకోండి.', 'Udayam khaali kaduputho naalugu golilu vesukunta.'],
      ['ఇదిగో మందులు. ఇంకేమైనా కావాలా?', 'Idigo mandulu. Inkemaina kaavaala?', 'ఇంతే చాలు, ఎంత అయ్యింది? బిల్లు ఇవ్వండి.', 'Inthe chaalu, entha ayyindi? Billu ivvandi.', 'ముప్పై రెండు రూపాయలు, ఇదిగో బిల్లు. జాగ్రత్త!', 'Oka injection ivvandi.']
    ],
    ml: [
      ['പറയൂ, എന്താണ് അസുഖം?', 'Parayoo, enthaanu asukham?', 'പനിയും തലവേദനയും ഉണ്ട്, പാരസെറ്റമോൾ കിട്ടുമോ?', 'Paniyum thalavedanayum undu, paracetamol kittumo?', 'ഉണ്ട്, ഇതാ പാരസെറ്റമോൾ ഗുളിക.', 'Verum vellam mathi.'],
      ['ദിവസവും രണ്ടു നേരം ഭക്ഷണത്തിന് ശേഷം കഴിക്കണം. മനസ്സിലായോ?', 'Divasavum randu neram bhakshanathinu shesham kazhikkanam. Manassilaayo?', 'അതെ, ഭക്ഷണത്തിന് ശേഷം. വെറും വയറ്റിൽ കഴിക്കരുത് അല്ലേ?', 'Athe, bhakshanathinu shesham. Verum vayattil kazhikkaruthu alle?', 'ശരിയാണ്, എപ്പോഴും ഭക്ഷണത്തിന് ശേഷം കഴിക്കൂ.', 'Raavile verum vayattil naalu gulika kazhikkum.'],
      ['ഇതാ മരുന്ന്. വേറെ എന്തെങ്കിലും വേണോ?', 'Ithaa marunnu. Vere enthenkilum veno?', 'ഇത്രയും മതി, എത്രയായി? ബിൽ തരാമോ?', 'Ithrayum mathi, ethrayaayi? Bill tharaamo?', 'മുപ്പത്തിരണ്ട് രൂപ, ഇതാ ബിൽ. ശ്രദ്ധിക്കണേ!', 'Oru injection idoo.']
    ],
    bn: [
      ['বলুন, কী সমস্যা হয়েছে?', 'Bolun, ki shomoshya hoyeche?', 'জ্বর আর মাথাব্যথা হয়েছে, প্যারাসিটামল পাওয়া যাবে?', 'Jor aar mathabyatha hoyeche, paracetamol paowa jaabe?', 'হ্যাঁ, এই নিন প্যারাসিটামলের পাতা।', 'Shudhu ekta joler bottle din.'],
      ['দিনে দুবার খাওয়ার পরে খাবেন। বুঝতে পেরেছেন?', 'Dine dubar khaowar pore khaben. Bujhte perechen?', 'হ্যাঁ, খাওয়ার পরে। খালি পেটে খাওয়া যাবে না তো?', 'Haan, khaowar pore. Khali pete khaowa jaabe na to?', 'একদম ঠিক, সবসময় ভরা পেটে খাবেন।', 'Shokale khali pete charte bori khabo.'],
      ['এই নিন ওষুধ। আর কিছু লাগবে?', 'Ei nin oshudh. Aar kichu lagbe?', 'ব্যস এটুকুই, কত হলো? একটা বিল দিন।', 'Byas etukui, koto holo? Ekta bill din.', 'বত্রিশ টাকা, এই নিন বিল। সাবধানে থাকবেন!', 'Ekta injection diye din.']
    ],
    gu: [
      ['બોલો, શું તકલીફ છે?', 'Bolo, shu takleef chhe?', 'તાવ અને માથાનો દુખાવો છે, પેરાસિટામોલ મળશે?', 'Taav ane maathaano dukhaavo chhe, paracetamol malshe?', 'હા, આ રહી પેરાસિટામોલની પટ્ટી.', 'Khaali paanini bottle aapo.'],
      ['દિવસમાં બે વાર જમ્યા પછી લેવાની છે. સમજ્યા?', 'Divasmaa be vaar jamya pachhi levaani chhe. Samajya?', 'હા, જમ્યા પછી. ખાલી પેટે નથી લેવાની ને?', 'Haa, jamya pachhi. Khaali pete nathi levaani ne?', 'બરાબર, હંમેશા જમ્યા પછી જ લેજો.', 'Savaare khaali pete chaar goli laish.'],
      ['આ લો દવા. બીજું કંઈ જોઈએ છે?', 'Aa lo davaa. Biju kai joiye chhe?', 'બસ આટલું જ, કેટલા થયા? બિલ આપજો.', 'Bas aatlu ja, ketla thaya? Bill aapjo.', 'બત્રીસ રૂપિયા અને આ રહ્યું બિલ. સાચવજો!', 'Ek injection aapi do.']
    ],
    pa: [
      ['ਹਾਂ ਜੀ, ਕੀ ਤਕਲੀਫ਼ ਹੈ?', 'Haan ji, ki takleef hai?', 'ਬੁਖ਼ਾਰ ਅਤੇ ਸਿਰ ਦਰਦ ਹੈ, ਪੈਰਾਸੀਟਾਮੋਲ ਮਿਲੇਗੀ?', 'Bukhaar ate sir dard hai, paracetamol milegi?', 'ਹਾਂ ਜੀ, ਆਹ ਲਓ ਪੈਰਾਸੀਟਾਮੋਲ ਦਾ ਪੱਤਾ।', 'Sirf paani di bottle de dio.'],
      ['ਦਿਨ ਵਿੱਚ ਦੋ ਵਾਰ ਖਾਣੇ ਤੋਂ ਬਾਅਦ ਲੈਣੀ ਹੈ। ਸਮਝ ਗਏ?', 'Din vich do vaar khaane ton baad laini hai. Samajh gaye?', 'ਹਾਂ ਜੀ, ਖਾਣੇ ਤੋਂ ਬਾਅਦ। ਖਾਲੀ ਪੇਟ ਨਹੀਂ ਲੈਣੀ ਨਾ?', 'Haan ji, khaane ton baad. Khaali pet nahin laini na?', 'ਬਿਲਕੁਲ, ਹਮੇਸ਼ਾ ਖਾਣੇ ਤੋਂ ਬਾਅਦ ਹੀ ਲਿਓ।', 'Savere khaali pet chaar goli lavanga.'],
      ['ਆਹ ਲਓ ਦਵਾਈ। ਹੋਰ ਕੁਝ ਚਾਹੀਦਾ ਹੈ?', 'Aah lao dawai. Hor kujh chaahida hai?', 'ਬਸ ਇੰਨਾ ਹੀ, ਕਿੰਨੇ ਪੈਸੇ ਹੋਏ? ਬਿੱਲ ਦੇ ਦਿਓ।', 'Bas inna hi, kinne paise hoye? Bill de dio.', 'ਬੱਤੀ ਰੁਪਏ ਤੇ ਆਹ ਰਿਹਾ ਬਿੱਲ। ਧਿਆਨ ਰੱਖਿਓ!', 'Ikk injection laa dio.']
    ],
    od: [
      ['କୁହନ୍ତୁ, କଣ ଅସୁବିଧା ହୋଇଛି?', 'Kuhantu, kana asubidha hoichi?', 'ଜ୍ୱର ଆଉ ମୁଣ୍ଡବିନ୍ଧା ହେଉଛି, ପାରାସିଟାମଲ୍ ମିଳିବ କି?', 'Jwara au mundabindha heuchi, paracetamol miliba ki?', 'ହଁ, ଏଇ ନିଅନ୍ତୁ ପାରାସିଟାମଲ୍।', 'Khali pani bottle diantu.'],
      ['ଦିନକୁ ଦୁଇଥର ଖାଇବା ପରେ ଖାଇବେ। ବୁଝିଲେ ତ?', 'Dinaku duithara khaiba pare khaibe. Bujhile ta?', 'ହଁ, ଖାଇବା ପରେ। ଖାଲି ପେଟରେ ଖାଇବାର ନାହିଁ ତ?', 'Han, khaiba pare. Khali petare khaibara nahin ta?', 'ଠିକ୍ ଅଛି, ସବୁବେଳେ ଖାଇବା ପରେ ଖାଇବେ।', 'Sakale khali petare charita batika khaibi.'],
      ['ଏଇ ନିଅନ୍ତୁ ଔଷଧ। ଆଉ କିଛି ଦରକାର କି?', 'Ei niantu aushadha. Au kichi darakara ki?', 'ବାସ୍ ଏତିକି, କେତେ ହେଲା? ବିଲ୍ ଦିଅନ୍ତୁ।', 'Bas etiki, kete hela? Bill diantu.', 'ବତିଶ ଟଙ୍କା ଆଉ ଏଇଟା ବିଲ୍। ଯତ୍ନ ନିଅନ୍ତୁ!', 'Gote injection dei diantu.']
    ]
  }
}

export function getScene(sceneId = 'chai') {
  if (!Object.hasOwn(SCENES, sceneId)) throw new RangeError('Unknown scene')
  return SCENES[sceneId]
}

export function getSceneRows(sceneId = 'chai', code = 'hi') {
  const scene = getScene(sceneId)
  if (!Object.hasOwn(languages, code)) throw new RangeError('Unknown lesson language')
  if (sceneId === 'chai') {
    if (code === 'hi') {
      return [
        {...scene.stepsMeta[0], line: 'बताइए, क्या लेंगे?', latin: 'Bataiye, kya lenge?', model: 'एक कटिंग चाय, प्लीज़।', phonetic: 'Ek cutting chai, please.', helps: ['Ek cutting chai, please.', 'Do coffee, please.'], response: 'जी, एक कटिंग।'},
        {...scene.stepsMeta[1], line: 'चीनी कितनी डालूँ?', latin: 'Cheeni kitni daalun?', model: 'चीनी थोड़ी कम रखिए।', phonetic: 'Cheeni thodi kam rakhiye.', helps: ['Zyada cheeni, please.', 'Cheeni thodi kam rakhiye.'], response: 'ठीक है, कम चीनी।'},
        {...scene.stepsMeta[2], line: 'ये लीजिए, आपकी चाय।', latin: 'Ye lijiye, aapki chai.', model: 'भैया, कितने हुए?', phonetic: 'Bhaiya, kitne hue?', helps: ['Bhaiya, kitne hue?', 'Ek aur chai, please.'], response: 'दस रुपये, शुक्रिया!'}
      ]
    }
    return chaiScripts[code].map(([line, latin, model, phonetic, response, other], step) => ({
      ...scene.stepsMeta[step],
      line, latin, model, phonetic, response,
      helps: step === 1 ? [other, phonetic] : [phonetic, other],
      tip: ['At this stall a cutting means one small serving of tea.', 'Ask for a little less, so the seller knows you still want some sugar.', 'An easy way to finish is to ask the total and say thank you.'][step]
    }))
  }
  const pack = sceneScripts[sceneId][code]
  return pack.map(([line, latin, model, phonetic, response, other], step) => ({
    ...scene.stepsMeta[step],
    line, latin, model, phonetic, response,
    helps: step === 1 ? [other, phonetic] : [phonetic, other]
  }))
}

export function matchSceneSample(sceneId = 'chai', step = 0, text = '', code = 'hi') {
  const rows = getSceneRows(sceneId, code)
  const row = rows[step]
  if (!row) return null
  // Treat pauses as boundaries. Deleting them would turn "1.00" into "100"
  // and run unspaced words like "Anna,meter" together.
  const clean = a => a.normalize('NFC').toLowerCase().replace(/[\s.,!?।॥…]+/gu, ' ').trim()
  const s = clean(text)
  const extras = {
    chai: [
      ['a cutting chai', 'a small tea', 'one cutting chai', 'one small tea', 'one small tea please', 'ek cutting', 'ek cutting chai', 'ek chai', 'एक कटिंग चाय', 'एक कटिंग'],
      ['less sugar', 'less sugar please', 'a little less sugar', 'cheeni kam', 'kam cheeni', 'cheeni thodi kam', 'chini kam', 'कम चीनी', 'चीनी कम'],
      ['kitne hue', 'how much', 'how much is it', 'how much do i owe', 'kitne paise', 'कितने हुए', 'कितने पैसे']
    ],
    auto: [
      ['meter', 'meter please', 'meter haaki', 'anna meter haaki', 'meter se chaliye', 'by meter', 'turn on the meter', 'use the meter', 'मीटर से चलिए', 'ಮೀಟರ್ ಹಾಕಿ'],
      ['meter only', 'only meter', 'meter fare only', 'meter ashte', 'another auto', 'meter ka hi doonga', 'i will take another auto'],
      ['metro station', 'near metro station', 'stop at metro station', 'howdu anna', 'yes metro station', '100 feet road']
    ],
    pharmacy: [
      ['paracetamol', 'fever medicine', 'paracetamol please', 'i have a fever', 'bukhaar hai paracetamol', 'headache medicine'],
      ['after food', 'yes after food', 'not empty stomach', 'khaane ke baad', 'after meal', 'after eating'],
      ['how much', 'bill please', 'give me a bill', 'kitne paise hue', 'total and bill', 'receipt please']
    ]
  }
  const examples = [row.model, row.phonetic]
  // This loanword takes a short suffix. Keep other hyphens and apostrophes literal.
  if (code === 'ml' && sceneId === 'auto' && step === 2) {
    examples.push(row.phonetic.replace('station-u', 'stationu'), row.phonetic.replace('station-u', 'station u'))
  }
  const match = examples.some(v => clean(v) === s)
  // The lesson accepts a useful meaning in another language. That alone
  // cannot establish that the learner used the target phrase or pronunciation.
  if (!match && extras[sceneId]?.[step]?.some(v => clean(v) === s)) {
    return {
      pass: true,
      style: 'meaning',
      feedback: 'The meaning is clear. Listen to the ' + languages[code][0] + ' example and try it yourself.'
    }
  }
  if (!match && !row.helps.some(v => clean(v) === s)) return null
  return {pass: match, feedback: match ? row.tip : 'That changes the outcome. Try “' + row.phonetic + '”', style: 'example'}
}
