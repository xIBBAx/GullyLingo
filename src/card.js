import { lesson as defaultLesson } from './lesson.js'
import { getScene } from './scenes.js'

export function makeCard(scene, lesson = defaultLesson, name = 'Hindi', sceneId = 'chai', badgeText = '') {
  const meta = getScene(sceneId)
  const card = document.createElement('canvas')
  card.width = 1200
  card.height = 630
  const ctx = card.getContext('2d')
  ctx.fillStyle = '#fbf4e4'
  ctx.fillRect(0, 0, 1200, 630)

  if (scene?.paintCard) scene.paintCard(ctx)
  else {
    ctx.fillStyle = '#123d36'
    ctx.fillRect(0, 0, 630, 630)
    ctx.fillStyle = '#fbf4e4'
    ctx.font = '700 36px Newsreader, Georgia, serif'
    ctx.fillText(`My ${meta.city} phrasebook`, 44, 110, 535)
    lesson.forEach((r, i) => ctx.fillText(r.model, 44, 221 + i * 119, 535))
  }

  function write(text, y, size = 25, bold = false, accent = false, serif = false) {
    ctx.fillStyle = accent ? '#af3b18' : '#123d36'
    const family = serif
      ? 'Newsreader, Georgia, serif'
      : '"Atkinson Hyperlegible Next", Figtree, "Nirmala UI", sans-serif'
    ctx.font = (bold ? '700 ' : '400 ') + size + 'px ' + family
    ctx.fillText(text, 672, y, 488)
  }

  write('GullyLingo', 82, 58, true, false, true)
  write(`${meta.city}  /  ${name} ${meta.cardSubtitle}`, 128, 24, true, true)

  for (const [i, row] of lesson.entries()) {
    write(row.phonetic, 206 + i * 116, 30, true)
    write(row.model, 240 + i * 116, 22, false, false)
    write(meta.englishMeaning[i] || row.goal, 270 + i * 116, 19, false, true)
  }

  if (badgeText) {
    ctx.fillStyle = '#efdfc4'
    ctx.fillRect(672, 526, 484, 34)
    write(badgeText, 550, 18, true, false)
  }
  write('GullyLingo by Ibrahim Sultan  ·  xibbax.github.io/GullyLingo', 598, 20, true, true)
  return card
}
