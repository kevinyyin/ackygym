// Run: node src/savedMatch.check.js
import assert from 'node:assert/strict'
import { findSaved } from './savedMatch.js'

const set = { exerciseId: 1, weight: 100, reps: 8 }
const row = (id, values = {}) => ({ id, exercise_id: 1, weight: 100, reps: 8, ...values })
const ids = (...args) => findSaved(...args)?.map((r) => r.id) ?? null

assert.deepEqual(ids([set], 5, [row(4), row(6)], new Set()), [6], 'finds the row that landed')
assert.equal(ids([set], 5, [row(4), row(5)], new Set()), null, 'an identical earlier set is not it')
assert.equal(ids([set], 5, [row(6)], new Set([6])), null, 'nor is one logged on purpose since')
assert.deepEqual(ids([set], 5, [row(6), row(7)], new Set([6])), [7])
for (const other of [{ reps: 7 }, { weight: 102.5 }, { exercise_id: 2 }]) {
  assert.equal(ids([set], 5, [row(6, other)], new Set()), null, 'a different set is not it')
}
assert.deepEqual(ids([set, set], 5, [row(6), row(7)], new Set()), [6, 7], 'each set needs its own row')
assert.equal(ids([set, set], 5, [row(6)], new Set()), null)

console.log('savedMatch: ok')
