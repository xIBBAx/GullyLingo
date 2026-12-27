// Compare two lengths in whole PCM frames. Zero inside means no eligible run.
// The guard limits what can count inside a prompt. It never changes the splice.
function interior(row, guard) {
  if (guard !== 20 && guard !== 50) throw Error('Use 20 or 50 active windows')
  const inside = guard === 20 ? row.inside20 : row.inside50
  if (!Number.isSafeInteger(inside) || inside < 0 ||
      !Number.isSafeInteger(row.junction) || row.junction < 0) throw Error('Invalid zero run')
  return inside
}

export function classifyCutoff(row, frames, guard = 20) {
  if (!Number.isSafeInteger(frames) || frames < 1) throw Error('Use a positive whole frame count')
  const inside = interior(row, guard) >= frames
  const junction = row.junction >= frames
  return { inside, junction, separates: !inside && junction }
}

// Count each pair once, at the first of its two candidate pauses that
// qualifies. The handoff can also qualify when the timer already fired early.
export function timerOutcomes(rows, ms) {
  if (!Number.isSafeInteger(ms) || ms <= 0) throw Error('Use whole milliseconds')
  const frames = Math.round(ms * 22050 / 1000)
  const counts = { early: 0, atTurn: 0, neither: 0 }
  for (const row of rows) {
    const result = classifyCutoff(row, frames)
    counts[result.inside ? 'early' : result.junction ? 'atTurn' : 'neither']++
  }
  return counts
}

// Each pair can qualify only on (inside, junction]. Between adjacent run
// lengths the set of qualifying pairs stays constant. Keep all ties, including
// disjoint ranges too narrow to find with a slider in whole milliseconds.
export function cutoffCeiling(rows, guard = 20) {
  const runs = rows.map(row => [interior(row, guard), row.junction])
  const possible = runs.filter(([inside, junction]) => inside < junction)
  const edges = [...new Set(possible.flat())].sort((a, b) => a - b)
  let maxSeparated = 0
  let ranges = []
  for (let i = 1; i < edges.length; i++) {
    const lo = edges[i - 1] + 1, hi = edges[i]
    const count = possible.filter(([inside, junction]) => inside < hi && hi <= junction).length
    if (count < maxSeparated) continue
    if (count > maxSeparated) {
      maxSeparated = count
      ranges = []
    }
    const previous = ranges.at(-1)
    if (previous && previous[1] === lo - 1) previous[1] = hi
    else ranges.push([lo, hi])
  }
  return {
    pairs: runs.length, noInnerRun: runs.filter(([inside]) => inside === 0).length,
    inseparable: runs.length - possible.length, maxSeparated, ranges
  }
}
