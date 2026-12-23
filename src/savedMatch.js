// A save can reach the server without its reply reaching the phone. Given rows
// read back since, returns the ones that are these sets, or null unless every
// set has a row of its own. `afterId` is the newest row before the save;
// `claimed` holds rows already known to be other sets, so identical sets
// logged on purpose stay separate.
export function findSaved(sets, afterId, rows, claimed) {
  const found = []
  for (const set of sets) {
    const row = rows.find(
      (r) =>
        r.id > afterId &&
        !claimed.has(r.id) &&
        !found.includes(r) &&
        r.exercise_id === set.exerciseId &&
        r.weight === set.weight &&
        r.reps === set.reps
    )
    if (!row) return null
    found.push(row)
  }
  return found
}
