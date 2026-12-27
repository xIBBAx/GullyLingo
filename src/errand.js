// What your words have put in front of you so far. "done" counts completed turns.
const ERRANDS = {
  chai: [
    { object: 'glass', sugar: 2, words: 'One cutting chai' },
    { object: 'glass', sugar: 1, words: 'One cutting chai, less sugar' },
    { object: 'glass', sugar: 1, words: 'One cutting chai, less sugar', price: '₹10' }
  ],
  auto: [
    { object: 'meter', words: 'The meter is on. Ravi wants ₹20 more.' },
    { object: 'meter', words: 'Meter fare, nothing on top' },
    { object: 'meter', words: 'Meter fare, to the metro station' }
  ],
  pharmacy: [
    { object: 'strip', words: 'One strip of paracetamol' },
    { object: 'strip', words: 'You checked what Meera said' },
    { object: 'strip', words: 'One strip, with a bill', price: '₹32' }
  ]
}

export function errand(scene, done) {
  if (!Object.hasOwn(ERRANDS, scene)) throw RangeError('Unknown scene.')
  if (!Number.isInteger(done) || done < 0 || done > 3) throw RangeError('A lesson has three turns.')
  return done === 0 ? null : ERRANDS[scene][done - 1]
}
