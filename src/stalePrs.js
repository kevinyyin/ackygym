import { readStored, writeStored } from './storage.js'

// Exercises whose PR flags still have to be worked out again after an edit or
// delete. Kept on the phone: closing the app ends the Undo and sends the delete,
// but leaves no time to read the remaining sets and move the trophy.
const keyFor = (userId) => `gym-tracker:stale-prs:${userId}`

export function stalePrs(userId) {
  try {
    const ids = JSON.parse(readStored(keyFor(userId)))
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

export function markPrsStale(userId, exerciseIds) {
  writeStored(keyFor(userId), JSON.stringify([...new Set([...stalePrs(userId), ...exerciseIds])]))
}

export function clearStalePr(userId, exerciseId) {
  writeStored(keyFor(userId), JSON.stringify(stalePrs(userId).filter((id) => id !== exerciseId)))
}
