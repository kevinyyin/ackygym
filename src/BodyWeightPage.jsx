import { useReducer } from 'react'
import Card from './Card'
import { formatDate, formatRecentDate, getTodayDateString } from './dateUtils'
import { roundWeight, toDisplayWeight, toStorageWeightKg } from './weightUnits'
import CalorieCalculator from './CalorieCalculator'
import { calculateCalorieTargets, inToCm, loadStoredProfile } from './calorieMath'
import TrendChart from './TrendChart'
import CalorieTracker from './CalorieTracker'
import HistoryLogSection from './HistoryLogSection'
import { useCachedState } from './pageCache'

// Compares the rounded numbers on screen, so the change always adds up.
function describeChange(latest, previous, unit) {
  const change = roundWeight(toDisplayWeight(latest.weight_kg, unit) - toDisplayWeight(previous.weight_kg, unit))
  const since = `since ${formatRecentDate(previous.date)}`
  if (change === 0) return `no change ${since}`
  return `${change < 0 ? 'down' : 'up'} ${Math.abs(change)} ${unit} ${since}`
}

function BodyWeightPage({ profiles, userId, onError, showCalorieTracker, showCalorieTracking, weightUnit: unit }) {
  const [entries, setEntries] = useCachedState('bodyWeight:entries', [])
  const [entriesLoaded, setEntriesLoaded] = useCachedState('bodyWeight:entriesLoaded', false)

  const [latestOwnEntry, previousOwnEntry] = entries.filter((entry) => entry.user_id === userId)
  const summary = !entriesLoaded
    ? '\u00a0'
    : latestOwnEntry
      ? [
          latestOwnEntry.date === getTodayDateString() ? 'Today' : formatRecentDate(latestOwnEntry.date),
          previousOwnEntry && describeChange(latestOwnEntry, previousOwnEntry, unit),
        ]
          .filter(Boolean)
          .join(', ')
      : 'Nothing logged yet'
  // Last 30 entries, oldest first (entries arrive newest first). The full
  // history chart is still a tap on your name in the History list.
  const ownTrend = entries
    .filter((entry) => entry.user_id === userId)
    .slice(0, 30)
    .reverse()
    .map((entry) => ({ date: formatDate(entry.date), value: toDisplayWeight(entry.weight_kg, unit) }))

  // The calculator saves its inputs to localStorage, which can't re-render this
  // page by itself; this does, so the target below follows what's typed.
  const [, rereadProfile] = useReducer((n) => n + 1, 0)
  let calorieTarget = null
  if (latestOwnEntry) {
    const stored = loadStoredProfile(userId)
    const storedHeightUnit = stored.heightUnit ?? (unit === 'kg' ? 'cm' : 'in')
    const heightCm = stored.height
      ? storedHeightUnit === 'cm'
        ? Number(stored.height)
        : inToCm(Number(stored.height))
      : NaN
    const ageNum = Number(stored.age)
    if (heightCm > 0 && ageNum > 0) {
      calorieTarget = calculateCalorieTargets({
        weightKg: latestOwnEntry.weight_kg,
        heightCm,
        age: ageNum,
        sex: stored.sex ?? 'female',
        activityLevel: stored.activityLevel ?? 'sedentary',
        goal: stored.goal ?? 'maintain',
      }).target
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <HistoryLogSection
        profiles={profiles}
        userId={userId}
        onError={onError}
        tableName="body_weights"
        valueColumn="weight_kg"
        logLabel="Log weight"
        placeholder={`Weight (${unit})`}
        inputProps={{ min: 0, step: 0.1, inputMode: 'decimal' }}
        parseInput={(v) => toStorageWeightKg(v, unit)}
        formatValue={(raw) => toDisplayWeight(raw, unit)}
        unitSuffix={unit}
        emptyLogMessage="No body weight logged yet."
        onEntriesChange={(data) => {
          setEntries(data)
          setEntriesLoaded(true)
        }}
        chartLabel="Weight"
        renderSummary={(openLog) => (
          <Card className="p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-display tabular-nums text-chalk">
                {latestOwnEntry ? toDisplayWeight(latestOwnEntry.weight_kg, unit) : '—'}
                <span className="ml-1.5 text-[17px] font-normal tracking-normal text-chalk-dim">{unit}</span>
              </p>
              <button
                type="button"
                onClick={openLog}
                aria-haspopup="dialog"
                className="h-11 shrink-0 rounded-full bg-blue-500 px-5 text-base font-semibold text-onblue active:bg-blue-600"
              >
                Log weight
              </button>
            </div>
            <p className="mt-1 text-caption text-chalk-dim">{summary}</p>
            {ownTrend.length > 1 && (
              <TrendChart
                minimal
                className="mt-4 h-40 w-full"
                data={ownTrend}
                formatTooltip={(value) => [`${value} ${unit}`, 'Weight']}
              />
            )}
          </Card>
        )}
      />

      {showCalorieTracker && (
        <CalorieCalculator userId={userId} latestWeightKg={latestOwnEntry?.weight_kg} unit={unit} onProfileSaved={rereadProfile} />
      )}

      {showCalorieTracking && (
        <CalorieTracker profiles={profiles} userId={userId} target={calorieTarget} onError={onError} />
      )}
    </div>
  )
}

export default BodyWeightPage
