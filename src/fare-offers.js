import { contrastTurns } from './listen-first.js'

export const meterReadings = Object.freeze([100, 110, 120, 130, 140, 150, 160])

// Start on either side of the ₹130 break-even reading. Neither the first
// position nor the type of offer should predict which ride costs less.
/** @returns {{steps: [0, 1] | [1, 0], meter: 120 | 140}} */
export function fareRound(random = Math.random) {
  function draw() {
    const value = random()
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new RangeError('Expected a random number from 0 up to but excluding 1.')
    }
    return value
  }
  const steps = /** @type {[0, 1] | [1, 0]} */ (contrastTurns({ scene: 'auto', step: 0 }, draw))
  return { steps, meter: draw() < 0.5 ? 120 : 140 }
}

/**
 * @param {readonly number[]} steps Auto lesson steps in playback order.
 * @param {number} meter
 * @returns {{totals: [number, number], winner: 'A' | 'B' | 'same', saving: number}}
 */
export function compareFares(steps, meter) {
  if (!Array.isArray(steps) || steps.length !== 2 ||
      !((steps[0] === 0 && steps[1] === 1) || (steps[0] === 1 && steps[1] === 0))) {
    throw new RangeError('Choose the two different fare offers.')
  }
  if (!meterReadings.includes(meter)) throw new RangeError('Choose a listed meter reading.')

  const flat = 150
  const withExtra = meter + 20
  const [a, b] = steps[0] === 0 ? [flat, withExtra] : [withExtra, flat]
  return { totals: [a, b], winner: a === b ? 'same' : a < b ? 'A' : 'B', saving: Math.abs(a - b) }
}
