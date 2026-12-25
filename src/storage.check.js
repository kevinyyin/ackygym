// Run: node src/storage.check.js
import assert from 'node:assert/strict'
import { readStored, removeStored, writeStored } from './storage.js'

const kept = new Map([['login', 'old']])
const refuse = () => {
  throw new Error('QuotaExceededError')
}
const working = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => void kept.set(key, value),
  removeItem: (key) => void kept.delete(key),
}
const setStorage = (value) => Object.defineProperty(globalThis, 'localStorage', { value, configurable: true })

setStorage(working)
writeStored('theme', 'light')
assert.equal(readStored('theme'), 'light')
assert.equal(readStored('missing'), null)

setStorage({ ...working, setItem: refuse })
assert.equal(readStored('login'), 'old', 'full storage can still be read')
writeStored('login', 'new')
assert.equal(readStored('login'), 'new', 'a renewed login is used, not the old one still stored')
removeStored('login')
assert.equal(readStored('login'), null, 'signing out clears both')

writeStored('theme', 'dark')
setStorage(working)
writeStored('theme', 'light')
assert.equal(kept.get('theme'), 'light', 'written again once there is room')
assert.equal(readStored('theme'), 'light')

setStorage({ getItem: refuse, setItem: refuse, removeItem: refuse })
assert.equal(readStored('theme'), null, 'blocked storage reads as empty')
writeStored('theme', 'dark')
assert.equal(readStored('theme'), 'dark')
removeStored('theme')
assert.equal(readStored('theme'), null)

console.log('storage: ok')
