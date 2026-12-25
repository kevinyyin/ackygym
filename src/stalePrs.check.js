// Run: node src/stalePrs.check.js
import assert from 'node:assert/strict'
import { clearStalePr, markPrsStale, stalePrs } from './stalePrs.js'

const kept = new Map()
globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) }

assert.deepEqual(stalePrs('ann'), [])
markPrsStale('ann', [1, 2])
markPrsStale('ann', [2, 3])
assert.deepEqual(stalePrs('ann'), [1, 2, 3], 'a second delete adds to the first')
assert.deepEqual(stalePrs('bob'), [], 'each user has their own')
clearStalePr('ann', 2)
assert.deepEqual(stalePrs('ann'), [1, 3], 'only the one that was redone goes')

for (const junk of ['{', 'null', '{"a":1}']) {
  kept.set('gym-tracker:stale-prs:ann', junk)
  assert.deepEqual(stalePrs('ann'), [], `${junk} is read as nothing to do`)
}

console.log('stalePrs: ok')
