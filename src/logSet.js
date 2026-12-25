import { supabase } from './supabaseClient'
import { getTodayDateString } from './dateUtils'
import { prTracker } from './pr'
import { fetchAll } from './fetchAll'
import { findSaved } from './savedMatch'
import { withTimeLimit } from './timeLimit'
import { clearStalePr, markPrsStale, stalePrs } from './stalePrs'

// Calls run one at a time: the UI no longer waits on a save before allowing
// the next tap, and overlapping calls would each create today's workout or
// judge a PR against history missing the other's set.
let queue = Promise.resolve()

// Ids of rows known to be a set this app logged, so none is mistaken for another.
const claimed = new Set()
// Retried sets whose stopped first save could still land: { sets, afterId, left, until }.
let watched = []
const WATCH_MS = 5 * 60_000

// sets: [{ exerciseId, weight, reps }], logged in order to the workout of `date`.
// Resolves { error, logged: [{ id, isPr }], unsure } in the same order. `unsure`
// means they may have been saved all the same: pass it back in when retrying,
// and sets that turn out to be there aren't logged twice.
export function logSets(userId, sets, { date = getTodayDateString(), unsure }) {
  const result = queue.then(() => insertSets(userId, sets, date, unsure?.date === date ? unsure : undefined))
  queue = result.catch(() => {})
  return result
}

// Resolves once every set queued so far has saved (or failed).
export function setsSettled() {
  return queue
}

// Whether sets with an `unsure` save are among these freshly read rows after all.
export function claimSaved(sets, unsure, rows) {
  const found = findSaved(sets, unsure.afterId, rows, claimed)
  if (!found) return null
  found.forEach((row) => claimed.add(row.id))
  watchForCopies(sets, unsure.afterId, unsure.sent - 1)
  return found
}

function watchForCopies(sets, afterId, left) {
  if (left > 0) watched.push({ sets, afterId, left, until: Date.now() + WATCH_MS })
}

// A stopped save can still land after its retry went through. Deletes such a
// second copy found among freshly read rows; resolves the ids that are gone.
// shortcut: nothing in the database ties a retry to its first try, so a copy landing after the app closes stays; a unique client id column on sets would end this.
export async function removeLateCopies(userId, rows) {
  watched = watched.filter((watch) => watch.left > 0 && Date.now() < watch.until)
  const late = []
  for (const watch of watched) {
    for (let i = 0; i < watch.left; i++) {
      const found = findSaved(watch.sets, watch.afterId, rows, claimed)
      if (!found) break
      found.forEach((row) => claimed.add(row.id))
      late.push({ watch, ids: found.map((row) => row.id) })
    }
  }
  if (late.length === 0) return []

  const ids = late.flatMap((copy) => copy.ids)
  const { error } = await supabase.from('sets').delete().in('id', ids).eq('user_id', userId)
  if (error) {
    // Still there: leave them to be found again next time.
    ids.forEach((id) => claimed.delete(id))
    return []
  }
  late.forEach(({ watch }) => (watch.left -= 1))
  return ids
}

async function insertSets(userId, sets, date, unsure) {
  const exerciseIds = [...new Set(sets.map((set) => set.exerciseId))]

  // Independent lookups, run together: each sequential round trip was a
  // visible chunk of the wait on a phone connection.
  const [
    { data: existingWorkout, error: workoutSelectError },
    { data: priorSets, error: priorSetsError },
  ] = await Promise.all([
    withTimeLimit((signal) =>
      supabase.from('workouts').select('id').eq('user_id', userId).eq('date', date).abortSignal(signal).maybeSingle()
    ),
    withTimeLimit((signal) =>
      fetchAll(() =>
        supabase
          .from('sets')
          .select('id, exercise_id, weight, reps, is_pr')
          .eq('user_id', userId)
          .in('exercise_id', exerciseIds)
          .abortSignal(signal)
      )
    ),
  ])

  if (workoutSelectError) return { error: workoutSelectError, unsure }
  if (priorSetsError) return { error: priorSetsError, unsure }

  const alreadySaved = unsure && claimSaved(sets, unsure, priorSets)
  if (alreadySaved) return { error: null, logged: alreadySaved.map((row) => ({ id: row.id, isPr: row.is_pr })) }

  let workoutId = existingWorkout?.id

  if (!workoutId) {
    const { data: newWorkout, error: workoutInsertError } = await withTimeLimit((signal) =>
      supabase.from('workouts').insert({ user_id: userId, date }).select('id').abortSignal(signal).single()
    )

    if (workoutInsertError) return { error: workoutInsertError, unsure }
    workoutId = newWorkout.id
  }

  // Prior order doesn't matter: only whether each new set beats everything
  // before it. New sets are fed in order, so a batch judges later sets
  // against earlier ones too.
  const trackers = new Map()
  const trackerFor = (exerciseId) => {
    if (!trackers.has(exerciseId)) trackers.set(exerciseId, prTracker())
    return trackers.get(exerciseId)
  }
  for (const set of priorSets) trackerFor(set.exercise_id)(set.weight, set.reps)
  const rows = sets.map((set) => ({
    workout_id: workoutId,
    exercise_id: set.exerciseId,
    user_id: userId,
    weight: set.weight,
    reps: set.reps,
    is_pr: trackerFor(set.exerciseId)(set.weight, set.reps),
  }))

  // RETURNING comes back in insert order.
  const { data: inserted, error: setInsertError } = await withTimeLimit((signal) =>
    supabase.from('sets').insert(rows).select('id').abortSignal(signal)
  )
  // fetchAll returns rows by id, so the last one is the newest.
  const afterId = unsure?.afterId ?? priorSets.at(-1)?.id ?? 0
  const sent = unsure?.sent ?? 0
  if (setInsertError) return { error: setInsertError, unsure: { date, afterId, sent: sent + 1 } }

  inserted.forEach((row) => claimed.add(row.id))
  watchForCopies(sets, afterId, sent)
  return { error: null, logged: inserted.map((row, i) => ({ id: row.id, isPr: rows[i].is_pr })) }
}

// Chronological: workout date, then insert order within a day.
export function byDateThenId(a, b) {
  if (a.workouts.date !== b.workouts.date) return a.workouts.date < b.workouts.date ? -1 : 1
  return a.id - b.id
}

// Re-derives is_pr for every set of this user+exercise, in chronological
// order — needed after an edit or delete, since is_pr is only ever computed
// once at insert time above and would otherwise go stale (e.g. deleting the
// PR set should promote the next-highest one).
async function recomputeIsPr(userId, exerciseId) {
  const { data, error } = await fetchAll(() =>
    supabase
      .from('sets')
      .select('id, weight, reps, is_pr, workouts!inner(date)')
      .eq('user_id', userId)
      .eq('exercise_id', exerciseId)
  )

  if (error) return { error }

  // Sorted here: `.order(col, { foreignTable })` sorts only the embedded workout, not the sets.
  const sorted = [...data].sort(byDateThenId)

  const track = prTracker()
  const changed = sorted
    .map((set) => ({ id: set.id, was: set.is_pr, isPr: track(set.weight, set.reps) }))
    .filter((set) => set.was !== set.isPr)

  // Independent single-row updates, sent together rather than one round trip each.
  const results = await Promise.all(
    changed.map((set) => supabase.from('sets').update({ is_pr: set.isPr }).eq('id', set.id))
  )
  return { error: results.find((r) => r.error)?.error ?? null }
}

// Redoes the PR flags that edits and deletes left behind, including one cut
// short by closing the app. An exercise that fails stays on the list for the next time.
export async function recomputeStalePrs(userId) {
  const results = await Promise.all(
    stalePrs(userId).map(async (exerciseId) => {
      const { error } = await recomputeIsPr(userId, exerciseId)
      if (!error) clearStalePr(userId, exerciseId)
      return error
    })
  )
  return { error: results.find(Boolean) ?? null, count: results.length }
}

// For an edit or delete of sets: write, then hand the trophy to whichever set is
// best now. Marked before the write because closing the app can end this any time
// after it, and again once it has answered because reopening may have redone the
// flags while the write was still on its way.
export async function writeAndMovePrs(userId, exerciseIds, write) {
  markPrsStale(userId, exerciseIds)
  const { error } = await write()
  markPrsStale(userId, exerciseIds)
  if (error) return { error, prError: null }
  const { error: prError } = await recomputeStalePrs(userId)
  return { error: null, prError }
}
