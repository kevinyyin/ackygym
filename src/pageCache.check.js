// Run: node src/pageCache.check.js
import assert from 'node:assert/strict'
import { cacheDelete, cacheRead, cacheWrite, clearPageCache } from './pageCache.js'

assert.equal(cacheRead('a', 'fallback'), 'fallback')
cacheWrite('a', [1, 2])
assert.deepEqual(cacheRead('a', 'fallback'), [1, 2])
cacheWrite('a', [])
assert.deepEqual(cacheRead('a', 'fallback'), [], 'empty results are still a hit')
cacheWrite('b', 1)
cacheDelete('a')
assert.equal(cacheRead('a', 'fallback'), 'fallback')
assert.equal(cacheRead('b', 'fallback'), 1, 'only that key goes')
cacheWrite('a', [1])
clearPageCache()
assert.equal(cacheRead('a', 'fallback'), 'fallback')

console.log('pageCache: ok')
