// Every film there is, in one list. The lens, the tests and the packaging read it,
// so none of them can ask for a film that does not exist.
export const MOODS = {
  chai: ['idle', 'listening'], auto: ['idle', 'listening', 'wrong'], pharmacy: ['idle'], lab: ['idle'], pocket: ['idle']
}
/** A phone gets its own film, and a large sharp screen gets a larger one. */
export const FILM_SIZES = ['mobile', 'desktop', 'desktop-1440']
export const filmFile = (scene, mood, size) => `scenes/${scene}/film-${mood}-${size}.mp4`
