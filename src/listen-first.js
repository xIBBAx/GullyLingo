// Use another turn by the same speaker. In the auto exchange the two fare
// offers form a useful contrast. Keep both positions stable until the next item.
export function contrastTurns({ scene, step }, random = Math.random) {
  if (!['auto', 'chai', 'pharmacy'].includes(scene) || ![0, 1, 2].includes(step)) {
    throw new RangeError('Choose a turn from a Pocket exchange.')
  }
  const other = scene === 'auto' && step < 2
    ? 1 - step
    : (step + 1 + (random() < 0.5 ? 0 : 1)) % 3
  return random() < 0.5 ? [step, other] : [other, step]
}

// A checked meaning and a self-reported reply answer different questions.
// A single item can need work on both. It should only be repeated once.
export function reviewRound(attempts) {
  let matched = 0
  let remembered = 0
  let skipped = 0
  const review = []
  for (const { item, meaning, again } of attempts) {
    if (meaning === 'matched') matched++
    if (meaning === 'skipped') skipped++
    if (!again) remembered++
    if (again || meaning === 'missed' || meaning === 'skipped') review.push(item)
  }
  return { matched, remembered, skipped, review }
}
