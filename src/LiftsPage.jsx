import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { displayName } from './displayName'
import { sortProfilesSelfFirst } from './groupByUser'
import Card from './Card'
import MuscleTags from './MuscleTags'
import ExerciseDetailModal from './ExerciseDetailModal'
import AddExerciseForm from './AddExerciseForm'
import Sheet from './Sheet'
import ConfirmModal from './ConfirmModal'
import UndoToast from './UndoToast'
import { useDeferredDelete } from './useDeferredDelete'
import { MedalIcon, PlusIcon } from './icons'
import { formatDate } from './dateUtils'
import { toDisplayWeight } from './weightUnits'
import Skeleton from './Skeleton'
import { useCachedState } from './pageCache'
import { fetchExercises } from './library'
import { useLoadRetry } from './useLoadRetry'
import LoadError from './LoadError'
import { fetchAll } from './fetchAll'
import { normalizeExerciseName } from './normalizeExerciseName'
import { searchExercises } from './searchExercises'

// Which muscle_groups.name values count as "lower body" for the purpose of
// this grouping — everything else (including core) is bucketed as upper body.
const LOWER_BODY_MUSCLES = new Set([
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'adductors',
  'abductors',
  'lower_back',
])

// An exercise's region is decided by its primary muscles (falling back to
// secondary ones if it has no primary muscles logged), since that's what
// "upper body exercise" vs "lower body exercise" means in normal gym usage —
// e.g. a deadlift is a lower-body exercise even though back/traps assist.
function bodyRegionFor(exercise) {
  const muscles = exercise.exercise_muscles || []

  for (const role of ['primary', 'secondary']) {
    let upper = 0
    let lower = 0
    for (const m of muscles) {
      if (m.role !== role) continue
      if (LOWER_BODY_MUSCLES.has(m.muscle)) lower += 1
      else upper += 1
    }
    if (upper > lower) return 'Upper body'
    if (lower > upper) return 'Lower body'
  }

  return 'Upper body'
}

const COLLAPSED_COUNT = 8

function LiftsPage({ profiles, userId, weightUnit, onError }) {
  const [exercises, setExercises] = useCachedState('lifts:exercises', [])
  const [exercisesLoaded, setExercisesLoaded] = useCachedState('lifts:exercisesLoaded', false)
  const [bestSets, setBestSets] = useCachedState('lifts:bestSets', null)
  const { failed, version, fail, retry } = useLoadRetry()
  const [selectedExercise, setSelectedExercise] = useState(null)
  const [expandedUpper, setExpandedUpper] = useState(false)
  const [expandedLower, setExpandedLower] = useState(false)
  const [search, setSearch] = useState('')
  const [setsVersion, setSetsVersion] = useState(0)
  const [exercisesVersion, setExercisesVersion] = useState(0)
  const [addOpen, setAddOpen] = useState(false)
  const [exerciseToDelete, setExerciseToDelete] = useState(null)
  const { isPending, message, stageDelete, undo } = useDeferredDelete('exercises')

  useEffect(() => {
    async function loadExercises() {
      const { data, error } = await fetchExercises()

      if (error) {
        onError(error.message)
        fail()
        return
      }
      setExercises(data)
      setExercisesLoaded(true)
    }

    loadExercises()
  }, [exercisesVersion, version, onError, fail, setExercises, setExercisesLoaded])

  // Resolves to whether the sheet can leave edit mode.
  async function handleEditExercise(exercise, name, muscles) {
    if (!(await renameExercise(exercise, name)) || !(await saveMuscles(exercise, muscles))) {
      // Part of it may have been saved.
      setExercisesVersion((v) => v + 1)
      return false
    }
    const { data, error } = await fetchExercises()
    if (error) {
      onError(error.message)
      return true
    }
    setExercises(data)
    // Functional, so a sheet closed mid-save stays closed.
    setSelectedExercise((current) => data.find((e) => e.id === current?.id) ?? current)
    return true
  }

  // muscles: { [muscle name]: role }. The database allows adding and removing
  // these rows but not changing one, so a changed role is both. Everything that
  // differs is removed first, which makes Save safe to repeat after a failure.
  async function saveMuscles(exercise, muscles) {
    const before = Object.fromEntries(exercise.exercise_muscles.map((m) => [m.muscle, m.role]))
    const changed = Object.keys({ ...before, ...muscles }).filter((muscle) => before[muscle] !== muscles[muscle])
    if (changed.length === 0) return true

    onError('')
    const { error: deleteError } = await supabase
      .from('exercise_muscles')
      .delete()
      .eq('exercise_id', exercise.id)
      .in('muscle', changed)
    const rows = changed
      .filter((muscle) => muscles[muscle])
      .map((muscle) => ({ exercise_id: exercise.id, muscle, role: muscles[muscle] }))
    const { error } =
      deleteError || rows.length === 0 ? { error: deleteError } : await supabase.from('exercise_muscles').insert(rows)
    if (error) onError(error.message)
    return !error
  }

  async function renameExercise(exercise, name) {
    const trimmed = name.trim()
    if (trimmed === exercise.name) return true
    const normalized = normalizeExerciseName(trimmed)
    if (exercises.some((e) => e.id !== exercise.id && normalizeExerciseName(e.name) === normalized)) {
      onError('That exercise already exists.')
      return false
    }

    onError('')
    // .select so a rename that matched no row (e.g. blocked by a policy) is
    // reported instead of silently reverting on the next refetch.
    const { data, error } = await supabase
      .from('exercises')
      .update({ name: trimmed })
      .eq('id', exercise.id)
      .select('id')
    if (error || data.length === 0) {
      onError(error?.message ?? 'Couldn’t rename that exercise — nothing was saved.')
      return false
    }
    return true
  }

  async function handleDeleteExercise(exercise) {
    setExerciseToDelete(null)
    onError('')
    // Checked before the Undo toast, so "deleted" never shows for a delete the
    // database will refuse (routine_exercises and sets both restrict it) — and
    // the message can say where it's used.
    const [{ data: uses, error: usesError }, { data: loggedSets, error: setsError }] = await Promise.all([
      supabase.from('routine_exercises').select('routines(name, user_id)').eq('exercise_id', exercise.id),
      supabase.from('sets').select('id').eq('exercise_id', exercise.id).limit(1),
    ])
    if (usesError || setsError) {
      onError((usesError ?? setsError).message)
      return
    }
    if (loggedSets.length > 0) {
      onError(`"${exercise.name}" has logged sets, so it can’t be deleted.`)
      return
    }
    if (uses.length > 0) {
      const profileById = Object.fromEntries(profiles.map((p) => [p.id, p]))
      const names = [
        ...new Set(
          uses.map(({ routines: r }) =>
            r.user_id === userId || !profileById[r.user_id] ? r.name : `${displayName(profileById[r.user_id])}’s ${r.name}`
          )
        ),
      ]
      onError(`"${exercise.name}" is in ${names.join(', ')}. Remove it from ${names.length === 1 ? 'that routine' : 'those routines'} first.`)
      return
    }

    setSelectedExercise(null)
    stageDelete({
      ids: [exercise.id],
      message: `"${exercise.name}" deleted`,
      commit: async (isForeground) => {
        if (isForeground) onError('')
        const { error } = await supabase.from('exercises').delete().eq('id', exercise.id)
        if (error) {
          if (isForeground) {
            onError(
              error.code === '23503'
                ? 'Can’t delete an exercise that still has logged sets or is used in a routine.'
                : error.message
            )
          }
          // It may be deleted after all, with only the reply lost.
          setExercisesVersion((v) => v + 1)
          return false
        }
        setExercisesVersion((v) => v + 1)
      },
    })
  }

  useEffect(() => {
    async function fetchBestSets() {
      const { data, error } = await fetchAll(() =>
        supabase.from('sets').select('id, user_id, exercise_id, weight, reps, workouts!inner(date)')
      )

      if (error) {
        onError(error.message)
        fail()
        return
      }

      // Sorted client-side — `.order(col, { foreignTable })` is a no-op on
      // this project's PostgREST version, see lastSet.js for details.
      const best = new Map()
      for (const set of data) {
        const key = `${set.exercise_id}:${set.user_id}`
        const existing = best.get(key)
        const isHeavier =
          !existing ||
          set.weight > existing.weight ||
          (set.weight === existing.weight && set.reps > existing.reps) ||
          (set.weight === existing.weight &&
            set.reps === existing.reps &&
            set.workouts.date > existing.date)
        if (isHeavier) {
          best.set(key, {
            weight: set.weight,
            reps: set.reps,
            date: set.workouts.date,
            id: set.id,
          })
        }
      }
      setBestSets(best)
    }

    fetchBestSets()
  }, [setsVersion, version, onError, fail, setBestSets])

  if (!exercisesLoaded || !bestSets) {
    if (failed) return <LoadError what="your exercises" onRetry={retry} />
    return (
      <div aria-busy="true" className="flex flex-col gap-5">
        <span className="sr-only">Loading</span>
        <Skeleton className="h-11 rounded-field" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      </div>
    )
  }

  const rows = sortProfilesSelfFirst(profiles, userId)

  function leaderboardFor(exerciseId) {
    return rows
      .map((profile) => ({ profile, entry: bestSets.get(`${exerciseId}:${profile.id}`) }))
      .sort(
        (a, b) =>
          (b.entry?.weight ?? -1) - (a.entry?.weight ?? -1) || (b.entry?.reps ?? 0) - (a.entry?.reps ?? 0)
      )
  }

  // The whole card opens the exercise: nothing inside it is separately
  // interactive, and a name-only target was a sliver on a phone.
  function renderExerciseCard(exercise) {
    return (
      <button
        key={exercise.id}
        type="button"
        onClick={() => setSelectedExercise(exercise)}
        aria-haspopup="dialog"
        className="flex min-w-0 flex-col gap-4 rounded-card bg-surface p-4 text-left focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
      >
        <span className="flex w-full min-w-0 flex-col gap-2">
          <span className="line-clamp-2 text-[17px] leading-snug font-semibold text-chalk">{exercise.name}</span>
          <MuscleTags muscles={exercise.exercise_muscles} />
        </span>
        <span className="flex w-full flex-col gap-3">
          {leaderboardFor(exercise.id).map(({ profile, entry }, i) => {
            const isLeader = i === 0 && entry
            return (
              <span key={profile.id} className="flex min-w-0 flex-col">
                <span className="flex items-center gap-1 text-caption text-chalk-dim">
                  {isLeader && <MedalIcon className="h-3.5 w-3.5 shrink-0 text-amber" aria-label="Top lift" role="img" />}
                  <span className="min-w-0 flex-1 truncate">{displayName(profile)}</span>
                </span>
                {entry ? (
                  <>
                    <span className="text-[20px] leading-tight font-semibold tabular-nums text-chalk">
                      {entry.weight === 0 ? entry.reps : toDisplayWeight(entry.weight, weightUnit)}
                      <span className="ml-1 text-caption font-normal text-chalk-dim">
                        {entry.weight === 0 ? 'reps' : `${weightUnit} × ${entry.reps}`}
                      </span>
                    </span>
                    <span className="text-caption text-chalk-dim">{formatDate(entry.date)}</span>
                  </>
                ) : (
                  <span className="text-[15px] text-chalk-dim">No sets yet</span>
                )}
              </span>
            )
          })}
        </span>
      </button>
    )
  }

  // While searching, every match is shown up front — expanding one more time
  // to see the rest would defeat the point of searching in the first place.
  function renderSection(label, sectionExercises, expanded, setExpanded, isSearching) {
    if (sectionExercises.length === 0) return null

    const hasOverflow = !isSearching && sectionExercises.length > COLLAPSED_COUNT
    const visible = expanded || isSearching ? sectionExercises : sectionExercises.slice(0, COLLAPSED_COUNT)

    return (
      <section className="flex flex-col gap-3">
        <h2 className="px-1 text-headline text-chalk">{label}</h2>
        <div className="grid grid-cols-2 gap-3">{visible.map(renderExerciseCard)}</div>
        {hasOverflow && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="h-11 w-full rounded-full bg-surface text-[15px] font-semibold text-chalk-dim active:text-chalk"
          >
            {expanded ? 'Show less' : `Show all ${sectionExercises.length}`}
          </button>
        )}
      </section>
    )
  }

  // Stable sort: exercises with a logged set for the current user come
  // first, alphabetical order (from the query) is preserved within each group.
  function byLoggedFirst(a, b) {
    const aLogged = bestSets.has(`${a.id}:${userId}`)
    const bLogged = bestSets.has(`${b.id}:${userId}`)
    return aLogged === bLogged ? 0 : aLogged ? -1 : 1
  }

  const libraryExercises = exercises.filter((e) => !isPending(e.id))
  const isSearching = search.trim() !== ''
  const { matches: visibleExercises, isClose } = searchExercises(libraryExercises, search)

  const upperExercises = visibleExercises.filter((e) => bodyRegionFor(e) === 'Upper body').sort(byLoggedFirst)
  const lowerExercises = visibleExercises.filter((e) => bodyRegionFor(e) === 'Lower body').sort(byLoggedFirst)

  return (
    <>
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <p className="px-1 text-caption text-chalk-dim">
            Your all-time best set per exercise, and how it compares to everyone else’s.
          </p>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            aria-haspopup="dialog"
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-blue-500 pr-5 pl-4 text-[15px] font-semibold text-onblue active:bg-blue-600"
          >
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            Add exercise
          </button>
        </div>
        {libraryExercises.length > 0 && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exercises"
            aria-label="Search exercises"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-11 w-full min-w-0 rounded-field bg-surface px-4 text-base text-chalk placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        )}
        {libraryExercises.length === 0 ? (
          <Card className="p-4">
            <p className="text-[15px] text-chalk-dim">No exercises yet. Add one to start tracking your best sets.</p>
          </Card>
        ) : isSearching && visibleExercises.length === 0 ? (
          <Card className="p-4">
            <p className="text-[15px] text-chalk-dim">No exercises match “{search.trim()}”.</p>
          </Card>
        ) : (
          <>
            {isClose && <p className="px-1 text-caption text-chalk-dim">Closest matches</p>}
            {renderSection('Upper body', upperExercises, expandedUpper, setExpandedUpper, isSearching)}
            {renderSection('Lower body', lowerExercises, expandedLower, setExpandedLower, isSearching)}
          </>
        )}
      </div>

      <ExerciseDetailModal
        exercise={selectedExercise}
        userId={userId}
        weightUnit={weightUnit}
        onClose={() => setSelectedExercise(null)}
        onError={onError}
        onChanged={() => setSetsVersion((v) => v + 1)}
        onEdit={handleEditExercise}
        onDelete={setExerciseToDelete}
      />

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add exercise">
        <AddExerciseForm
          exercises={exercises}
          showMuscleGroups
          onAdded={() => {
            setAddOpen(false)
            setExercisesVersion((v) => v + 1)
          }}
          onError={onError}
        />
      </Sheet>

      <ConfirmModal
        open={exerciseToDelete !== null}
        title="Delete exercise?"
        message={`"${exerciseToDelete?.name}" will be removed from your exercise library.`}
        onConfirm={() => handleDeleteExercise(exerciseToDelete)}
        onCancel={() => setExerciseToDelete(null)}
      />

      <UndoToast message={message} onUndo={undo} />
    </>
  )
}

export default LiftsPage

