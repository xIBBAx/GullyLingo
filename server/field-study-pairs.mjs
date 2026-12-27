// Keep the original study inputs and criterion order available without starting collection.
export const PAIR_BENCH = [
  {
    code: 'hi', lang: 'Hindi', family: 'Indo-Aryan', expectedScript: 'Deva', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'भैया, एक कटिंग चाय दीजिए, चीनी थोड़ी कम रखिए।',
    codemix: 'Bhaiya, ek cutting chai dena, thoda kam sugar please.',
    codemixLabel: 'Hinglish'
  },
  {
    code: 'kn', lang: 'Kannada', family: 'Dravidian', expectedScript: 'Knda', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked auto driver to use the meter to Indiranagar metro', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'ಅಣ್ಣಾ, ಮೀಟರ್ ಹಾಕಿ, ಇಂದಿರಾನಗರ ಮೆಟ್ರೋಗೆ ಹೋಗಬೇಕು.',
    codemix: 'Anna, Indiranagar metro-ge meter haaki please.',
    codemixLabel: 'Kanglish'
  },
  {
    code: 'ta', lang: 'Tamil', family: 'Dravidian', expectedScript: 'Taml', scene: 'Neighborhood Medicals',
    intentKey: 'fever_after_food',
    intents: { fever_after_food: 'Asked for paracetamol and confirmed taking after food', water_only: 'Asked for water only', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'அண்ணா, ஒரு பராசிட்டமால் கொடுங்க, சாப்பிட்ட பிறகு தானே?',
    codemix: 'Anna, oru paracetamol strip kudunga, after food thaane?',
    codemixLabel: 'Tanglish'
  },
  {
    code: 'gu', lang: 'Gujarati', family: 'Indo-Aryan', expectedScript: 'Gujr', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'ભાઈ, એક કટિંગ ચા આપો, ખાંડ થોડી ઓછી રાખજો.',
    codemix: 'Bhai, ek cutting chai aapo, sugar thodi ochhi rakhjo.',
    codemixLabel: 'Gujlish'
  },
  {
    code: 'mr', lang: 'Marathi', family: 'Indo-Aryan', expectedScript: 'Deva', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked driver to go by meter and stop near station', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'दादा, मीटरने चला, मेट्रो स्टेशनजवळ थांबवा.',
    codemix: 'Dada, meterne chala please, metro station javal stop kara.',
    codemixLabel: 'Marathi-Eng'
  },
  {
    code: 'ml', lang: 'Malayalam', family: 'Dravidian', expectedScript: 'Mlym', scene: 'Neighborhood Medicals',
    intentKey: 'fever_after_food',
    intents: { fever_after_food: 'Asked for fever medicine and confirmed taking after food', water_only: 'Asked for water', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'ചേട്ടാ, ഒരു പാരസെറ്റമോൾ തരൂ, ഭക്ഷണത്തിന് ശേഷം അല്ലേ?',
    codemix: 'Chetta, oru paracetamol tablet tharoo, after food alle?',
    codemixLabel: 'Manglish'
  },
  {
    code: 'te', lang: 'Telugu', family: 'Dravidian', expectedScript: 'Telu', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked driver to turn on meter and stop near metro station', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'అన్నా, మీటర్ వేయండి, మెట್ರో స్టేషన్ దగ్గర ఆపండి.'.replace('మెట್ರో', 'మెట్రో'),
    codemix: 'Anna, meter veyandi please, metro station daggara aapandi.',
    codemixLabel: 'Tenglish'
  },
  {
    code: 'bn', lang: 'Bengali', family: 'Indo-Aryan', expectedScript: 'Beng', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'দাদা, একটা কাটিং চা দিন, চিনি একটু কম রাখবেন।',
    codemix: 'Dada, ekta cutting tea din, sugar kom rakhben please.',
    codemixLabel: 'Benglish'
  },
  {
    code: 'pa', lang: 'Punjabi', family: 'Indo-Aryan', expectedScript: 'Guru', scene: 'Mumbai Chai Stall',
    intentKey: 'cutting_less_sugar',
    intents: { cutting_less_sugar: 'Ordered cutting chai with less sugar', coffee_order: 'Ordered coffee', ask_meter: 'Asked for auto meter', unrelated: 'Unclear or unrelated' },
    native: 'ਵੀਰੇ, ਇੱਕ ਕਟਿੰਗ ਚਾਹ ਦਿਓ, ਖੰਡ ਥੋੜ੍ਹੀ ਘੱਟ ਰੱਖਣਾ।',
    codemix: 'Veere, ikk cutting chai dena, thodi kam sugar please.',
    codemixLabel: 'Punglish'
  },
  {
    code: 'od', lang: 'Odia', family: 'Indo-Aryan', expectedScript: 'Orya', scene: 'Bengaluru Auto Stand',
    intentKey: 'ask_meter',
    intents: { ask_meter: 'Asked driver to use meter and stop near metro station', accept_flat: 'Agreed to flat fare', cutting_chai: 'Ordered tea', unrelated: 'Unclear or unrelated' },
    native: 'ଭାଇ, ମିଟର ଲଗାଇ ଚାଲନ୍ତୁ, ମେଟ୍ରୋ ଷ୍ଟେସନ୍ ପାଖରେ ରଖନ୍ତୁ।',
    codemix: 'Bhai, meter lagai chalantu please, metro station pakhare rakhantu.',
    codemixLabel: 'Odia-Eng'
  }
]
