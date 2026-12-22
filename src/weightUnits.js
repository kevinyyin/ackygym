const KG_PER_LB = 0.45359237

export function convertWeight(value, fromUnit, toUnit) {
  if (fromUnit === toUnit) return value
  return toUnit === 'kg' ? value * KG_PER_LB : value / KG_PER_LB
}

export function roundWeight(value) {
  return Math.round(value * 10) / 10
}

export function toDisplayWeight(weightKg, unit) {
  return roundWeight(convertWeight(weightKg, 'kg', unit))
}

export function toStorageWeightKg(displayValue, unit) {
  return convertWeight(Number(displayValue), unit, 'kg')
}

// Kg to save for a weight field prefilled from a stored value. If the field
// still shows that value it's kept exactly: a trip through the rounded display
// unit would shift it slightly, enough to fake a PR.
export function typedWeightToKg(input, unit, storedKg) {
  return storedKg != null && input === String(toDisplayWeight(storedKg, unit)) ? storedKg : toStorageWeightKg(input, unit)
}

// A typed weight re-expressed after a unit flip; blank or non-numeric input
// is left as typed.
export function convertWeightInput(input, fromUnit, toUnit, storedKg) {
  if (input === '' || Number.isNaN(Number(input))) return input
  return String(toDisplayWeight(typedWeightToKg(input, fromUnit, storedKg), toUnit))
}

// "60 kg × 8", or "Bodyweight × 8" for a set logged at 0.
export function formatSet({ weight, reps }, unit) {
  return `${weight === 0 ? 'Bodyweight' : `${toDisplayWeight(weight, unit)} ${unit}`} × ${reps}`
}
