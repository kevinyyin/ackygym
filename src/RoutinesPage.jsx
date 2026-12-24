import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Routines from './Routines'
import { useCachedState } from './pageCache'
import { fetchExercises, fetchRoutines } from './library'
import { useLoadRetry } from './useLoadRetry'
import LoadError from './LoadError'

// Routine management, split out of Home so that page can stay focused on
// today's status/logging. The exercise library itself lives on the
// Exercises segment (LiftsPage).
// `onRetrySchedule` is given when the schedule failed to load.
function RoutinesPage({
  session,
  profiles,
  schedule,
  scheduleLoaded,
  onRetrySchedule,
  onScheduleSaved,
  onError,
  onActiveRoutineChange,
}) {
  const navigate = useNavigate()
  const [exercises, setExercises] = useCachedState('routinesPage:exercises', [])
  const [routines, setRoutines] = useCachedState('routinesPage:routines', [])
  const [routinesLoaded, setRoutinesLoaded] = useCachedState('routinesPage:routinesLoaded', false)
  const [routinesVersion, setRoutinesVersion] = useState(0)
  const { failed, version, fail, retry } = useLoadRetry()

  useEffect(() => {
    async function loadExercises() {
      const { data, error } = await fetchExercises()
      if (error) {
        onError(error.message)
        fail()
        return
      }
      setExercises(data)
    }

    loadExercises()
  }, [version, onError, fail, setExercises])

  useEffect(() => {
    // Edits refetch in quick succession; a superseded response must not land
    // after a newer one and put back an older name or order.
    let cancelled = false

    async function loadRoutines() {
      const { data, error } = await fetchRoutines()
      if (cancelled) return
      if (error) {
        onError(error.message)
        fail()
        return
      }
      setRoutines(data)
      setRoutinesLoaded(true)
    }

    loadRoutines()
    return () => {
      cancelled = true
    }
  }, [routinesVersion, version, onError, fail, setRoutines, setRoutinesLoaded])

  function handleStart(routine) {
    onActiveRoutineChange(routine)
    navigate('/')
  }

  if (failed && !routinesLoaded) return <LoadError what="your routines" onRetry={retry} />

  return (
    <Routines
      routines={routines}
      loaded={routinesLoaded}
      exercises={exercises}
      profiles={profiles}
      schedule={schedule}
      scheduleLoaded={scheduleLoaded}
      onRetrySchedule={onRetrySchedule}
      userId={session.user.id}
      onRoutinesChanged={() => {
        setRoutinesVersion((v) => v + 1)
        // App's schedule embeds routine names, so a rename/delete refreshes it too.
        onScheduleSaved()
      }}
      onScheduleChanged={onScheduleSaved}
      onStart={handleStart}
      onError={onError}
    />
  )
}

export default RoutinesPage
