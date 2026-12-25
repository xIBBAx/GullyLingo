// Bespoke tactile Indian editorial SVG scenes for Bengaluru Auto Stand and Neighborhood Medicals,
// plus canvas painting for 1-click Shareable Result Cards across all 3 scenes.

function svgEl(tag, attrs = {}, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  if (text !== undefined) el.textContent = text
  return el
}

export function createEditorialScene(host, sceneId) {
  let currentStep = 0
  let talking = false
  let wrongTimer = null

  const wrap = document.createElement('div')
  wrap.className = 'editorial-stage stage-' + sceneId
  wrap.setAttribute('aria-hidden', 'true')

  const svg = svgEl('svg', { viewBox: '0 0 800 580', preserveAspectRatio: 'xMidYMid meet', class: 'scene-svg' })
  wrap.append(svg)
  host.replaceChildren(wrap)

  const stateBadge = document.createElement('div')
  stateBadge.className = 'scene-reaction'
  stateBadge.hidden = true
  wrap.append(stateBadge)

  function drawAuto() {
    svg.replaceChildren()
    // Warm Bengaluru morning sky & sunlight
    svg.append(
      svgEl('rect', { x: 0, y: 0, width: 800, height: 560, fill: '#F7E7C4' }),
      svgEl('circle', { cx: 655, cy: 108, r: 54, fill: '#F3B85C', opacity: 0.72 }),
      // Distant Indiranagar metro viaduct + trees
      svgEl('rect', { x: 0, y: 248, width: 800, height: 22, fill: '#C7B89B' }),
      svgEl('rect', { x: 88, y: 270, width: 26, height: 112, fill: '#B6A587' }),
      svgEl('rect', { x: 355, y: 270, width: 26, height: 112, fill: '#B6A587' }),
      svgEl('rect', { x: 642, y: 270, width: 26, height: 112, fill: '#B6A587' }),
      // Rain trees foliage (gulmohar / Bengaluru canopy)
      svgEl('ellipse', { cx: 112, cy: 230, rx: 110, ry: 58, fill: '#356B52' }),
      svgEl('ellipse', { cx: 690, cy: 215, rx: 120, ry: 62, fill: '#2B5B46' }),
      svgEl('ellipse', { cx: 215, cy: 245, rx: 72, ry: 44, fill: '#4A8261' }),
      // Road & kerb
      svgEl('rect', { x: 0, y: 378, width: 800, height: 182, fill: '#394745' }),
      svgEl('rect', { x: 0, y: 368, width: 800, height: 14, fill: '#E5CFA5' }),
      svgEl('rect', { x: 60, y: 454, width: 110, height: 10, rx: 4, fill: '#FBF4E4', opacity: 0.55 }),
      svgEl('rect', { x: 260, y: 454, width: 110, height: 10, rx: 4, fill: '#FBF4E4', opacity: 0.55 }),
      svgEl('rect', { x: 480, y: 454, width: 110, height: 10, rx: 4, fill: '#FBF4E4', opacity: 0.55 }),
      svgEl('rect', { x: 680, y: 454, width: 90, height: 10, rx: 4, fill: '#FBF4E4', opacity: 0.55 })
    )

    // Indiranagar 100 Feet Road signboard (safe inner margin)
    const sign = svgEl('g', { transform: 'translate(38, 128)' })
    sign.append(
      svgEl('rect', { x: 18, y: 74, width: 8, height: 170, fill: '#123D36' }),
      svgEl('rect', { x: 182, y: 74, width: 8, height: 170, fill: '#123D36' }),
      svgEl('rect', { x: 0, y: 0, width: 208, height: 78, rx: 6, fill: '#146256', stroke: '#FBF4E4', 'stroke-width': 3 }),
      svgEl('text', { x: 104, y: 31, 'text-anchor': 'middle', fill: '#FBF4E4', 'font-size': 15, 'font-weight': 700, 'font-family': 'sans-serif' }, 'INDIRANAGAR'),
      svgEl('text', { x: 104, y: 54, 'text-anchor': 'middle', fill: '#F7D27A', 'font-size': 12.5, 'font-weight': 700, 'font-family': 'sans-serif' }, '100 FEET ROAD · METRO')
    )
    svg.append(sign)

    // Auto-rickshaw (iconic Bengaluru green & yellow)
    const autoShift = currentStep >= 3 ? 28 : 0
    const auto = svgEl('g', { class: 'auto-rig', transform: `translate(${190 + autoShift}, 182)` })
    auto.append(
      // Shadow
      svgEl('ellipse', { cx: 196, cy: 256, rx: 178, ry: 22, fill: '#192220', opacity: 0.35 }),
      // Rear & front wheels
      svgEl('circle', { cx: 92, cy: 240, r: 36, fill: '#1A2422' }),
      svgEl('circle', { cx: 92, cy: 240, r: 16, fill: '#D9C9A8' }),
      svgEl('circle', { cx: 318, cy: 240, r: 36, fill: '#1A2422' }),
      svgEl('circle', { cx: 318, cy: 240, r: 16, fill: '#D9C9A8' }),
      // Main lower green body
      svgEl('path', { d: 'M34 150 L328 150 Q366 150 374 188 L382 232 L28 232 L24 186 Q24 150 34 150 Z', fill: '#16684E' }),
      // Yellow upper stripe & canopy frame
      svgEl('path', { d: 'M36 122 L322 122 L338 158 L30 158 Z', fill: '#F0AE2C' }),
      // Canopy roof
      svgEl('path', { d: 'M32 42 Q178 16 322 46 L336 122 L28 122 Z', fill: '#F4BA3B' }),
      svgEl('path', { d: 'M34 42 Q178 18 320 46 L326 66 Q178 42 32 66 Z', fill: '#1A2422' }),
      // Windshield + passenger opening
      svgEl('rect', { x: 56, y: 66, width: 124, height: 84, rx: 8, fill: '#123D36', opacity: 0.85 }),
      svgEl('rect', { x: 196, y: 66, width: 112, height: 84, rx: 8, fill: '#E8F0EB', opacity: 0.65 }),
      // Driver silhouette (Ravi)
      svgEl('circle', { cx: 254, cy: 96, r: 17, fill: '#B6633B' }),
      svgEl('path', { d: 'M234 148 Q254 114 276 148 Z', fill: '#FBF4E4' }),
      svgEl('rect', { x: 248, y: 102, width: 12, height: talking ? 6 : 2, rx: 2, fill: '#4A1F16' }),
      // Headlight + KA-03 plate
      svgEl('circle', { cx: 374, cy: 192, r: 13, fill: '#FFF7D6', stroke: '#1A2422', 'stroke-width': 3 }),
      svgEl('rect', { x: 132, y: 186, width: 92, height: 26, rx: 4, fill: '#F6C647', stroke: '#1A2422', 'stroke-width': 2 }),
      svgEl('text', { x: 178, y: 204, 'text-anchor': 'middle', fill: '#1A2422', 'font-size': 13, 'font-weight': 700, 'font-family': 'monospace' }, 'KA 03 AF')
    )
    svg.append(auto)

    // Tactile Digital Auto Meter Box (top-right focal visual that updates every step!)
    const meterText = currentStep === 0 ? '₹150 FLAT?' : currentStep === 1 ? 'METER + ₹20?' : currentStep === 2 ? '₹30.00 ON' : '₹30.00 GO!'
    const meterSub = currentStep < 2 ? 'FLAG UP · NEGOTIATING' : 'FLAG DOWN · FAIR METER'
    const meterColor = currentStep < 2 ? '#AF3B18' : '#2D6A4F'
    const flagRot = currentStep < 2 ? 0 : 76

    const meter = svgEl('g', { transform: 'translate(500, 74)' })
    meter.append(
      svgEl('rect', { x: 0, y: 0, width: 214, height: 118, rx: 10, fill: '#1A2422', stroke: currentStep >= 2 ? '#8CE99A' : '#F0AE2C', 'stroke-width': 3 }),
      svgEl('rect', { x: 14, y: 14, width: 186, height: 54, rx: 5, fill: '#0D1714' }),
      svgEl('text', { class: 'meter-digits' + (currentStep >= 2 ? ' meter-on' : ''), x: 107, y: 49, 'text-anchor': 'middle', fill: currentStep < 2 ? '#F4A259' : '#8CE99A', 'font-size': 23, 'font-weight': 700, 'font-family': 'monospace' }, meterText),
      svgEl('rect', { x: 14, y: 78, width: 186, height: 26, rx: 4, fill: meterColor }),
      svgEl('text', { x: 107, y: 95, 'text-anchor': 'middle', fill: '#FBF4E4', 'font-size': 11, 'font-weight': 700, 'font-family': 'sans-serif' }, meterSub)
    )
    // Add red FOR HIRE flag cleanly to the right with smooth flag drop
    const flag = svgEl('g', { class: 'auto-flag', transform: `translate(728, 128) rotate(${flagRot})` })
    flag.append(
      svgEl('rect', { x: -3, y: -42, width: 6, height: 44, fill: '#C9C4B5' }),
      svgEl('rect', { x: -28, y: -62, width: 56, height: 22, rx: 3, fill: currentStep < 2 ? '#AF3B18' : '#2D6A4F' }),
      svgEl('text', { x: 0, y: -47, 'text-anchor': 'middle', fill: '#FFFDF7', 'font-size': 9.5, 'font-weight': 700, 'font-family': 'sans-serif' }, currentStep < 2 ? 'QUOTE' : 'METER')
    )
    svg.append(meter, flag)
  }

  function drawPharmacy() {
    svg.replaceChildren()
    // Warm sunlit neighborhood medical shop interior (positioned cleanly below location pill)
    svg.append(
      svgEl('rect', { x: 0, y: 0, width: 800, height: 580, fill: '#F4EDE0' }),
      svgEl('rect', { x: 40, y: 76, width: 720, height: 308, rx: 8, fill: '#E5EFE8', stroke: '#123D36', 'stroke-width': 3 }),
      svgEl('rect', { x: 40, y: 76, width: 720, height: 74, rx: 8, fill: '#123D36' }),
      svgEl('rect', { x: 70, y: 90, width: 46, height: 46, rx: 8, fill: '#2D6A4F' }),
      svgEl('rect', { x: 88, y: 98, width: 10, height: 30, rx: 2, fill: '#FBF4E4' }),
      svgEl('rect', { x: 78, y: 108, width: 30, height: 10, rx: 2, fill: '#FBF4E4' }),
      svgEl('text', { x: 136, y: 111, fill: '#FBF4E4', 'font-size': 22, 'font-weight': 700, 'font-family': 'serif' }, 'MEERA MEDICALS · CHEMIST'),
      svgEl('text', { x: 136, y: 134, fill: '#CBE2D4', 'font-size': 13, 'font-weight': 600, 'font-family': 'sans-serif' }, 'OPEN 8 AM – 11 PM · PRINTED GST BILLS')
    )

    // Medicine shelves (left & right)
    for (const sy of [198, 266, 334]) {
      svg.append(svgEl('rect', { x: 70, y: sy, width: 220, height: 8, fill: '#8B5A3C' }))
      svg.append(svgEl('rect', { x: 510, y: sy, width: 220, height: 8, fill: '#8B5A3C' }))
      const cols = ['#AF3B18', '#2D6A4F', '#D9822B', '#123D36', '#C97A16']
      for (let i = 0; i < 5; i++) {
        svg.append(svgEl('rect', { x: 82 + i * 40, y: sy - 34, width: 30, height: 34, rx: 3, fill: cols[i % cols.length], opacity: 0.85 }))
        svg.append(svgEl('rect', { x: 522 + i * 40, y: sy - 30, width: 28, height: 30, rx: 3, fill: cols[(i + 2) % cols.length], opacity: 0.85 }))
      }
    }

    // Pharmacist (Meera) behind the counter
    const meera = svgEl('g', { transform: 'translate(330, 148)' })
    meera.append(
      svgEl('ellipse', { cx: 70, cy: 70, rx: 40, ry: 44, fill: '#1D2927' }),
      svgEl('circle', { cx: 70, cy: 76, r: 30, fill: '#C27249' }),
      svgEl('circle', { cx: 59, cy: 72, r: 3.5, fill: '#1D2927' }),
      svgEl('circle', { cx: 81, cy: 72, r: 3.5, fill: '#1D2927' }),
      svgEl('circle', { cx: 70, cy: 64, r: 2.5, fill: '#AF3B18' }),
      svgEl('ellipse', { cx: 70, cy: 88, rx: 7, ry: talking ? 5 : 2, fill: '#63281C' }),
      // White lab coat over teal kurta
      svgEl('path', { d: 'M12 224 Q18 124 70 124 Q122 124 128 224 Z', fill: '#FFFDF7', stroke: '#123D36', 'stroke-width': 2 }),
      svgEl('path', { d: 'M52 124 L70 170 L88 124 Z', fill: '#146256' })
    )
    svg.append(meera)

    // Timber counter surface
    svg.append(
      svgEl('rect', { x: 0, y: 368, width: 800, height: 22, fill: '#8B5A3C' }),
      svgEl('rect', { x: 0, y: 390, width: 800, height: 170, fill: '#123D36' }),
      svgEl('rect', { x: 44, y: 410, width: 712, height: 120, rx: 8, fill: '#184A41' })
    )

    // Progressive step props on the counter!
    // Step 1+: Paracetamol blister strip slides onto counter
    if (currentStep >= 1) {
      const strip = svgEl('g', { transform: 'translate(132, 336)' })
      const stripInner = svgEl('g', { class: 'pharmacy-strip' })
      stripInner.append(
        svgEl('rect', { x: 0, y: 0, width: 146, height: 58, rx: 7, fill: '#DCE2DF', stroke: '#123D36', 'stroke-width': 2.5 }),
        svgEl('text', { x: 73, y: 18, 'text-anchor': 'middle', fill: '#123D36', 'font-size': 10, 'font-weight': 700, 'font-family': 'sans-serif' }, 'PARACETAMOL 500mg')
      )
      for (let i = 0; i < 5; i++) {
        stripInner.append(svgEl('circle', { cx: 22 + i * 25, cy: 38, r: 8, fill: '#FFFDF7', stroke: '#899A94', 'stroke-width': 1.5 }))
      }
      strip.append(stripInner)
      svg.append(strip)
    }

    // Step 2+: Dosage safety stamp badge ("2x AFTER FOOD")
    if (currentStep >= 2) {
      const dose = svgEl('g', { transform: 'translate(316, 426)' })
      const doseInner = svgEl('g', { class: 'pharmacy-dose' })
      doseInner.append(
        svgEl('rect', { x: 0, y: 0, width: 190, height: 84, rx: 6, fill: '#FAF5EA', stroke: '#245C44', 'stroke-width': 3 }),
        svgEl('rect', { x: 6, y: 6, width: 178, height: 72, rx: 3, fill: 'none', stroke: '#245C44', 'stroke-width': 1, 'stroke-dasharray': '4 3' }),
        svgEl('text', { x: 95, y: 31, 'text-anchor': 'middle', fill: '#245C44', 'font-size': 16, 'font-weight': 700, 'font-family': 'sans-serif' }, '✓ 2× AFTER FOOD'),
        svgEl('text', { x: 95, y: 54, 'text-anchor': 'middle', fill: '#143A33', 'font-size': 12, 'font-weight': 600, 'font-family': 'sans-serif' }, 'NEVER EMPTY STOMACH'),
        svgEl('text', { x: 95, y: 72, 'text-anchor': 'middle', fill: '#AF3B18', 'font-size': 11, 'font-weight': 700, 'font-family': 'sans-serif' }, 'DOSAGE CHECKED')
      )
      dose.append(doseInner)
      svg.append(dose)
    }

    // Step 3+: Printed Receipt Bill (₹32) sliding cleanly out of counter printer slot
    if (currentStep >= 3) {
      const slot = svgEl('rect', { x: 540, y: 322, width: 174, height: 8, rx: 3, fill: '#0A201C' })
      const bill = svgEl('g', { transform: 'translate(548, 326)' })
      const billInner = svgEl('g', { class: 'pharmacy-receipt' })
      billInner.append(
        svgEl('path', { d: 'M0 0 H158 V178 L150 186 L142 178 L134 186 L126 178 L118 186 L110 178 L102 186 L94 178 L86 186 L78 178 L70 186 L62 178 L54 186 L46 178 L38 186 L30 178 L22 186 L14 178 L6 186 L0 178 Z', fill: '#FDF9F0', stroke: '#143A33', 'stroke-width': 2 }),
        svgEl('text', { x: 79, y: 26, 'text-anchor': 'middle', fill: '#143A33', 'font-size': 13, 'font-weight': 700, 'font-family': 'monospace' }, 'MEERA MEDICALS'),
        svgEl('line', { x1: 14, y1: 38, x2: 144, y2: 38, stroke: '#143A33', 'stroke-dasharray': '4 3' }),
        svgEl('text', { x: 16, y: 64, fill: '#143A33', 'font-size': 12, 'font-family': 'monospace' }, 'PCM 500mg   ₹32'),
        svgEl('text', { x: 16, y: 88, fill: '#245C44', 'font-size': 11, 'font-weight': 700, 'font-family': 'monospace' }, 'DOSE: AFTER MEAL'),
        svgEl('line', { x1: 14, y1: 108, x2: 144, y2: 108, stroke: '#143A33', 'stroke-dasharray': '4 3' }),
        svgEl('text', { x: 79, y: 138, 'text-anchor': 'middle', fill: '#AF3B18', 'font-size': 20, 'font-weight': 700, 'font-family': 'monospace' }, 'TOTAL ₹32'),
        svgEl('text', { x: 79, y: 164, 'text-anchor': 'middle', fill: '#245C44', 'font-size': 12, 'font-weight': 700, 'font-family': 'sans-serif' }, 'GST BILL PAID ✓')
      )
      bill.append(billInner)
      svg.append(slot, bill)
    }
  }

  function render() {
    if (sceneId === 'auto') drawAuto()
    else drawPharmacy()
  }

  render()

  return {
    speak(active) {
      talking = active
      render()
    },
    setStep(n) {
      currentStep = n
      render()
    },
    flashWrong(msg) {
      clearTimeout(wrongTimer)
      stateBadge.textContent = msg
      stateBadge.hidden = false
      wrap.classList.add('shake')
      wrongTimer = setTimeout(() => {
        wrap.classList.remove('shake')
        stateBadge.hidden = true
      }, 2800)
    },
    paintCard(ctx) {
      // Paint clean editorial poster panel onto the left 630x630 half of the shareable card
      ctx.fillStyle = sceneId === 'auto' ? '#146256' : '#123D36'
      ctx.fillRect(0, 0, 630, 630)
      ctx.fillStyle = sceneId === 'auto' ? '#F4BA3B' : '#E5EFE8'
      ctx.fillRect(36, 36, 558, 558)
      ctx.fillStyle = '#123D36'
      ctx.font = '700 32px Newsreader, Georgia, serif'
      ctx.fillText(sceneId === 'auto' ? 'BENGALURU AUTO STAND' : 'MEERA MEDICALS', 66, 108, 498)
      ctx.fillStyle = '#AF3B18'
      ctx.font = '700 22px "Atkinson Hyperlegible Next", Figtree, sans-serif'
      ctx.fillText(sceneId === 'auto' ? 'Indiranagar · Meter Fare Secured' : 'Neighborhood Pharmacy · Dosage Verified', 66, 148, 498)
      // Decorative motif
      ctx.strokeStyle = '#123D36'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(66, 178)
      ctx.lineTo(564, 178)
      ctx.stroke()
      ctx.fillStyle = '#123D36'
      ctx.font = '700 74px monospace'
      ctx.fillText(sceneId === 'auto' ? '₹30 METER' : '2× MEAL', 66, 300, 498)
      ctx.font = '700 26px "Atkinson Hyperlegible Next", Figtree, sans-serif'
      ctx.fillStyle = '#2D6A4F'
      ctx.fillText(sceneId === 'auto' ? '✓ Flag down · Indiranagar Metro' : '✓ Paracetamol 500mg · ₹32 Bill', 66, 360, 498)
      ctx.fillStyle = '#123D36'
      ctx.font = '400 20px "Atkinson Hyperlegible Next", Figtree, sans-serif'
      ctx.fillText('10 Indian languages · Sarvam AI voice lab', 66, 540, 498)
    }
  }
}
