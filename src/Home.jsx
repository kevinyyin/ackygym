import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './supabaseClient'
import WorkoutForm from './WorkoutForm'
import Card from './Card'
import ActiveRoutine from './ActiveRoutine'
import WaterTracker from './WaterTracker'
import CreatineTracker from './CreatineTracker'
import { groupByUser, groupSetsByExercise } from './groupByUser'
import { WEEKDAY_NAME } from './weekdays'
import { getTodayDateString } from './dateUtils'
import { logSet, recomputeIsPr, setsSettled } from './logSet'
import { formatSet } from './weightUnits'
import { ChevronRightIcon, TrophyIcon, RepeatIcon, PlusIcon } from './icons'
import SetActionsSheet from './SetActionsSheet'
import ConfirmModal from './ConfirmModal'
import UndoToast from './UndoToast'
import { useDeferredDelete } from './useDeferredDelete'
import Skeleton from './Skeleton'
import { useCachedState } from './pageCache'
import { useSelection, toggled } from './useSelection'
import SelectControls from './SelectControls'
import { fetchExercises, fetchRoutines } from './library'
import { useLoadRetry } from './useLoadRetry'
import LoadError from './LoadError'

const TODAYS_SETS_COLLAPSED_COUNT = 8
// String ids are optimistic rows still saving (see handleLogSet).
const isSaving = (set) => typeof set.id === 'string'

function Home({
  session,
  profiles,
  schedule,
  scheduleLoaded,
  scheduleFailed,
  onRetrySchedule,
  onError,
  showWaterTracker,
  showCreatineTracker,
  waterSettings,
  weightUnit,
  activeRoutine,
  onActiveRoutineChange,
  onSetLogged,
}) {
  const [exercises, setExercises] = useCachedState('home:exercises', null)
  // Date-scoped so a remount after midnight doesn't paint yesterday's sets
  // as today's. Fixed per mount: a changing key would carry this mount's
  // state over into the new key's cache slot.
  const [today] = useState(getTodayDateString)
  const [todaysSets, setTodaysSets] = useCachedState(`home:todaysSets:${today}`, [])
  const [todaysSetsLoaded, setTodaysSetsLoaded] = useCachedState(`home:todaysSetsLoaded:${today}`, false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [setActions, setSetActions] = useState({ open: false, target: null, opens: 0 })
  // Mid-routine, the general form stays folded until asked for.
  const [showOtherLog, setShowOtherLog] = useState(false)
  const [routines, setRoutines] = useCachedState('home:routines', [])
  const [routinesLoaded, setRoutinesLoaded] = useCachedState('home:routinesLoaded', false)
  const [expandedTodaysUserIds, setExpandedTodaysUserIds] = useState(() => new Set())
  const selection = useSelection()
  const { selectMode, selectedIds: selectedSetIds } = selection
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const { isPending, message, stageDelete, undo } = useDeferredDelete('home-sets')
  // Temp ids this mount is still saving. A temp row restored from the page
  // cache belongs to an earlier mount that can no longer swap in its real id,
  // so a refetch drops it (the saved set comes back in the data instead).
  const savingIdsRef = useRef(new Set())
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
    async function loadRoutines() {
      const { data, error } = await fetchRoutines()
      if (error) {
        onError(error.message)
        fail()
        return
      }
      setRoutines(data)
      setRoutinesLoaded(true)
    }

    loadRoutines()
  }, [version, onError, fail, setRoutines, setRoutinesLoaded])

  useEffect(() => {
    async function fetchTodaysSets() {
      // So sets saved by an earlier mount are in the response, not lost between it and the cache.
      await setsSettled()
      const { data, error } = await supabase
        .from('sets')
        .select(
          'id, weight, reps, note, is_pr, user_id, exercise_id, exercises (name), workouts!inner (date)'
        )
        .eq('workouts.date', getTodayDateString())
        .order('id')

      if (error) {
        onError(error.message)
        fail()
        return
      }
      // Keep rows still saving: a refetch that lands mid-save mustn't drop them.
      setTodaysSets((current) => [...data, ...current.filter((s) => savingIdsRef.current.has(s.id))])
      setTodaysSetsLoaded(true)
    }

    fetchTodaysSets()
  }, [refreshKey, version, onError, fail, setTodaysSets, setTodaysSetsLoaded])

  const visibleTodaysSets = todaysSets.filter((s) => !isPending(s.id))
  const groupedSets = groupByUser(visibleTodaysSets, profiles, session.user.id, 'sets')
  const ownTodaysSets = visibleTodaysSets.filter((s) => s.user_id === session.user.id)
  const ownSetIds = visibleTodaysSets
    .filter((s) => s.user_id === session.user.id && !isSaving(s))
    .map((s) => s.id)

  const planLoaded = scheduleLoaded && routinesLoaded
  const loadFailed = (failed && !(routinesLoaded && todaysSetsLoaded)) || (scheduleFailed && !scheduleLoaded)
  const todayDayOfWeek = new Date().getDay()
  const todaysScheduleEntry = schedule.find(
    (s) => s.user_id === session.user.id && s.day_of_week === todayDayOfWeek
  )
  const suggestedRoutine = todaysScheduleEntry?.routine_id
    ? routines.find((r) => r.id === todaysScheduleEntry.routine_id)
    : null
  const exerciseCount = suggestedRoutine?.routine_exercises.length
  // "Rest day" only means something once a week has been planned.
  const hasSchedule = schedule.some((s) => s.user_id === session.user.id && s.routine_id)

  // Every log path (form, active routine, repeat) shows the set at once as a
  // dimmed row and starts the rest timer: logSet is two or three round trips,
  // and waiting on them left the tap with no visible response. The saved row
  // gets its real id and PR flag, so no refetch is needed afterwards.
  async function handleLogSet({ exerciseId, exerciseName, weight, reps }) {
    onError('')
    const tempId = `saving-${crypto.randomUUID()}`
    savingIdsRef.current.add(tempId)
    setTodaysSets((current) => [
      ...current,
      {
        id: tempId,
        weight,
        reps,
        note: null,
        is_pr: false,
        user_id: session.user.id,
        exercise_id: exerciseId,
        exercises: { name: exerciseName },
        workouts: { date: today },
      },
    ])
    onSetLogged()

    const result = await logSet({ userId: session.user.id, exerciseId, weight, reps })
    savingIdsRef.current.delete(tempId)
    setTodaysSets((current) =>
      result.error
        ? current.filter((s) => s.id !== tempId)
        : current.map((s) => (s.id === tempId ? { ...s, id: result.id, is_pr: result.isPr } : s))
    )
    if (result.error) onError(result.error.message)
    return result
  }

  function handleRepeatSet(set) {
    handleLogSet({
      exerciseId: set.exercise_id,
      exerciseName: set.exercises.name,
      weight: set.weight,
      reps: set.reps,
    })
  }

  // Single and bulk deletes share one path (and one Undo); a single delete is one id.
  function stageSetDelete(ids, message) {
    const exerciseIds = new Set(todaysSets.filter((s) => ids.includes(s.id)).map((s) => s.exercise_id))
    stageDelete({
      ids,
      message,
      commit: async (isForeground) => {
        if (isForeground) onError('')
        const { error } = await supabase.from('sets').delete().in('id', ids).eq('user_id', session.user.id)
        if (error) {
          if (isForeground) onError(error.message)
          return
        }
        // Dropped locally before the refetch so the rows can't reappear in
        // the gap between the delete landing and fresh data arriving.
        setTodaysSets((current) => current.filter((s) => !ids.includes(s.id)))
        // Deleting a PR hands the trophy to the next-best set.
        const results = await Promise.all([...exerciseIds].map((id) => recomputeIsPr(session.user.id, id)))
        const prError = results.find((r) => r.error)?.error
        if (prError && isForeground) onError(prError.message)
        setRefreshKey((key) => key + 1)
      },
    })
  }

  function handleDeleteSet(set) {
    stageSetDelete([set.id], `${set.exercises.name} set deleted`)
  }

  // Shows the new numbers at once; a failed save puts the old ones back.
  async function handleEditSet(set, { weight, reps }) {
    if (weight === set.weight && reps === set.reps) return
    onError('')
    const show = (values) =>
      setTodaysSets((current) => current.map((s) => (s.id === set.id ? { ...s, ...values } : s)))
    show({ weight, reps })
    const { error } = await supabase.from('sets').update({ weight, reps }).eq('id', set.id)
    if (error) {
      show({ weight: set.weight, reps: set.reps })
      onError(error.message)
      return
    }
    // The edit can win or lose the trophy, for this set or a later one.
    const { error: prError } = await recomputeIsPr(session.user.id, set.exercise_id)
    if (prError) onError(prError.message)
    setRefreshKey((key) => key + 1)
  }

  function handleBulkDelete() {
    const ids = [...selectedSetIds]
    setConfirmBulkDelete(false)
    selection.exit()
    stageSetDelete(ids, `${ids.length} set${ids.length === 1 ? '' : 's'} deleted`)
  }

  function toggleTodaysExpanded(userId) {
    setExpandedTodaysUserIds((current) => toggled(current, userId))
  }

  // Shows the note at once; a failed save puts the old note back.
  async function handleSaveNote(setId, note) {
    onError('')
    const nextNote = note.trim() || null
    const previousNote = todaysSets.find((s) => s.id === setId)?.note ?? null
    const setNote = (value) =>
      setTodaysSets((current) => current.map((s) => (s.id === setId ? { ...s, note: value } : s)))
    if (nextNote === previousNote) return
    setNote(nextNote)
    const { error } = await supabase.from('sets').update({ note: nextNote }).eq('id', setId)
    if (error) {
      setNote(previousNote)
      onError(error.message)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Mid-routine the routine card is the page; the day summary steps aside. */}
      {loadFailed && (
        <LoadError
          what="today"
          onRetry={() => {
            retry()
            onRetrySchedule()
          }}
        />
      )}
      {!activeRoutine && !planLoaded && !loadFailed && <Skeleton className="h-[76px]" />}
      {!activeRoutine && planLoaded && (
        <Card className="flex min-h-[76px] items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <h2 className="truncate text-headline text-chalk">
              {suggestedRoutine?.name || (hasSchedule ? 'Rest day' : 'Nothing scheduled')}
            </h2>
            <p className="text-caption text-chalk-dim">
              {WEEKDAY_NAME[todayDayOfWeek]}
              {suggestedRoutine && `, ${exerciseCount} exercise${exerciseCount === 1 ? '' : 's'}`}
            </p>
          </div>
          {suggestedRoutine && (
            <button
              type="button"
              onClick={() => onActiveRoutineChange(suggestedRoutine)}
              aria-label={`Start ${suggestedRoutine.name}`}
              className="h-11 shrink-0 rounded-full bg-blue-500 px-5 text-base font-semibold text-onblue active:bg-blue-600"
            >
              Start
            </button>
          )}
        </Card>
      )}

      {activeRoutine && (
        <ActiveRoutine
          routine={activeRoutine}
          userId={session.user.id}
          weightUnit={weightUnit}
          todaysOwnSets={ownTodaysSets}
          onExit={() => onActiveRoutineChange(null)}
          onLogSet={handleLogSet}
        />
      )}

      {/* Only until the first routine exists: the tab bar covers navigation,
          but nothing else tells a new user the card above comes from Train. */}
      {routinesLoaded && routines.length === 0 && (
        <Link
          to="/train"
          className="flex min-h-[52px] items-center justify-between gap-2 rounded-field bg-surface px-4 text-[15px] font-medium text-chalk active:bg-surface-2"
        >
          No routines yet. Set one up in Train.
          <ChevronRightIcon className="h-4 w-4 shrink-0 text-chalk-dim" aria-hidden="true" />
        </Link>
      )}

      {activeRoutine && !showOtherLog ? (
        // The routine is the task; a set outside it is one tap away, not a second form competing with it.
        <button
          type="button"
          onClick={() => setShowOtherLog(true)}
          className="flex h-[52px] items-center gap-2.5 rounded-field bg-surface px-4 text-[15px] font-medium text-chalk active:bg-surface-2"
        >
          <PlusIcon className="h-[18px] w-[18px] text-blue-400" aria-hidden="true" />
          Log something else
        </button>
      ) : (
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-headline text-chalk">{activeRoutine ? 'Log something else' : 'Log a set'}</h2>
            {activeRoutine && (
              <button
                type="button"
                onClick={() => setShowOtherLog(false)}
                className="-my-2.5 -mr-2 h-11 shrink-0 rounded-full px-3 text-[15px] font-semibold text-blue-400 active:text-blue-300"
              >
                Hide
              </button>
            )}
          </div>
          <div className="mt-3">
            <WorkoutForm
              exercises={exercises ?? []}
              emptyMessage={exercises ? 'No exercises yet' : failed ? 'Couldn’t load exercises' : 'Loading exercises…'}
              // When Today failed too, the message at the top has its own Try again.
              onRetryExercises={!exercises && failed && !loadFailed ? retry : undefined}
              routines={routines}
              userId={session.user.id}
              weightUnit={weightUnit}
              lastExerciseId={ownTodaysSets.at(-1)?.exercise_id}
              onLogSet={handleLogSet}
              onError={onError}
            />
          </div>
        </Card>
      )}

      {/* Side by side, above the sets list: the daily checks are quick taps, and
          creatine is what the hourly reminder sends you here to do. */}
      {(showWaterTracker || showCreatineTracker) && (
        <div className={`grid gap-3 ${showWaterTracker && showCreatineTracker ? 'grid-cols-2' : ''}`}>
          {showWaterTracker && (
            <WaterTracker
              session={session}
              profiles={profiles}
              onError={onError}
              waterMode={waterSettings.mode}
              bottleSizeMl={waterSettings.bottleSizeMl}
              goalMl={waterSettings.goalMl}
            />
          )}
          {showCreatineTracker && (
            <CreatineTracker session={session} onError={onError} />
          )}
        </div>
      )}

      <div hidden={loadFailed && !todaysSetsLoaded} className="mt-3 flex flex-col gap-3">
        <div className="flex min-h-11 items-center justify-between gap-2 px-1">
          <h2 className="text-headline text-chalk">
            Today&apos;s sets
            {ownTodaysSets.length > 0 && (
              <span className="ml-1.5 text-[15px] font-normal text-chalk-dim tabular-nums">{ownTodaysSets.length}</span>
            )}
          </h2>
          {ownSetIds.length > 0 && (
            <div className="-mr-2 flex">
              <SelectControls selection={selection} ids={ownSetIds} />
            </div>
          )}
        </div>
        {!todaysSetsLoaded ? (
          <div aria-busy="true" className="flex flex-col gap-3">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : groupedSets.length === 0 ? (
          <Card className="p-4">
            <p className="text-[15px] text-chalk-dim">No sets logged yet today.</p>
          </Card>
        ) : (
          groupedSets.map((group) => {
            const exerciseGroups = groupSetsByExercise(group.sets)
            const todaysExpanded = expandedTodaysUserIds.has(group.userId)
            const visibleExerciseGroups = todaysExpanded
              ? exerciseGroups
              : exerciseGroups.slice(0, TODAYS_SETS_COLLAPSED_COUNT)

            return (
              <section key={group.userId} className="flex flex-col gap-3 not-last:mb-3">
                <h3 className="-mt-2 -mb-1 px-1 text-caption text-chalk-dim">{group.name}</h3>
                {visibleExerciseGroups.map((exerciseGroup) => (
                  <Card key={exerciseGroup.exerciseId} className="overflow-hidden pl-4">
                    <h4 className="pt-3 pr-4 pb-2 text-base font-semibold text-chalk">{exerciseGroup.name}</h4>
                    <ul>
                      {exerciseGroup.sets.map((set, i) => (
                        <SetRow
                          key={set.id}
                          set={set}
                          number={i + 1}
                          weightUnit={weightUnit}
                          isOwn={set.user_id === session.user.id}
                          selection={selection}
                          onOpen={() =>
                            setSetActions(({ opens }) => ({ open: true, target: { set, number: i + 1 }, opens: opens + 1 }))
                          }
                          onRepeat={() => handleRepeatSet(set)}
                        />
                      ))}
                    </ul>
                  </Card>
                ))}
                {exerciseGroups.length > TODAYS_SETS_COLLAPSED_COUNT && (
                  <button
                    type="button"
                    onClick={() => toggleTodaysExpanded(group.userId)}
                    className="h-11 self-start px-1 text-[15px] font-semibold text-blue-400 active:text-blue-300"
                  >
                    {todaysExpanded ? 'Show less' : `Show all ${exerciseGroups.length} exercises`}
                  </button>
                )}
              </section>
            )
          })
        )}
        {selectMode && selectedSetIds.size > 0 && (
          <button
            type="button"
            onClick={() => setConfirmBulkDelete(true)}
            className="h-11 w-full rounded-full bg-surface text-[15px] font-semibold text-danger active:bg-surface-2"
          >
            Delete {selectedSetIds.size} selected
          </button>
        )}
      </div>

      <SetActionsSheet
        open={setActions.open}
        target={setActions.target}
        openCount={setActions.opens}
        weightUnit={weightUnit}
        onClose={() => setSetActions((current) => ({ ...current, open: false }))}
        onRepeat={handleRepeatSet}
        onEdit={handleEditSet}
        onSaveNote={handleSaveNote}
        onDelete={handleDeleteSet}
      />

      <ConfirmModal
        open={confirmBulkDelete}
        title="Delete selected sets?"
        message={`${selectedSetIds.size} set${selectedSetIds.size === 1 ? '' : 's'} will be deleted.`}
        onConfirm={handleBulkDelete}
        onCancel={() => setConfirmBulkDelete(false)}
      />

      <UndoToast message={message} onUndo={undo} />
    </div>
  )
}

// Your own rows open the actions sheet, or toggle in select mode; repeating
// keeps its own button because it's what you tap between sets.
function SetRow({ set, number, weightUnit, isOwn, selection, onOpen, onRepeat }) {
  const saving = isSaving(set)
  const label = formatSet(set, weightUnit)
  const name = `${set.exercises.name} set ${number}, ${label}`
  const rowClasses = 'flex min-h-12 min-w-0 flex-1 items-center gap-1.5 py-1.5 text-left'
  const content = (
    <>
      <span className="w-4 shrink-0 text-caption text-chalk-dim tabular-nums">{number}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-base font-medium text-chalk tabular-nums">
          {label}
          {set.is_pr && <TrophyIcon className="h-4 w-4 shrink-0 text-amber" role="img" aria-label="New PR" />}
        </span>
        {set.note && <span className="block truncate text-caption text-chalk-dim">{set.note}</span>}
      </span>
    </>
  )

  return (
    <li
      aria-busy={saving}
      className={`flex items-center border-t border-line pr-1 transition-opacity ${saving ? 'opacity-50' : ''}`}
    >
      {!isOwn || saving ? (
        <div className={rowClasses}>{content}</div>
      ) : selection.selectMode ? (
        <label className={`${rowClasses} pr-3`}>
          {content}
          <input
            type="checkbox"
            checked={selection.selectedIds.has(set.id)}
            onChange={() => selection.toggle(set.id)}
            aria-label={`Select ${name}`}
            className="h-5 w-5 shrink-0 accent-blue-500"
          />
        </label>
      ) : (
        <>
          <button
            type="button"
            onClick={onOpen}
            aria-haspopup="dialog"
            aria-label={[name, set.is_pr && 'new PR', set.note].filter(Boolean).join(', ')}
            className={`${rowClasses} active:opacity-60`}
          >
            {content}
          </button>
          <button
            type="button"
            onClick={onRepeat}
            aria-label={`Log ${name} again`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-blue-400 active:bg-surface-2"
          >
            <RepeatIcon className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </>
      )}
    </li>
  )
}

export default Home
