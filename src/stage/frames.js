import { LENS_SCENES } from './lens-scenes.js'

// How each drawing lies on the page. `size` is the height of the painting, where
// 1 is the height of the page. `point` is a place in the painting and `at` is
// where on the page that place lies. No two stops share a view, even where they
// share a painting, so scrolling always takes you somewhere.
const wide = {
  opening: { size: 1.06, point: [.735, .25], at: [.745, .31], word: [.045, .655, .60, .50] },
  signs: { size: 1.02, point: [.735, .25], at: [.775, .33], word: [.045, .585, .60, .365] },
  order: { size: 1.4, point: [.735, .25], at: [.755, .34], word: [.36, .60, .36, .36] },
  sight: { size: 1.04, point: [.5, .5], at: [.52, .52] },
  silence: { size: 1.3, point: [.717, .264], at: [.80, .45], word: [.05, .70, .36, .19] },
  meera: { size: 1.12, point: [.675, .375], at: [.73, .40] },
  say: { size: 1.5, point: [.675, .375], at: [.80, .42] },
  heard: { size: 1.12, point: [.65, .4], at: [.76, .42], word: [.49, .60, .47, .42] },
  station: { size: 1.12, point: [.64, .5], at: [.74, .54], word: [.47, .445, .50, .28] },
  credits: { size: 1.04, point: [.64, .5], at: [.80, .52] },
  thanks: { size: 1.06, point: [.735, .25], at: [.745, .31], word: [.045, .655, .45, .4] },
  chai: { size: 1.12, point: [.735, .25], at: [.745, .375] },
  auto: { size: 1.1, point: [.715, .235], at: [.80, .36] },
  pharmacy: { size: 1.14, point: [.675, .375], at: [.76, .40] },
  lab: { size: 1.08, point: [.65, .4], at: [.735, .42], word: [.47, .60, .47, .42] },
  pocket: { size: 1.10, point: [.64, .5], at: [.76, .54], word: [.492, .445, .478, .28] },
  bill: { size: 1.16, point: [.735, .25], at: [.795, .345], word: [.42, .80, .34, .30] },
  ride: { size: 1.1, point: [.715, .235], at: [.835, .36] },
  pause: { size: .92, point: [.65, .4], at: [.80, .56] },
  tools: { size: .74, point: [.65, .4], at: [.80, .36] }
}
/** Words and drawing lie side by side on a wide page, and one above the other on any other. */
export const isWide = () => matchMedia('(min-width: 64em) and (min-width: 821px)').matches
export const formNow = () => innerWidth <= 820 ? 'mobile' : 'desktop'
export const frameFor = stop => wide[stop]

// Who has to be seen in each painting, from the hair down to the hands, and where
// on a narrow page they stand from left to right. A phone's own film shows less of
// the street, so it has another shape.
const WHO = { chai: [.215, .80, .72], auto: [.06, .62, .66], pharmacy: [.255, .80, .66], lab: [.335, .80, .60], pocket: [.335, .84, .60] }
const PHONE = { chai: 1.25, auto: 1.25, pharmacy: 1.25 }
// Ravi stands further to the right while his voice runs up to him.
const OWN = { silence: { who: [.06, .46, .86], word: [.03, .5] }, order: { word: [.03, .5] }, heard: { word: [.03, .5] }, bill: { word: [.03, .5] } }

/**
 * On a narrow page the words lie above the drawing, under it, or both. This makes
 * the painting fit the paper that is left between them, so whoever is in it is
 * never covered by a word.
 * @param {string} stop
 * @param {string} scene
 * @param {{ width: number, height: number }} page
 * @param {readonly number[]} gap where the free paper begins and ends, in pixels from the top of the page
 */
export function frameInGap(stop, scene, page, [top, foot]) {
  const form = page.width <= 820 ? 'mobile' : 'desktop', own = OWN[stop] ?? {}, [hair, hands, x] = own.who ?? WHO[scene]
  const shape = form === 'mobile' && PHONE[scene] || 16 / 9, gap = Math.max(90, foot - top)
  const least = Math.max(page.width / shape * 1.04, page.height * .4), most = Math.max(least, Math.min(page.height * 1.05, page.width * 2.1 / shape))
  const size = Math.max(least, Math.min(most, gap * .97 / (hands - hair))), body = size * (hands - hair)
  // A word ends where the painting ends.
  const face = LENS_SCENES[scene][form].face[0], end = x + (1 - face) * size * shape / page.width - .035
  const [left, across] = own.word ?? [.035, Math.min(.885, end - .035)], tall = Math.min(page.height * .27, gap * .6)
  // A larger title keeps more paper under it, so the word hangs lower there.
  const hang = form === 'mobile' ? 18 : 48
  return {
    size: size / page.height, point: [face, hair], at: [x, (top + Math.max(gap * .03, (gap - body) / 2)) / page.height],
    // On a phone held sideways a word would only be a scrap of one.
    word: tall < 60 ? null : [left, (top + hang + tall) / page.height, across, tall / page.height]
  }
}
