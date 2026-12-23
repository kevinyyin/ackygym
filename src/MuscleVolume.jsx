import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import Card from './Card'
import SegmentedControl from './SegmentedControl'
import MuscleBodyMap from './MuscleBodyMap'
import { sortMuscleGroups } from './muscleGroupOrder'
import { getDateDaysAgoString } from './dateUtils'
import Skeleton from './Skeleton'
import { usePersistedState } from './usePersistedState'
import { useLoadRetry } from './useLoadRetry'
import LoadError from './LoadError'

const RANGE_OPTIONS = [
  { days: 7, pillLabel: '7D', summaryLabel: 'last 7 days' },
  { days: 14, pillLabel: '2W', summaryLabel: 'last 2 weeks' },
  { days: 30, pillLabel: '1M', summaryLabel: 'last month' },
]
const RANGE_SEGMENTS = RANGE_OPTIONS.map((o) => ({ key: o.days, label: o.pillLabel }))

function aggregateVolume(sets) {
  const byMuscle = new Map()

  for (const set of sets) {
    for (const m of set.exercises?.exercise_muscles ?? []) {
      if (!byMuscle.has(m.muscle)) {
        byMuscle.set(m.muscle, {
          name: m.muscle,
          label: m.muscle_groups?.label ?? m.muscle,
          primarySets: 0,
          secondarySets: 0,
        })
      }
      const entry = byMuscle.get(m.muscle)
      if (m.role === 'primary') entry.primarySets += 1
      else entry.secondarySets += 1
    }
  }

  return sortMuscleGroups([...byMuscle.values()])
}

function MuscleVolume({ userId, setsVersion, onError }) {
  const [rangeDays, setRangeDays] = usePersistedState('gym-tracker:muscle-volume-range-days', 7, (days) =>
    RANGE_OPTIONS.some((o) => o.days === days)
  )
  const [sets, setSets] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const { failed, version, fail, retry } = useLoadRetry()

  useEffect(() => {
    let cancelled = false

    async function load() {
      const cutoff = getDateDaysAgoString(rangeDays - 1)

      const { data, error } = await supabase
        .from('sets')
        .select('id, workouts!inner(date), exercises(exercise_muscles(muscle, role, muscle_groups(label)))')
        .eq('user_id', userId)
        .gte('workouts.date', cutoff)

      if (cancelled) return

      if (error) {
        onError(error.message)
        fail()
        return
      }

      setSets(data)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [userId, rangeDays, setsVersion, version, onError, fail])

  // The old range's numbers must not stand under the new range's name while it loads, or if it can't.
  function changeRange(days) {
    if (days === rangeDays) return
    setSets(null)
    setRangeDays(days)
    retry()
  }

  // From the sets, not the workouts table: a day whose sets were all deleted still has a workout row.
  const workoutCount = new Set(sets?.map((set) => set.workouts.date)).size
  const volume = sets === null ? [] : aggregateVolume(sets)
  const volumeByCount = [...volume].sort(
    (a, b) => b.primarySets + b.secondarySets - (a.primarySets + a.secondarySets)
  )
  const bodyMapMuscles = volume.map((v) => ({
    muscle: v.name,
    role: v.primarySets > 0 ? 'primary' : 'secondary',
  }))
  const summaryLabel = RANGE_OPTIONS.find((o) => o.days === rangeDays).summaryLabel

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-headline text-chalk">Muscle volume</h2>
        <div className="w-40 shrink-0">
          <SegmentedControl
            segments={RANGE_SEGMENTS}
            value={rangeDays}
            onChange={changeRange}
            layoutId="seg-volume-range"
          />
        </div>
      </div>

      {sets && (
        <p className="mt-1 text-[15px] text-chalk-dim">
          <span className="font-semibold tabular-nums text-chalk">{workoutCount}</span>{' '}
          {workoutCount === 1 ? 'workout' : 'workouts'} · {summaryLabel}
        </p>
      )}

      {sets === null && failed ? (
        <LoadError what="your muscle volume" onRetry={retry} />
      ) : sets === null ? (
        <div aria-busy="true" className="mt-3 flex flex-col gap-2">
          <span className="sr-only">Loading</span>
          <Skeleton tone="surface-2" className="h-11 rounded-field" />
          <Skeleton tone="surface-2" className="h-11 rounded-field" />
        </div>
      ) : volume.length === 0 ? (
        <p className="mt-4 text-[15px] text-chalk-dim">No sets logged in this period.</p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="mt-4 h-11 w-full rounded-full bg-surface-2 text-[15px] font-semibold text-chalk-dim active:text-chalk"
          >
            {expanded ? 'Hide breakdown' : 'Show breakdown'}
          </button>

          {expanded && (
            <>
              <div className="mt-3">
                <MuscleBodyMap muscles={bodyMapMuscles} />
              </div>

              <ul className="mt-4 flex flex-col divide-y divide-line">
                {volumeByCount.map((v) => {
                  const total = v.primarySets + v.secondarySets
                  return (
                    <li key={v.name} className="flex items-center justify-between gap-2 py-2.5">
                      <span className="text-[15px] text-chalk">{v.label}</span>
                      <span className="text-[15px] tabular-nums text-chalk-dim">
                        {total} {total === 1 ? 'set' : 'sets'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </>
      )}
    </Card>
  )
}

export default MuscleVolume
