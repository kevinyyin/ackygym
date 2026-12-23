// Run: node src/calorieMath.check.js
import assert from 'node:assert/strict'
import { calculateCalorieTargets, MIN_LOSE_KCAL } from './calorieMath.js'

const small = { weightKg: 45, heightCm: 155, age: 60, sex: 'female', activityLevel: 'sedentary' }
const lose = calculateCalorieTargets({ ...small, goal: 'lose' })
assert.equal(lose.target, MIN_LOSE_KCAL, 'a loss target never goes below the minimum')
assert.equal(lose.heldAtMinimum, true)

const maintain = calculateCalorieTargets({ ...small, goal: 'maintain' })
assert.equal(maintain.target, maintain.maintenance, 'maintaining is never raised above what you burn')
assert.equal(maintain.heldAtMinimum, false)

const large = { weightKg: 90, heightCm: 185, age: 30, sex: 'male', activityLevel: 'moderate', goal: 'lose' }
const normal = calculateCalorieTargets(large)
assert.equal(normal.target, normal.maintenance - 500)
assert.equal(normal.heldAtMinimum, false)

console.log('calorieMath: ok')
