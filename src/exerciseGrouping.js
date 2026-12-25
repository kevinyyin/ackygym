import { groupBy } from './groupByUser.js'
import { sortMuscleGroups } from './muscleGroupOrder.js'

// An exercise's group for display purposes: its primary muscle (falling back
// to secondary), matching the convention used elsewhere (see LiftsPage.jsx).
export function primaryMuscleGroup(exercise) {
  const muscles = exercise.exercise_muscles || []
  for (const role of ['primary', 'secondary']) {
    const candidates = muscles
      .filter((m) => m.role === role)
      .map((m) => ({ name: m.muscle, label: m.muscle_groups?.label ?? m.muscle }))
    if (candidates.length > 0) return sortMuscleGroups(candidates)[0]
  }
  return { name: null, label: 'Other' }
}

// Buckets items by their exercise's main muscle group, ordered via
// MUSCLE_GROUP_ORDER with ungrouped ("Other") items last. Within a bucket,
// items keep their relative order from the input list.
export function groupByMuscle(list, getExercise) {
  const groupOf = (item) => primaryMuscleGroup(getExercise(item))
  const groups = [...groupBy(list, (item) => groupOf(item).name ?? '__other__')]
    .map(([key, items]) => ({ key, ...groupOf(items[0]), items }))
  const named = groups.filter((g) => g.key !== '__other__')
  const other = groups.find((g) => g.key === '__other__')
  const sortedNamed = sortMuscleGroups(named)
  return other ? [...sortedNamed, other] : sortedNamed
}
