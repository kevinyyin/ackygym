// Run: node src/timeLimit.check.js
import assert from 'node:assert/strict'
import { withTimeLimit } from './timeLimit.js'

assert.deepEqual(await withTimeLimit(async () => ({ data: 1, error: null }), 50), { data: 1, error: null })

let signal
const { data, error } = await withTimeLimit((s) => {
  signal = s
  return new Promise(() => {})
}, 10)
assert.equal(data, null)
assert.match(error.message, /too long/)
assert.equal(signal.aborted, true, 'the request itself is stopped too')

console.log('timeLimit: ok')
