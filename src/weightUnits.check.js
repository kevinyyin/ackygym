// Run: node src/weightUnits.check.js
import assert from 'node:assert/strict'
import { convertWeightInput, formatSet, toDisplayWeight, typedWeightToKg } from './weightUnits.js'
import { isValidSet } from './validation.js'

// Logging the prefilled weight again must save exactly the stored kg.
for (const unit of ['kg', 'lb']) {
  for (const kg of [11.25, 60, 13.61, 0]) {
    assert.equal(typedWeightToKg(String(toDisplayWeight(kg, unit)), unit, kg), kg, `${kg} kg shown in ${unit}`)
  }
}
assert.equal(typedWeightToKg('62.5', 'kg', 60), 62.5, 'a changed weight is saved as typed')
assert.equal(typedWeightToKg('62.5', 'kg', null), 62.5, 'no previous set')

// Flipping the unit mid-form keeps it exact too, there and back.
const flipped = convertWeightInput('11.3', 'kg', 'lb', 11.25)
assert.equal(typedWeightToKg(flipped, 'lb', 11.25), 11.25)
assert.equal(convertWeightInput(flipped, 'lb', 'kg', 11.25), '11.3')
assert.equal(convertWeightInput('100', 'kg', 'lb'), '220.5')
assert.equal(convertWeightInput('', 'kg', 'lb'), '')

assert.equal(formatSet({ weight: 60, reps: 8 }, 'kg'), '60 kg × 8')
assert.equal(formatSet({ weight: 0, reps: 10 }, 'lb'), 'Bodyweight × 10')

assert.equal(isValidSet({ weight: '', reps: '8' }), false, 'a blank weight is not 0 kg')
assert.equal(isValidSet({ weight: '0', reps: '8' }), true, 'a typed 0 is bodyweight')
assert.equal(isValidSet({ weight: '60', reps: '8.5' }), false, 'reps are whole')
assert.equal(isValidSet({ weight: '60', reps: '' }), false)

console.log('weightUnits: ok')
