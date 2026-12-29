// Every size of a finished drawing. Only a device that cannot draw downloads them.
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
