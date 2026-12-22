import assert from 'node:assert/strict'
import { fetchAll } from './fetchAll.js'

function table(count, failAt = Infinity) {
  const rows = Array.from({ length: count }, (_, id) => ({ id }))
  const calls = []
  const build = () => ({
    order: () => ({
      range: async (from, to) => {
        calls.push(from)
        return from >= failAt ? { data: null, error: { message: 'boom' } } : { data: rows.slice(from, to + 1), error: null }
      },
    }),
  })
  return { build, calls }
}

for (const [count, requests] of [[0, 1], [999, 1], [1000, 2], [2500, 3]]) {
  const { build, calls } = table(count)
  const { data, error } = await fetchAll(build)
  assert.equal(error, null)
  assert.deepEqual(data.map((r) => r.id), Array.from({ length: count }, (_, i) => i))
  assert.equal(calls.length, requests)
}

// A failed later page is an error, never a silently short list.
const failed = await fetchAll(table(2500, 1000).build)
assert.equal(failed.data, null)
assert.equal(failed.error.message, 'boom')

console.log('fetchAll checks passed')
