import { useSyncExternalStore } from 'react'
import { claimSaved, logSets } from './logSet'

// Sets logged but not confirmed by the server: still saving, or `failed` and
// waiting for Try again. Kept outside Home so they survive a tab switch (and
// midnight, which remounts it). In memory only.
// shortcut: closing the app loses these; keeping them needs a unique client id column on sets, see removeLateCopies.
let rows = []
const listeners = new Set()

function change(next) {
  rows = next
  listeners.forEach((listener) => listener())
}

const patch = (id, values) => change(rows.map((row) => (row.id === id ? { ...row, ...values } : row)))

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useUnsavedSets() {
  return useSyncExternalStore(subscribe, () => rows)
}

export function dropUnsaved(id) {
  change(rows.filter((row) => row.id !== id))
}

export function clearUnsavedSets() {
  change([])
}

const asSet = (row) => ({ exerciseId: row.exercise_id, weight: row.weight, reps: row.reps })

// row: the set in the shape Today shows, with a temporary string id. The same
// call saves it the first time and on Try again.
export async function saveSet(row) {
  const known = rows.find((r) => r.id === row.id)
  // Two quick taps on Try again: the first one already took it.
  if (known && !known.failed) return { error: null, repeated: true }
  if (known) patch(row.id, { failed: false })
  else change([...rows, row])

  const { error, logged, unsure } = await logSets(row.user_id, [asSet(row)], {
    date: row.workouts.date,
    unsure: row.unsure,
  }).catch((error) => ({ error, unsure: row.unsure }))
  if (error) {
    patch(row.id, { failed: true, unsure })
    return { error }
  }
  patch(row.id, { savedId: logged[0].id })
  return { error: null, id: logged[0].id, isPr: logged[0].isPr }
}

// Call with the user's rows fresh from the server: lets go of every set that is in them after all.
// True when one of them was showing "Not saved".
export function dropSaved(freshRows) {
  const failedBefore = rows.filter((row) => row.failed).length
  change(rows.filter((row) => !row.savedId && !(row.failed && row.unsure && claimSaved([asSet(row)], row.unsure, freshRows))))
  return rows.filter((row) => row.failed).length < failedBefore
}
