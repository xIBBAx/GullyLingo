// The study stores Prism estimates to three decimals. Sum integer thousandths,
// then convert the mean to percentage points and round once to hundredths.
const points = (sum, count) =>
  Math.sign(sum) * Math.round(Math.abs(sum) * 10 / count) / 100 || 0
const valid = value => Number.isFinite(value) && value >= 0 && value <= 1

/** Signed percentage-point gap. Use the same precision on screen and in exports. */
export function formatPoints(value) {
  if (!Number.isFinite(value)) return 'Unavailable'
  const digits = Math.abs(value).toFixed(2)
  return digits === '0.00' ? digits : (value < 0 ? '−' : '+') + digits
}

/**
 * Compare one synthetic pair per language for one recognizer. Scores are on
 * the 0–100 scale. Gap = mixed minus native. Without = mean gap omitting this
 * language. Change = without minus full mean, computed before rounding.
 * The range reflects these particular prompts. Return null for incomplete data.
 * @param {object} study
 * @param {'saaras'|'dictate'} recognizer
 */
export function pairedStudy(study, recognizer) {
  if (recognizer !== 'saaras' && recognizer !== 'dictate') return null
  const pairs = study?.pairs
  if (!Array.isArray(pairs) || pairs.length < 2) return null
  const n = pairs.length
  if (study.summary && study.summary.languagesTested !== n) return null

  const seen = new Set()
  const labels = new Set()
  const samples = []
  let nativeSum = 0, mixedSum = 0
  for (const pair of pairs) {
    const { code, language } = pair ?? {}
    if (typeof code !== 'string' || !/^[a-z]{2,3}$/.test(code) || seen.has(code)) return null
    if (typeof language !== 'string' || !language.trim() || labels.has(language.trim().toLowerCase())) return null
    seen.add(code)
    labels.add(language.trim().toLowerCase())
    const a = pair.native?.[recognizer]?.understood
    const b = pair.codemix?.[recognizer]?.understood
    if (!valid(a) || !valid(b)) return null
    const native = Math.round(a * 1000), mixed = Math.round(b * 1000)
    nativeSum += native
    mixedSum += mixed
    samples.push({ code, language, native, mixed })
  }

  const total = mixedSum - nativeSum
  samples.sort((a, b) => a.code.localeCompare(b.code, 'en'))
  const rows = samples.map(({ code, language, native, mixed }) => {
    const gap = mixed - native
    return {
      code, language, native: native / 10, mixed: mixed / 10, gap: gap / 10,
      without: points(total - gap, n - 1),
      change: points(total - n * gap, n * (n - 1))
    }
  })
  // Removing the largest gap gives the smallest mean. Break ties by code.
  const low = rows.reduce((a, b) => b.gap > a.gap ? b : a)
  const high = rows.reduce((a, b) => b.gap < a.gap ? b : a)
  return { n, rows, mean: points(total, n), low, high,
    nativeMean: points(nativeSum, n), mixedMean: points(mixedSum, n) }
}
