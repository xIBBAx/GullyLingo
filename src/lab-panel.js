// A section only exists within its parent view. These aliases also restore
// links with an HTML fragment after React has mounted the lazy panel.
const sections = [
  ['lab', 'dubbing', '#dubComparison'],
  ['lab', 'diagnostics', '#diagnostics'],
  ['agent', 'city', '#cityPractice']
]

/** @returns {import('./types/gullylingo').LabPanelId | null} */
export function readLabPanel(url) {
  const scene = url.searchParams.get('scene')
  const panel = url.searchParams.get('panel')
  const row = sections.find(([parent, id, hash]) =>
    scene === parent && (panel ? panel === id : url.hash === hash))
  return /** @type {import('./types/gullylingo').LabPanelId | undefined} */ (row?.[1]) ?? null
}

export function setLabPanelLink(url, panel) {
  const scene = url.searchParams.get('scene')
  if (sections.some(([, , hash]) => hash === url.hash)) url.hash = ''
  if (sections.some(([parent, id]) => scene === parent && panel === id)) {
    url.searchParams.set('panel', panel)
  } else {
    url.searchParams.delete('panel')
  }
}
