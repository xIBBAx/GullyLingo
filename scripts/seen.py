"""Look at a page the way a person does.

`unseen` reads the real pixels behind every line of text and every logo. A white
logo on white paper passes every other check. It does not pass this one.
`stacked` finds words lying on top of other words.
"""
import base64

# Every line of text in the window that is not covered by something solid.
FIND = """() => {
  const found = []
  const solid = e => {
    if (/^(IMG|VIDEO|CANVAS|PICTURE)$/.test(e.tagName)) return true
    const alpha = getComputedStyle(e).backgroundColor.match(/[\\d.]+/g)
    return Boolean(alpha) && (alpha.length < 4 || Number(alpha[3]) > .9)
  }
  const covered = (host, x, y) => {
    for (const e of document.elementsFromPoint(x, y)) {
      if (e === host || host.contains(e) || e.contains(host)) return false
      if (solid(e)) return true
    }
    return false
  }
  const add = (rect, host, name) => {
    const x = Math.max(0, Math.floor(rect.left)), y = Math.max(0, Math.floor(rect.top))
    const w = Math.min(innerWidth, Math.ceil(rect.right)) - x, h = Math.min(innerHeight, Math.ceil(rect.bottom)) - y
    if (w < 6 || h < 8 || rect.top < 0 || rect.bottom > innerHeight) return
    if (!host.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return
    for (let e = host; e; e = e.parentElement) {
      const style = getComputedStyle(e), size = e.getBoundingClientRect()
      // Faded out, or folded away for screen readers only.
      if (Number(style.opacity) < .35 || (style.overflow !== 'visible' && size.width < 3 && size.height < 3)) return
    }
    if (covered(host, x + w / 2, y + h / 2)) return
    const off = Boolean(host.closest(':disabled, [aria-disabled=true], [aria-hidden=true]'))
    if (!host.dataset.seen) host.dataset.seen = String(found.length + 1)
    found.push({ x, y, w, h, off, host: host.dataset.seen, name: name.trim().replace(/\\s+/g, ' ').slice(0, 42) })
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const node = walk.currentNode
    if (!/[\\p{L}\\p{N}]/u.test(node.data) || node.parentElement.closest('script, style, noscript, textarea, option')) continue
    const line = document.createRange(); line.selectNodeContents(node)
    for (const rect of line.getClientRects()) add(rect, node.parentElement, node.data)
  }
  for (const mark of document.querySelectorAll('.mark')) add(mark.getBoundingClientRect(), mark, 'the logo')
  return found
}"""

READ = """async ({ png, boxes, scale }) => {
  const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob())
  const pen = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })
  pen.drawImage(image, 0, 0)
  const light = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }
  return boxes.flatMap(({ name, x, y, w, h, off }) => {
    const { data } = pen.getImageData(x * scale, y * scale, w * scale, h * scale), seen = []
    for (let i = 0; i < data.length; i += 4) seen.push(.2126 * light(data[i]) + .7152 * light(data[i + 1]) + .0722 * light(data[i + 2]))
    seen.sort((a, b) => a - b)
    const ratio = (seen[Math.floor(seen.length * .995)] + .05) / (seen[Math.floor(seen.length * .005)] + .05)
    return ratio < (off ? 1.5 : 3) ? [`"${name}" at ${ratio.toFixed(1)} to 1`] : []
  })
}"""


def lines(page):
    return page.evaluate(FIND)


def unseen(page, reader, scale=1):
    """Names of everything in the window that is too close to its background to read."""
    boxes = lines(page)
    if not boxes:
        return []
    png = base64.b64encode(page.screenshot()).decode()
    return reader.evaluate(READ, {"png": png, "boxes": boxes, "scale": scale})


def stacked(page):
    """Pairs of lines that lie on each other. Only the middle of a line counts,
    because tall letters from two rows may meet without harm."""
    boxes, hits = lines(page), []
    for i, a in enumerate(boxes):
        for b in boxes[i + 1:]:
            if a["host"] == b["host"]:
                continue
            across = min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"])
            down = min(a["y"] + a["h"] * .8, b["y"] + b["h"] * .8) - max(a["y"] + a["h"] * .2, b["y"] + b["h"] * .2)
            if across > 3 and down > 1:
                hits.append(f'"{a["name"]}" on "{b["name"]}"')
    return hits
