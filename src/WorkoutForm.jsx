import { useEffect, useRef, useState } from 'react'
import { useCachedState } from './pageCache'
import { useLoadRetry } from './useLoadRetry'
import { fetchLastSet } from './lastSet'
import { groupByMuscle } from './exerciseGrouping'
import { BarbellIcon, SlidersIcon } from './icons'
import PlateCalculatorModal from './PlateCalculatorModal'
import ExercisePicker from './ExercisePicker'
import Button from './Button'
import { isValidSet } from './validation'
import { toDisplayWeight, typedWeightToKg, convertWeightInput } from './weightUnits'

function WorkoutForm({
  exercises,
  emptyMessage,
  onRetryExercises,
  routines,
  userId,
  weightUnit,
  lastExerciseId,
  onLogSet,
  onError,
}) {
  // Cached so a tab switch mid-workout doesn't reset the picked routine and exercise.
  const [routineId, setRoutineId] = useCachedState('workoutForm:routineId', '')
  const [exerciseId, setExerciseId] = useCachedState('workoutForm:exerciseId', '')
  // Cached with the exercise it was filled in for, so a tab switch keeps
  // numbers you've typed. lastKg is the stored weight the field started from:
  // undefined until it has loaded, null when there is no earlier set.
  const [draft, setDraft] = useCachedState('workoutForm:draft', {
    exerciseId: null,
    weight: '',
    reps: '',
    lastKg: undefined,
    unit: weightUnit,
  })
  const { version, fail } = useLoadRetry()
  const { weight, reps } = draft
  const [showCalculator, setShowCalculator] = useState(false)
  // Re-converts an in-progress weight value if the global unit is flipped in
  // Settings — "adjust state during render" (React's recommended pattern),
  // matching CalorieCalculator.jsx.
  if (draft.unit !== weightUnit) {
    setDraft({
      ...draft,
      weight: convertWeightInput(weight, draft.unit, weightUnit, draft.lastKg),
      unit: weightUnit,
    })
  }
  // Logging no longer waits on the save, so nothing is disabled while it runs;
  // this only swallows an accidental double tap. A ref, because both taps can
  // land before React re-renders.
  const lastSubmitRef = useRef(0)

  const selectedRoutine = routineId ? routines.find((r) => r.id === Number(routineId)) : null
  const availableExercises = selectedRoutine
    ? groupByMuscle(selectedRoutine.routine_exercises, (re) => re.exercises)
        .flatMap((g) => g.items)
        .map((re) => exercises.find((ex) => ex.id === re.exercise_id))
        .filter(Boolean)
    : exercises

  // Unpicked, the form follows the exercise logged most recently today rather
  // than the list's first entry, so a returning user doesn't log to the wrong
  // lift. A cached pick no longer in the list (deleted, filtered) is ignored.
  const isAvailable = (id) => availableExercises.some((ex) => ex.id === Number(id))
  const selectedExerciseId =
    (isAvailable(exerciseId) && exerciseId) ||
    (isAvailable(lastExerciseId) && lastExerciseId) ||
    availableExercises[0]?.id ||
    ''

  // The numbers belong to one exercise, so picking another empties them at once
  // instead of leaving them up (and loggable) until its last set has loaded.
  if (selectedExerciseId && draft.exerciseId !== Number(selectedExerciseId)) {
    setDraft({ exerciseId: Number(selectedExerciseId), weight: '', reps: '', lastKg: undefined, unit: draft.unit })
  }

  function handleRoutineChange(value) {
    setRoutineId(value)
    setExerciseId('')
  }

  useEffect(() => {
    if (!selectedExerciseId || draft.lastKg !== undefined) return

    let cancelled = false

    async function loadLastSet() {
      const { data, error } = await fetchLastSet(userId, Number(selectedExerciseId))
      if (cancelled) return

      if (error) {
        onError(error.message)
        fail()
        return
      }

      setDraft((current) => ({
        ...current,
        // Numbers typed while this loaded stay.
        ...(data &&
          !current.weight &&
          !current.reps && {
            weight: String(toDisplayWeight(data.weight, current.unit)),
            reps: String(data.reps),
          }),
        lastKg: current.lastKg ?? data?.weight ?? null,
      }))
    }

    loadLastSet()
    return () => {
      cancelled = true
    }
    // draft is read but deliberately excluded: this effect should only run when
    // the selected exercise changes, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExerciseId, userId, version, onError, fail, setDraft])

  function handleSubmit(e) {
    e.preventDefault()
    if (!selectedExerciseId || !isValidSet({ weight, reps })) return
    if (e.timeStamp - lastSubmitRef.current < 600) return
    lastSubmitRef.current = e.timeStamp

    const exercise = exercises.find((ex) => ex.id === Number(selectedExerciseId))
    const weightKg = typedWeightToKg(weight, weightUnit, draft.lastKg)
    // The field now shows this set, so a unit flip before the next one must convert from it.
    setDraft((current) => ({ ...current, lastKg: weightKg }))
    // Values stay put: the next set is usually the same weight and reps.
    onLogSet({
      exerciseId: Number(selectedExerciseId),
      exerciseName: exercise?.name ?? '',
      weight: weightKg,
      reps: Number(reps),
    })
  }

  const pickerClasses =
    'h-11 w-full min-w-0 rounded-field bg-surface-2 px-4 text-base text-chalk placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none'
  // The two numbers are what you check between sets, so they read large. The
  // label sits inside the field; the input fills it, so any tap lands on it.
  const numberClasses =
    'h-[68px] w-full min-w-0 rounded-field bg-surface-2 px-4 pt-6 text-[26px] font-semibold tabular-nums text-chalk placeholder:font-normal placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none'
  const labelClasses = 'relative block min-w-0'
  const labelTextClasses = 'pointer-events-none absolute top-2.5 left-4 z-1 text-caption text-chalk-dim'

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="relative">
        <ExercisePicker
          exercises={availableExercises}
          library={exercises}
          value={selectedExerciseId}
          onChange={setExerciseId}
          placeholder="Search exercises"
          emptyMessage={selectedRoutine && exercises.length > 0 ? 'No exercises in this routine' : emptyMessage}
          inputClassName={`${pickerClasses} ${routines.length > 0 ? 'pr-12' : ''}`}
        />
        {/* The native picker, invisible over the icon. */}
        {routines.length > 0 && (
          <span
            className={`absolute top-0 right-0 flex h-11 w-12 items-center justify-center rounded-field focus-within:ring-2 focus-within:ring-blue-500 ${selectedRoutine ? 'text-blue-400' : 'text-chalk-dim'}`}
          >
            <SlidersIcon className="h-5 w-5" aria-hidden="true" />
            <select
              value={routineId}
              onChange={(e) => handleRoutineChange(e.target.value)}
              aria-label="Show exercises from"
              className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
            >
              <option value="">All exercises</option>
              {routines.map((routine) => (
                <option key={routine.id} value={routine.id}>
                  {routine.name}
                </option>
              ))}
            </select>
          </span>
        )}
      </div>
      {onRetryExercises && (
        <button
          type="button"
          onClick={onRetryExercises}
          className="-my-1 h-11 self-center rounded-full px-4 text-[15px] font-semibold text-blue-400 active:text-blue-300"
        >
          Try again
        </button>
      )}
      {selectedRoutine && (
        <p className="-mt-1 px-1 text-caption text-chalk-dim">Showing {selectedRoutine.name} exercises only</p>
      )}
      {/* Visible labels: the fields prefill from your last set, so a
          placeholder would never show and "50" alone doesn't say kg or reps. */}
      <div className="-mt-1 grid grid-cols-2 gap-2">
        <div className="relative">
          <label className={labelClasses}>
            <span className={labelTextClasses}>Weight, {weightUnit}</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={weight}
              onChange={(e) => setDraft({ ...draft, weight: e.target.value })}
              placeholder="0"
              required
              className={`${numberClasses} pr-11 max-[350px]:text-[18px]`}
            />
          </label>
          <button
            type="button"
            onClick={() => setShowCalculator(true)}
            aria-label="Plate calculator"
            aria-haspopup="dialog"
            className="absolute right-0.5 bottom-0.5 flex h-11 w-11 items-center justify-center rounded-full text-chalk-dim active:text-chalk"
          >
            <BarbellIcon className="h-5 w-5" />
          </button>
        </div>
        <label className={labelClasses}>
          <span className={labelTextClasses}>Reps</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={reps}
            onChange={(e) => setDraft({ ...draft, reps: e.target.value })}
            placeholder="0"
            required
            className={numberClasses}
          />
        </label>
      </div>
      <Button
        type="submit"
        variant="accent"
        disabled={!selectedExerciseId || !isValidSet({ weight, reps })}
      >
        Log set
      </Button>

      <PlateCalculatorModal
        open={showCalculator}
        initialWeight={Number(weight) || 0}
        unit={weightUnit}
        onClose={() => setShowCalculator(false)}
      />
    </form>
  )
}

export default WorkoutForm
