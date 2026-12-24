import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import Sheet from './Sheet'
import { displayName } from './displayName'
import { getTodayDateString } from './dateUtils'
import WaterBottle from './WaterBottle'
import ConfirmDeleteButton from './ConfirmDeleteButton'
import { formatBottles } from './waterUnits'
import { useCachedState } from './pageCache'
import { useLoadRetry } from './useLoadRetry'
import { useReopenCount } from './useReopenCount'
import LoadError from './LoadError'

const QUICK_ADD_ML = [250, 500, 750]
// String ids are optimistic entries still saving (see handleAdd).
const isSaving = (log) => typeof log.id === 'string'
const QUICK_ADD_BOTTLE_FRACTIONS = [
  { fraction: 0.5, label: '+½' },
  { fraction: 1, label: '+1' },
  { fraction: 2, label: '+2' },
]

function WaterTracker({ session, profiles, onError, waterMode, bottleSizeMl, goalMl }) {
  const isBottles = waterMode === 'bottles'
  // Date-scoped and fixed per mount, like Home's today's sets.
  const [today] = useState(getTodayDateString)
  const [logs, setLogs] = useCachedState(`water:logs:${today}`, [])
  // Until the first load lands, an empty list says nothing about what was drunk.
  const [loaded, setLoaded] = useCachedState(`water:loaded:${today}`, false)
  const [refreshKey, setRefreshKey] = useState(0)
  const { failed, version, fail, retry } = useLoadRetry()
  const loadFailed = failed && !loaded
  // Temp ids this mount is still saving; a cached temp entry from an earlier
  // mount can't be swapped for its real row any more, so a refetch drops it.
  const savingIdsRef = useRef(new Set())
  // Goes up with every write, so a fetch that overlapped one is known to be out of date.
  const writesRef = useRef(0)
  const reopenCount = useReopenCount()
  const [customValue, setCustomValue] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    async function fetchLogs() {
      const writes = writesRef.current
      const { data, error } = await supabase
        .from('water_logs')
        .select('id, user_id, amount_ml, created_at')
        .eq('date', today)
        .order('created_at')

      if (error) {
        onError(error.message)
        fail()
        return
      }
      if (writesRef.current !== writes) {
        setRefreshKey((k) => k + 1)
        return
      }
      setLogs((current) => [...data, ...current.filter((log) => savingIdsRef.current.has(log.id))])
      setLoaded(true)
    }

    fetchLogs()
  }, [refreshKey, version, reopenCount, today, onError, fail, setLogs, setLoaded])

  // Takes `removed` out of the bottle first and saves after; a failed save puts
  // them back, and refetches in case it landed after all.
  async function remove(removed, query) {
    onError('')
    setLogs((current) => current.filter((log) => !removed.includes(log)))
    writesRef.current += 1
    const { error } = await query
    writesRef.current += 1
    if (error) {
      onError(error.message)
      setLogs((current) => {
        const ids = new Set(current.map((log) => log.id))
        return [...current, ...removed.filter((log) => !isSaving(log) && !ids.has(log.id))].sort(
          (a, b) => new Date(a.created_at) - new Date(b.created_at)
        )
      })
      setRefreshKey((k) => k + 1)
    }
  }

  async function handleAdd(amountMl) {
    onError('')
    const tempId = `saving-${crypto.randomUUID()}`
    savingIdsRef.current.add(tempId)
    setLogs((current) => [
      ...current,
      { id: tempId, user_id: session.user.id, amount_ml: amountMl, created_at: new Date().toISOString() },
    ])
    const { data, error } = await supabase
      .from('water_logs')
      .insert({ user_id: session.user.id, amount_ml: amountMl, date: today })
      .select('id, user_id, amount_ml, created_at')
      .single()
    savingIdsRef.current.delete(tempId)
    writesRef.current += 1
    setLogs((current) =>
      error
        ? current.filter((log) => log.id !== tempId)
        : // A refetch may have brought the saved row already.
          current.filter((log) => log.id !== data.id).map((log) => (log.id === tempId ? data : log))
    )
    if (error) {
      onError(error.message)
      // It may have been saved all the same.
      setRefreshKey((k) => k + 1)
    }
  }

  function handleCustomAdd(e) {
    e.preventDefault()
    const amount = Number(customValue)
    if (!amount || amount <= 0) return
    handleAdd(isBottles ? Math.round(amount * bottleSizeMl) : amount)
    setCustomValue('')
  }

  const ownLogs = logs.filter((log) => log.user_id === session.user.id)
  const lastOwnLog = ownLogs[ownLogs.length - 1]

  function handleUndo() {
    // An entry still saving has no id to delete yet; the button is disabled meanwhile.
    if (!lastOwnLog || isSaving(lastOwnLog)) return
    return remove([lastOwnLog], supabase.from('water_logs').delete().eq('id', lastOwnLog.id))
  }

  function handleClear() {
    return remove(ownLogs, supabase.from('water_logs').delete().eq('user_id', session.user.id).eq('date', today))
  }

  const profileByUserId = Object.fromEntries(profiles.map((p) => [p.id, p]))

  const totalsByUserId = new Map()
  for (const log of logs) {
    totalsByUserId.set(
      log.user_id,
      (totalsByUserId.get(log.user_id) || 0) + Number(log.amount_ml)
    )
  }

  const ownTotalMl = totalsByUserId.get(session.user.id) || 0
  const ownProgress = Math.min(ownTotalMl / goalMl, 1)

  const otherTotals = [...totalsByUserId.entries()]
    .filter(([userId]) => userId !== session.user.id)
    .map(([userId, totalMl]) => ({
      userId,
      name: profileByUserId[userId] ? displayName(profileByUserId[userId]) : '…',
      totalMl,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  const quickAdds = isBottles
    ? QUICK_ADD_BOTTLE_FRACTIONS.map(({ fraction, label }) => ({ key: fraction, ml: Math.round(bottleSizeMl * fraction), label }))
    : QUICK_ADD_ML.map((ml) => ({ key: ml, ml, label: `+${ml}` }))

  const totalLabel = isBottles
    ? `${formatBottles(ownTotalMl, bottleSizeMl)} of ${formatBottles(goalMl, bottleSizeMl)} bottles`
    : `${ownTotalMl} of ${goalMl} ml`

  // A compact tile beside Creatine on Today; the full controls open in a sheet.
  return (
    <>
      <button
        type="button"
        onClick={loadFailed ? retry : () => setOpen(true)}
        aria-haspopup={loadFailed ? undefined : 'dialog'}
        className="flex flex-col justify-center gap-0.5 rounded-card bg-surface p-4 text-left active:bg-surface-2"
      >
        <span className="text-base font-medium text-chalk">Water</span>
        <span className="text-caption text-chalk-dim tabular-nums">
          {loadFailed ? (
            <>
              Couldn’t load. <span className="text-blue-400">Try again</span>
            </>
          ) : !loaded ? (
            'Loading…'
          ) : ownProgress >= 1 ? (
            'Goal reached'
          ) : (
            totalLabel
          )}
        </span>
        <span aria-hidden="true" className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-2">
          <span className="block h-full rounded-full bg-blue-500 transition-[width]" style={{ width: `${ownProgress * 100}%` }} />
        </span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Water">
        {loadFailed && <LoadError what="today’s water" onRetry={retry} />}
        <div hidden={loadFailed}>
          <div className="flex items-center gap-4">
            <WaterBottle progress={ownProgress} className="h-32 w-20 shrink-0" />
            <div className="min-w-0">
              <p className="text-display tabular-nums text-chalk">
                {!loaded ? '–' : isBottles ? formatBottles(ownTotalMl, bottleSizeMl) : ownTotalMl}
                <span className="ml-1.5 text-[17px] font-normal tracking-normal text-chalk-dim">
                  / {isBottles ? `${formatBottles(goalMl, bottleSizeMl)} bottles` : `${goalMl} ml`}
                </span>
              </p>
              <p className="mt-1 text-caption text-chalk-dim">
                {!loaded ? 'Loading…' : ownProgress >= 1 ? 'Goal reached' : `${Math.round(ownProgress * 100)}% of today’s goal`}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2">
            {quickAdds.map(({ key, ml, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => handleAdd(ml)}
                aria-label={`Add ${isBottles ? `${key} bottle${key === 2 ? 's' : ''}` : `${ml} ml`}`}
                className="h-11 rounded-full bg-surface-2 text-[15px] font-semibold tabular-nums text-chalk"
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleCustomAdd} className="mt-2 flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              min={isBottles ? '0.1' : '1'}
              step={isBottles ? '0.1' : '1'}
              value={customValue}
              onChange={(e) => setCustomValue(e.target.value)}
              placeholder={isBottles ? 'Custom, bottles' : 'Custom, ml'}
              aria-label={isBottles ? 'Custom amount in bottles' : 'Custom amount in ml'}
              required
              className="h-11 w-full min-w-0 rounded-field bg-surface-2 px-4 text-base tabular-nums text-chalk placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="h-11 shrink-0 rounded-full bg-blue-500 px-6 text-[15px] font-semibold text-onblue active:bg-blue-600"
            >
              Add
            </button>
          </form>

          <div className="-mx-3 mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!lastOwnLog || isSaving(lastOwnLog)}
              aria-label="Undo last water entry"
              className="h-11 rounded-full px-3 text-[15px] font-semibold text-blue-400 active:text-blue-300 disabled:opacity-40"
            >
              Undo last
            </button>
            <ConfirmDeleteButton
              onConfirm={handleClear}
              disabled={ownTotalMl === 0}
              idleLabel="Clear today's water"
              armedLabel="Tap again to confirm clearing today's water"
              armedChildren="Tap again to clear"
              className="h-11 rounded-full px-3 text-[15px] font-semibold disabled:opacity-40"
              idleClassName="text-danger"
            >
              Clear today
            </ConfirmDeleteButton>
          </div>

          {otherTotals.length > 0 && (
            <ul className="mt-2 flex flex-col gap-2 border-t border-line pt-4">
              {otherTotals.map((entry) => (
                <li key={entry.userId} className="flex items-center justify-between gap-2">
                  <span className="text-[15px] text-chalk-dim">{entry.name}</span>
                  <span className="text-[15px] tabular-nums text-chalk">
                    {isBottles
                      ? `${formatBottles(entry.totalMl, bottleSizeMl)} / ${formatBottles(goalMl, bottleSizeMl)} bottles`
                      : `${entry.totalMl} / ${goalMl} ml`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    </>
  )
}

export default WaterTracker
