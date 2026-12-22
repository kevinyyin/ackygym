// Run: node src/plateCalculator.check.js
import assert from 'node:assert/strict'
import { calculatePlates, STANDARD_SETUP } from './plateCalculator.js'

const kg = (target, bar = 20) => calculatePlates(target, bar, STANDARD_SETUP.kg.plates)
const lb = (target, bar = 45) => calculatePlates(target, bar, STANDARD_SETUP.lb.plates)

assert.deepEqual(kg(100), { platesPerSide: [25, 15], achievedWeight: 100, exact: true })
assert.deepEqual(kg(62), { platesPerSide: [20, 1.25], achievedWeight: 62.5, exact: false }, 'nearest can be above')
assert.deepEqual(kg(61), { platesPerSide: [20], achievedWeight: 60, exact: false }, 'or below')
assert.deepEqual(kg(20), { platesPerSide: [], achievedWeight: 20, exact: true }, 'just the bar')
assert.deepEqual(kg(15).platesPerSide, [], 'lighter than the bar')
assert.deepEqual(lb(135), { platesPerSide: [45], achievedWeight: 135, exact: true })
assert.equal(lb(132.3).achievedWeight, 130)

for (const { bar, plates } of Object.values(STANDARD_SETUP)) {
  assert.ok(plates.every((p) => Number.isInteger(p / Math.min(...plates))), 'the smallest plate divides the rest')
  for (let target = bar; target < 300; target += 0.5) {
    const { platesPerSide, achievedWeight } = calculatePlates(target, bar, plates)
    assert.equal(bar + 2 * platesPerSide.reduce((sum, p) => sum + p, 0), achievedWeight)
    assert.ok(Math.abs(achievedWeight - target) <= Math.min(...plates), `${target} is within half a step`)
  }
}

console.log('plateCalculator: ok')
