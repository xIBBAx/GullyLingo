// Prism's choice, scale and binary heads return independent measurements.
// Missing measurements stay absent. Confidence describes the chosen intent,
// never pronunciation, fluency, or whether a real listener will understand.
export function readPrism(answers, targetIntent) {
  const intent = answers?.intent
  const topIntent = intent?.choice
  if (typeof topIntent !== 'string' || !topIntent.trim()) return null

  const probability = n => Number.isFinite(n) && n >= 0 && n <= 1
    ? Number(n.toFixed(3)) : undefined
  const confidence = probability(intent.confidence)
  const score = answers.politeness?.score
  const hasPoliteness = Number.isFinite(score) && score >= 0 && score <= 4
  const matched = topIntent === targetIntent
  return {
    topIntent,
    targetIntent,
    matched,
    confidence,
    probabilities: intent.probabilities || {},
    politenessScore: hasPoliteness ? Number((score + 1).toFixed(1)) : undefined,
    politenessLabel: hasPoliteness ? answers.politeness.legend?.[String(Math.round(score))] : undefined,
    understoodProb: probability(answers.understood?.noul),
    needsRepair: !matched || confidence == null || confidence < 0.72
  }
}
