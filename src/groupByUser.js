import { displayName } from './displayName.js'

// Map.groupBy (keys in first-seen order), minus its iOS 17.4 floor.
export function groupBy(list, keyOf) {
  const groups = new Map()
  for (const item of list) {
    const key = keyOf(item)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
  }
  return groups
}

export function groupSetsByDate(sets) {
  return [...groupBy(sets, (set) => set.workouts.date)].map(([date, daySets]) => ({ date, sets: daySets }))
}

export function groupSetsByExercise(sets) {
  return [...groupBy(sets, (set) => set.exercise_id)].map(([exerciseId, exerciseSets]) => ({
    exerciseId,
    name: exerciseSets[0].exercises.name,
    sets: exerciseSets,
  }))
}

const selfFirst = (currentUserId, idOf, nameOf) => (a, b) => {
  if (idOf(a) === currentUserId) return -1
  if (idOf(b) === currentUserId) return 1
  return nameOf(a).localeCompare(nameOf(b))
}

export function sortProfilesSelfFirst(profiles, currentUserId) {
  return [...profiles].sort(selfFirst(currentUserId, (p) => p.id, displayName))
}

export function groupByUser(rows, profiles, currentUserId, itemsKey = 'items') {
  const profileByUserId = Object.fromEntries(profiles.map((p) => [p.id, p]))

  return [...groupBy(rows, (row) => row.user_id)]
    .map(([userId, items]) => ({
      userId,
      // Profiles can land after the rows do; a raw user id is no name to show meanwhile.
      name: profileByUserId[userId] ? displayName(profileByUserId[userId]) : '…',
      [itemsKey]: items,
    }))
    .sort(selfFirst(currentUserId, (g) => g.userId, (g) => g.name))
}
