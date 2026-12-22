// Epley formula: a lifter's estimated one-rep max from a submaximal set.
export function estimatedOneRepMax(weight, reps) {
  if (!weight || !reps) return 0
  // A real single is the max itself; the formula would add 3%.
  if (reps === 1) return weight
  return Math.round(weight * (1 + reps / 30) * 10) / 10
}
