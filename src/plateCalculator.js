export const STANDARD_SETUP = {
  kg: { bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
  lb: { bar: 45, plates: [45, 35, 25, 10, 5, 2.5] },
}

// The plates for the loadable weight nearest the target, above or below it.
// `exact` is false when that isn't the target itself.
export function calculatePlates(targetWeight, barWeight, availablePlates) {
  const plates = [...availablePlates].sort((a, b) => b - a)
  // Every plate in a standard set is a multiple of the smallest, so each side can be any multiple of it.
  const step = plates.at(-1)
  const perSide = Math.max(0, Math.round((targetWeight - barWeight) / 2 / step) * step)

  let remaining = perSide
  const platesPerSide = []
  for (const plate of plates) {
    while (remaining >= plate) {
      platesPerSide.push(plate)
      remaining -= plate
    }
  }

  const achievedWeight = barWeight + perSide * 2
  return { platesPerSide, achievedWeight, exact: Math.abs(achievedWeight - targetWeight) < 0.001 }
}
