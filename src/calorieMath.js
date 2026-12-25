import { readStored } from './storage.js'

export const ACTIVITY_LEVELS = [
  { value: 'sedentary', label: 'Sedentary', hint: 'little or no exercise', multiplier: 1.2 },
  { value: 'light', label: 'Light', hint: 'exercise 1-3 days/week', multiplier: 1.375 },
  { value: 'moderate', label: 'Moderate', hint: 'exercise 3-5 days/week', multiplier: 1.55 },
  { value: 'active', label: 'Active', hint: 'exercise 6-7 days/week', multiplier: 1.725 },
  { value: 'very_active', label: 'Very active', hint: 'hard exercise daily', multiplier: 1.9 },
]

const GOAL_ADJUSTMENT_KCAL = 500
// The lowest target shown for losing weight; less than this needs a doctor.
export const MIN_LOSE_KCAL = 1200

export function cmToIn(cm) {
  return cm / 2.54
}

export function inToCm(inches) {
  return inches * 2.54
}

// Mifflin-St Jeor equation.
function calculateBMR({ weightKg, heightCm, age, sex }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return sex === 'male' ? base + 5 : base - 161
}

export function getProfileStorageKey(userId) {
  return `gym-tracker:calorie-calc-profile:${userId}`
}

export function loadStoredProfile(userId) {
  try {
    const raw = readStored(getProfileStorageKey(userId))
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

// Null until the weight, height and age are all filled in.
export function targetsFromProfile({ height, heightUnit, age, ...choices }, weightKg) {
  const heightCm = heightUnit === 'cm' ? Number(height) : inToCm(Number(height))
  if (!(weightKg > 0 && heightCm > 0 && Number(age) > 0)) return null
  return calculateCalorieTargets({ weightKg, heightCm, age: Number(age), ...choices })
}

export function calculateCalorieTargets({ weightKg, heightCm, age, sex, activityLevel, goal }) {
  const bmr = calculateBMR({ weightKg, heightCm, age, sex })
  const activity = ACTIVITY_LEVELS.find((a) => a.value === activityLevel) ?? ACTIVITY_LEVELS[0]
  const maintenance = bmr * activity.multiplier
  const delta = goal === 'lose' ? -GOAL_ADJUSTMENT_KCAL : goal === 'gain' ? GOAL_ADJUSTMENT_KCAL : 0
  const target = Math.round(maintenance + delta)
  const heldAtMinimum = goal === 'lose' && target < MIN_LOSE_KCAL

  return {
    bmr: Math.round(bmr),
    maintenance: Math.round(maintenance),
    target: heldAtMinimum ? MIN_LOSE_KCAL : target,
    heldAtMinimum,
  }
}
