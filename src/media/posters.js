// Every size of a street picture, in one place. The stage, the first-paint
// preload in index.html and the tests all read it, so they can't disagree
// and download the same picture twice.
export const POSTERS = {
  // The stage is 1.78 times as wide as the window is tall, or 63% of its width.
  desktop: { widths: [1344, 2688], sizes: 'max(63vw, 178vh)' },
  mobile: { widths: [780, 1170], sizes: '100vw' }
}

export const WORLDS = ['chai', 'auto', 'pharmacy', 'lab', 'pocket']

export function posterSet(world, form) {
  const { widths: [normal, sharp], sizes } = POSTERS[form]
  const base = `./scenes/${world}/poster-${form}`
  return { src: base + '.avif', srcSet: `${base}.avif ${normal}w, ${base}-2x.avif ${sharp}w`, sizes }
}

/** Fills the preload script in index.html, for the build and for its test. */
export function withPosterSets(html) {
  const sets = Object.fromEntries(WORLDS.map(world => [world, { desktop: posterSet(world, 'desktop'), mobile: posterSet(world, 'mobile') }]))
  return html.replace('__POSTER_SETS__', JSON.stringify(sets))
}
