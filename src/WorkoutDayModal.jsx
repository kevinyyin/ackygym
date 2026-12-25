import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { logSets } from './logSet'
import { formatDate } from './dateUtils'
import Sheet from './Sheet'
import Button from './Button'
import ConfirmModal from './ConfirmModal'
import { formatSet } from './weightUnits'
import { groupSetsByExercise } from './groupByUser'
import { useLoadRetry } from './useLoadRetry'
import LoadError from './LoadError'

// Shows one past day's logged sets and offers to re-log all of them as
// today's sets — a whole-session repeat, distinct from the existing
// per-set repeat (RepeatIcon) on Home, which only replays one set at a time.
function WorkoutDayModal({ date, userId, weightUnit, onClose, onError, onRepeated }) {
  const [sets, setSets] = useState(null)
  const [repeating, setRepeating] = useState(false)
  const [confirmRepeat, setConfirmRepeat] = useState(false)
  const { failed, version, fail, retry } = useLoadRetry()
  // Mirrors `repeating` but updates synchronously, so a rapid double-tap on
  // the confirm button (both landing before React re-renders) can't both
  // slip past the guard — see the same note in WorkoutForm.jsx.
  const repeatingRef = useRef(false)
  // A failed repeat may have been saved all the same; trying that day again checks first.
  const failedRepeatRef = useRef({})

  useEffect(() => {
    if (!date) return
    let cancelled = false

    async function fetchSets() {
      setSets(null)
      const { data, error } = await supabase
        .from('sets')
        .select('id, weight, reps, note, exercise_id, exercises(name), workouts!inner(date)')
        .eq('user_id', userId)
        .eq('workouts.date', date)
        .order('id')

      if (cancelled) return
      if (error) {
        onError(error.message)
        fail()
        return
      }
      setSets(data)
    }

    fetchSets()
    return () => {
      cancelled = true
    }
  }, [date, userId, version, onError, fail])

  const exerciseGroups = sets ? groupSetsByExercise(sets) : null

  // One batch: logSets judges each set's PR against the earlier ones in it,
  // and the number of round trips doesn't grow with the number of sets.
  async function handleRepeat() {
    if (repeatingRef.current || !sets || sets.length === 0) return
    // Closed at once: Cancel can't stop a save that has started.
    setConfirmRepeat(false)
    repeatingRef.current = true
    setRepeating(true)
    onError('')

    const { error, unsure } = await logSets(
      userId,
      sets.map((set) => ({ exerciseId: set.exercise_id, weight: set.weight, reps: set.reps })),
      { unsure: failedRepeatRef.current[date] }
    )
    failedRepeatRef.current = { [date]: unsure }
    if (error) {
      onError(error.message)
      repeatingRef.current = false
      setRepeating(false)
      return
    }

    repeatingRef.current = false
    setRepeating(false)
    onRepeated()
    onClose()
  }

  return (
    <>
      <Sheet
        open={!!date}
        onClose={onClose}
        title={date ? formatDate(date, { year: true }) : ''}
      >
        {exerciseGroups === null && failed ? (
          <LoadError what="this day" onRetry={retry} />
        ) : exerciseGroups === null ? (
          <p className="text-[15px] text-chalk-dim">Loading…</p>
        ) : exerciseGroups.length === 0 ? (
          <p className="text-[15px] text-chalk-dim">No sets logged this day.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {exerciseGroups.map((group) => (
              <li key={group.exerciseId}>
                <p className="text-[17px] font-semibold text-chalk">{group.name}</p>
                <p className="mt-1 text-[15px] text-chalk-dim tabular-nums">
                  {group.sets
                    .map((s) => formatSet(s, weightUnit))
                    .join(', ')}
                </p>
                {group.sets
                  .filter((s) => s.note)
                  .map((s) => (
                    <p key={s.id} className="mt-1 text-caption break-words text-chalk-dim">
                      {formatSet(s, weightUnit)}: {s.note}
                    </p>
                  ))}
              </li>
            ))}
          </ul>
        )}

        {exerciseGroups && exerciseGroups.length > 0 && (
          <Button
            className="mt-6"
            onClick={() => setConfirmRepeat(true)}
            loading={repeating}
          >
            Repeat this workout
          </Button>
        )}
      </Sheet>

      <ConfirmModal
        open={confirmRepeat}
        title="Repeat this workout?"
        message={`${sets?.length ?? 0} set${sets?.length === 1 ? '' : 's'} will be logged as part of today's workout.`}
        confirmLabel="Repeat"
        confirmVariant="accent"
        onConfirm={handleRepeat}
        onCancel={() => setConfirmRepeat(false)}
      />
    </>
  )
}

export default WorkoutDayModal
