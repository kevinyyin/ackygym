export function isValidSet({ weight, reps }) {
  // Number('') is 0, so a blank weight has to be refused by name; 0 itself means bodyweight.
  return weight !== '' && Number(weight) >= 0 && Number.isInteger(Number(reps)) && Number(reps) >= 1
}

export function isPositiveNumber(value) {
  return Number(value) > 0
}
