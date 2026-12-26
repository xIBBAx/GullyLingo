import { languages } from './languages.js'
import { getScene, getSceneRows } from './scenes.js'

// The prompt and learner line already have readings. These pronunciation
// guides cover just the closing lines of the selected lesson turns.
const examples = {
  chai: {
    step: 2,
    reading: {
      hi: 'Das rupaye, shukriya!',
      mr: 'Dahaa rupaye, dhanyavaad!',
      ta: 'Paththu roobaai, nandri!',
      kn: 'Hattu roopaayi, dhanyavaadagalu!',
      te: 'Padi roopaayalu, dhanyavaadaalu!',
      ml: 'Paththu roopa, nandi!',
      bn: 'Dosh taka, dhonnobaad!',
      gu: 'Das rupiya, aabhaar!',
      pa: 'Das rupaye, dhannvaad!',
      od: 'Dasha tanka, dhanyabaad!'
    }
  },
  auto: {
    step: 1,
    reading: {
      hi: 'Achchha baithiye, meter se hi chalenge.',
      mr: 'Chalaa basaa, meterpramaanech jaau.',
      ta: 'Sari vaanga, meter kaasu podhum.',
      kn: 'Sari banni, meter ashte saaku.',
      te: 'Sare ekkandi, meter prakaarame veldaam.',
      ml: 'Shari kayaroo, meter charge mathi.',
      bn: 'Achchha uthun, meterei cholun.',
      gu: 'Saaru besi jaao, meter pramaane jaishu.',
      pa: 'Chalo baitho, meter te hi chalde haan.',
      od: 'Achha basantu, meter hisaabare jibaa.'
    }
  },
  pharmacy: {
    step: 2,
    reading: {
      hi: 'Battees rupaye aur ye raha aapka bill. Khayaal rakhiye!',
      mr: 'Battees rupaye aani he tumche bill. Kaalji ghyaa!',
      ta: 'Muppaththi rendu roobaai, idho bill. Pathiramaa irunga!',
      kn: 'Moovatteradu roopaayi, ido bill. Hushaaraagiri!',
      te: 'Muppai rendu roopaayalu, idigo billu. Jaagratta!',
      ml: 'Muppathirandu roopa, ithaa bill. Shraddhikkane!',
      bn: 'Botrish taka, ei nin bill. Saabdhaane thaakben!',
      gu: 'Battris rupiya ane aa rahyu bill. Saachavjo!',
      pa: 'Battee rupaye te aah riha bill. Dhiaan rakhio!',
      od: 'Batisha tanka aau eita bill. Jatna niantu!'
    }
  }
}

export function vendorExample(sceneId, lang) {
  if (!Object.hasOwn(examples, sceneId)) throw new RangeError('Unknown example scene')
  if (!Object.hasOwn(languages, lang)) throw new RangeError('Unknown example language')
  const { step, reading } = examples[sceneId]
  const { vendor, englishMeaning } = getScene(sceneId)
  const row = getSceneRows(sceneId, lang)[step]
  const turns = [
    { speaker: 'You', text: row.model, roman: row.phonetic, gloss: englishMeaning[step] },
    { speaker: vendor, text: row.response, roman: reading[lang], gloss: row.english }
  ]
  // Keep Meera's sample entirely about the bill, including the opening line.
  if (sceneId !== 'pharmacy') {
    turns.unshift({ speaker: vendor, text: row.line, roman: row.latin, gloss: row.meaning })
  }
  return { vendor, language: languages[lang][0], tag: lang === 'od' ? 'or' : lang, turns }
}
