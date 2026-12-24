import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { getTodayDateString } from './dateUtils'
import { useCachedState } from './pageCache'
import { useLoadRetry } from './useLoadRetry'
import { useReopenCount } from './useReopenCount'

// One row per user per day in creatine_logs means "took it today".
function CreatineTracker({ session, onError }) {
  // Date-scoped and fixed per mount, like Home's today's sets.
  const [today] = useState(getTodayDateString)
  const [takenUserIds, setTakenUserIds] = useCachedState(`creatine:taken:${today}`, new Set())
  // Until the first load lands, an empty list doesn't mean it wasn't taken.
  const [loaded, setLoaded] = useCachedState(`creatine:loaded:${today}`, false)
  const [refreshKey, setRefreshKey] = useState(0)
  const { failed, version, fail, retry } = useLoadRetry()
  // A second tap while the first save is in flight is ignored, so an insert
  // and a delete can never land out of order.
  const savingRef = useRef(false)
  // Goes up with every tap, so a fetch that overlapped one is known to be out of date.
  const tapsRef = useRef(0)
  const reopenCount = useReopenCount()

  useEffect(() => {
    async function fetchLogs() {
      const taps = tapsRef.current
      const { data, error } = await supabase
        .from('creatine_logs')
        .select('user_id')
        .eq('date', today)

      if (error) {
        onError(error.message)
        fail()
        return
      }
      if (tapsRef.current !== taps) return
      setTakenUserIds(new Set(data.map((log) => log.user_id)))
      setLoaded(true)
    }

    fetchLogs()
  }, [refreshKey, version, reopenCount, today, onError, fail, setTakenUserIds, setLoaded])

  const taken = takenUserIds.has(session.user.id)

  // The check flips at once; a failed save flips it back, and refetches in case it landed after all.
  async function handleToggle() {
    if (savingRef.current) return
    savingRef.current = true
    tapsRef.current += 1
    onError('')
    const userId = session.user.id
    const show = (isTaken) =>
      setTakenUserIds((current) => {
        const next = new Set(current)
        if (isTaken) next.add(userId)
        else next.delete(userId)
        return next
      })
    show(!taken)
    const { error } = taken
      ? await supabase.from('creatine_logs').delete().eq('user_id', userId).eq('date', today)
      : await supabase.from('creatine_logs').insert({ user_id: userId, date: today })
    savingRef.current = false

    // 23505: already logged, on another device. That is what the tap asked for.
    if (error && error.code !== '23505') {
      onError(error.message)
      show(taken)
      setRefreshKey((k) => k + 1)
    }
  }

  if (!loaded) {
    return (
      <button
        type="button"
        onClick={retry}
        disabled={!failed}
        className="flex flex-col justify-center gap-0.5 rounded-card bg-surface p-4 text-left active:bg-surface-2"
      >
        <span className="text-base font-medium text-chalk">Creatine</span>
        <span className="text-caption text-chalk-dim">
          {failed ? (
            <>
              Couldn’t load. <span className="text-blue-400">Try again</span>
            </>
          ) : (
            'Loading…'
          )}
        </span>
        <span aria-hidden="true" className="mt-2 h-1 w-full rounded-full bg-surface-2" />
      </button>
    )
  }

  // Laid out like the Water tile beside it on Today; the whole tile is the checkbox.
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={taken}
      onClick={handleToggle}
      className="flex flex-col justify-center gap-0.5 rounded-card bg-surface p-4 text-left active:bg-surface-2"
    >
      <span className="text-base font-medium text-chalk">Creatine</span>
      <span className="text-caption text-chalk-dim">{taken ? 'Taken today' : 'Not yet today'}</span>
      <span aria-hidden="true" className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-2">
        <span className={`block h-full rounded-full bg-blue-500 transition-[width] ${taken ? 'w-full' : 'w-0'}`} />
      </span>
    </button>
  )
}

export default CreatineTracker
