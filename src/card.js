import { lesson as defaultLesson } from './lesson.js'
import { getScene } from './scenes.js'

function drawInkStamp(ctx, label, cx, cy, color = '#AF3B18') {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-0.075)
  ctx.font = '700 13px "Atkinson Hyperlegible Next", Figtree, sans-serif'
  const w = Math.max(122, ctx.measureText(label).width + 26)
  const h = 34
  ctx.fillStyle = 'rgba(175, 59, 24, 0.06)'
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.strokeStyle = color
  ctx.lineWidth = 2.2
  ctx.strokeRect(-w / 2, -h / 2, w, h)
  ctx.lineWidth = 1
  ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8)
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 0, 1)
  ctx.restore()
}

export function makeCard(scene, lesson = defaultLesson, name = 'Hindi', sceneId = 'chai', badgeText = '') {
  const meta = getScene(sceneId)
  const card = document.createElement('canvas')
  card.width = 1200
  card.height = 630
  const ctx = card.getContext('2d')

  // Warm cotton editorial right column + left 630x630 diorama
  ctx.fillStyle = '#FAF5EA'
  ctx.fillRect(0, 0, 1200, 630)

  if (scene?.paintCard) scene.paintCard(ctx)
  else {
    ctx.fillStyle = '#143A33'
    ctx.fillRect(0, 0, 630, 630)
    ctx.fillStyle = '#FAF5EA'
    ctx.font = '700 36px Newsreader, Georgia, serif'
    ctx.fillText(`My ${meta.city} phrasebook`, 44, 110, 535)
    lesson.forEach((r, i) => ctx.fillText(r.model, 44, 221 + i * 119, 535))
  }

  // Sepia vertical spine & inset editorial frame rules
  ctx.strokeStyle = 'rgba(58, 42, 28, 0.22)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(630, 0); ctx.lineTo(630, 630)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(58, 42, 28, 0.16)'
  ctx.lineWidth = 1
  ctx.strokeRect(654, 24, 522, 582)

  function write(text, x, y, size = 24, { bold = false, italic = false, color = '#143A33', serif = false, maxW = 474 } = {}) {
    ctx.fillStyle = color
    const family = serif
      ? 'Newsreader, Georgia, serif'
      : '"Atkinson Hyperlegible Next", Figtree, "Nirmala UI", sans-serif'
    ctx.font = `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${size}px ${family}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(text, x, y, maxW)
  }

  // Masthead + rotated ink stamp
  write('GullyLingo', 678, 86, 54, { bold: true, serif: true })
  write(`${meta.city.toUpperCase()}  ·  ${name.toUpperCase()} ${meta.cardSubtitle.toUpperCase()}`, 678, 116, 13, { bold: true, color: '#AF3B18' })
  const stampMap = { chai: 'SERVED · ₹10', auto: 'METER ON · ₹30', pharmacy: 'DOSAGE CHECKED' }
  drawInkStamp(ctx, stampMap[sceneId] || 'SERVED · ✓', 1088, 72, '#245C44')

  // Top hairline rule
  ctx.strokeStyle = 'rgba(58, 42, 28, 0.18)'
  ctx.beginPath(); ctx.moveTo(678, 134); ctx.lineTo(1152, 134); ctx.stroke()

  // Three letterpress phrase rows separated by subtle sepia rules
  for (const [i, row] of lesson.entries()) {
    const baseY = 180 + i * 114
    write(`0${i + 1}`, 678, baseY, 14, { bold: true, color: '#AF3B18' })
    write(row.phonetic, 710, baseY, 26, { bold: true, serif: true, maxW: 442 })
    write(row.model, 710, baseY + 32, 20, { color: '#143A33', maxW: 442 })
    write(meta.englishMeaning[i] || row.goal, 710, baseY + 58, 17, { italic: true, serif: true, color: '#2B4C45', maxW: 442 })
    if (i < 2) {
      ctx.strokeStyle = 'rgba(58, 42, 28, 0.12)'
      ctx.beginPath(); ctx.moveTo(678, baseY + 76); ctx.lineTo(1152, baseY + 76); ctx.stroke()
    }
  }

  // Bottom editorial badge & colophon
  ctx.strokeStyle = 'rgba(58, 42, 28, 0.18)'
  ctx.beginPath(); ctx.moveTo(678, 514); ctx.lineTo(1152, 514); ctx.stroke()
  if (badgeText) {
    ctx.fillStyle = '#EBE0CB'
    ctx.fillRect(678, 526, 474, 30)
    write(badgeText, 690, 546, 15, { bold: true, color: '#143A33', maxW: 450 })
  }
  write('By Ibrahim Sultan  ·  xibbax.github.io/GullyLingo', 678, 586, 17, { bold: true, color: '#AF3B18' })
  return card
}
