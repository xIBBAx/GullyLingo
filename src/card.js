import { lesson as defaultLesson } from './lesson.js'
import { getScene } from './scenes.js'
import { theme } from './theme.js'

export function makeCard(scene, lesson = defaultLesson, name = 'Hindi', sceneId = 'chai', badgeText = '') {
  const meta = getScene(sceneId)
  const card = document.createElement('canvas')
  card.width = 1200
  card.height = 630
  const ctx = card.getContext('2d')

  // The street on the left, the learner's page on the right
  ctx.fillStyle = theme.paper
  ctx.fillRect(0, 0, 1200, 630)

  if (scene?.paintCard) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, 630, 630)
    ctx.clip()
    scene.paintCard(ctx)
    ctx.restore()
  } else {
    ctx.fillStyle = theme.pen
    ctx.fillRect(0, 0, 630, 630)
    ctx.fillStyle = theme.paper
    ctx.font = '400 24px "Anek Title", "Anek", sans-serif'
    ctx.fillText(`My ${meta.city} phrasebook`, 44, 110, 535)
    lesson.forEach((r, i) => ctx.fillText(r.model, 44, 221 + i * 119, 535))
  }

  // Rule between the picture and the page
  ctx.strokeStyle = theme.wash
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(630, 0)
  ctx.lineTo(630, 630)
  ctx.stroke()

  function write(text, x, y, size = 18, { weight = 400, color = theme.ink, serif = false, maxW = 486 } = {}) {
    ctx.fillStyle = color
    const family = serif
      ? '"Anek Title", "Anek", sans-serif'
      : '"Anek", system-ui, sans-serif'
    ctx.font = `${weight} ${size}px ${family}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(text, x, y, maxW)
  }

  // Quiet top kicker + lightweight italic serif wordmark
  write(`${meta.city.toUpperCase()}  ·  ${name.toUpperCase()}`, 672, 62, 16, { weight: 400, color: theme.muted })
  write('GullyLingo', 672, 116, 48, { weight: 400, serif: true, color: theme.ink })

  // The learner's blue pen
  ctx.fillStyle = theme.pen
  ctx.fillRect(672, 132, 46, 2)
  ctx.fillStyle = theme.wash
  ctx.fillRect(726, 132, 430, 1)

  // Three horizontal-style editorial phrase rows
  for (const [i, row] of lesson.entries()) {
    const baseY = 182 + i * 112
    if (i === 0) {
      ctx.fillStyle = theme.wash
      ctx.fillRect(672, baseY - 26, 484, 96)
      ctx.fillStyle = theme.pen
      ctx.fillRect(672, baseY - 26, 3, 96)
    }
    write(`0${i + 1}`, 688, baseY + 2, 16, { weight: 400, color: theme.muted })
    write(row.phonetic, 722, baseY + 4, 24, { weight: 400, serif: true, color: theme.ink, maxW: 422 })
    write(row.model, 722, baseY + 34, 18, { weight: 400, color: theme.pen, maxW: 422 })
    write(meta.englishMeaning[i] || row.goal, 722, baseY + 58, 16, { weight: 400, color: theme.muted, maxW: 422 })

    if (i > 0 && i < 2) {
      ctx.strokeStyle = theme.wash
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(672, baseY + 74)
      ctx.lineTo(1156, baseY + 74)
      ctx.stroke()
    }
  }

  // Bottom hairline + understated architectural footer
  ctx.strokeStyle = theme.wash
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(672, 524)
  ctx.lineTo(1156, 524)
  ctx.stroke()

  if (badgeText) {
    write(badgeText, 672, 554, 16, { weight: 400, color: theme.pen, maxW: 484 })
  }
  write('By Ibrahim Sultan  ·  xibbax.github.io/GullyLingo', 672, 588, 16, { weight: 400, serif: true, color: theme.muted, maxW: 484 })
  return card
}
