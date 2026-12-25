// localStorage can be full or blocked. The app has to carry on then: an error
// thrown from an effect would replace it with the error screen, and a login that
// can't be read back would lock you out. What couldn't be written is kept here
// until the app closes.
const unwritten = new Map()

export function readStored(key) {
  if (unwritten.has(key)) return unwritten.get(key)
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key, value) {
  try {
    localStorage.setItem(key, value)
    unwritten.delete(key)
  } catch {
    unwritten.set(key, value)
  }
}

export function removeStored(key) {
  unwritten.delete(key)
  try {
    localStorage.removeItem(key)
  } catch {
    // Blocked, so nothing was ever kept there.
  }
}
