import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import Card from './Card'
import { groupByUser } from './groupByUser'
import { getTodayDateString, formatDate, formatRecentDate } from './dateUtils'
import { isPositiveNumber } from './validation'
import { ChevronRightIcon } from './icons'
import Button from './Button'
import Sheet from './Sheet'
import ConfirmDeleteButton from './ConfirmDeleteButton'
import Skeleton from './Skeleton'
import { useCachedState } from './pageCache'
import HistoryChartModal from './HistoryChartModal'
import { useLoadRetry } from './useLoadRetry'
import { fetchAll } from './fetchAll'
import LoadError from './LoadError'

const COLLAPSED_COUNT = 3

// Shared by CalorieTracker.jsx and BodyWeightPage.jsx — both used to
// duplicate this entire log/edit/delete/history-list block verbatim aside
// from table/column names and weight's extra unit dimension.
function HistoryLogSection({
  profiles,
  userId,
  onError,
  tableName,
  valueColumn,
  logLabel,
  placeholder,
  inputProps,
  parseInput,
  formatValue,
  unitSuffix,
  emptyLogMessage,
  onEntriesChange,
  chartLabel,
  chartTarget,
  // Calories add up over a day; body weight replaces the day's value.
  accumulate = false,
  // Given (openLog) => node, replaces the inline log card: logging then opens a sheet.
  renderSummary,
}) {
  const [entries, setEntries] = useCachedState(`history:${tableName}:entries`, [])
  const [entriesLoaded, setEntriesLoaded] = useCachedState(`history:${tableName}:entriesLoaded`, false)
  const [inputValue, setInputValue] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const { failed, version, fail, retry } = useLoadRetry()
  const [chartGroup, setChartGroup] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  // An add that reported an error may have been saved all the same: { date, value, total }.
  const unsureAddRef = useRef(null)
  const [logOpen, setLogOpen] = useState(false)
  // The entry is kept after closing so the exit animation still shows it.
  const [editing, setEditing] = useState({ open: false, entry: null })
  const [draftValue, setDraftValue] = useState('')
  const [expandedUserId, setExpandedUserId] = useState(null)
  const [dateFilter, setDateFilter] = useState('')

  useEffect(() => {
    async function fetchEntries() {
      const { data, error } = await fetchAll(() =>
        supabase.from(tableName).select(`id, user_id, date, ${valueColumn}`)
      )

      if (error) {
        onError(error.message)
        fail()
        return
      }
      data.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      setEntries(data)
      setEntriesLoaded(true)
      onEntriesChange?.(data)
    }

    fetchEntries()
    // tableName/valueColumn/onEntriesChange are fixed for the
    // lifetime of a given call site (a page never switches which table it
    // logs), so they're deliberately excluded to avoid an unstable-callback
    // identity (onEntriesChange) causing a refetch loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, version, onError, fail])

  async function handleSubmit(e) {
    e.preventDefault()
    if (submittingRef.current) return

    const value = parseInput(inputValue)
    if (!isPositiveNumber(value)) return

    submittingRef.current = true
    onError('')
    setSubmitting(true)

    const today = getTodayDateString()
    let total = value
    let error = null
    let alreadySaved = false
    if (accumulate) {
      // ponytail: read-then-write, so two adds landing at the same instant
      // could drop one; move to a Postgres increment RPC if that ever bites.
      const { data, error: readError } = await supabase
        .from(tableName)
        .select(valueColumn)
        .eq('user_id', userId)
        .eq('date', today)
        .maybeSingle()
      error = readError
      const stored = Number(data?.[valueColumn] ?? 0)
      total += stored
      const unsure = unsureAddRef.current
      alreadySaved = !error && unsure?.date === today && unsure.value === value && unsure.total === stored
    }
    if (!error && !alreadySaved) {
      ;({ error } = await supabase
        .from(tableName)
        .upsert({ user_id: userId, date: today, [valueColumn]: total }, { onConflict: 'user_id,date' }))
      unsureAddRef.current = error ? { date: today, value, total } : null
    }
    if (alreadySaved) unsureAddRef.current = null

    submittingRef.current = false
    setSubmitting(false)

    if (error) {
      onError(error.message)
      setRefreshKey((k) => k + 1)
      return
    }

    setInputValue('')
    setLogOpen(false)
    setRefreshKey((k) => k + 1)
  }

  async function handleDelete(entryId) {
    closeEdit()
    onError('')
    const { error } = await supabase.from(tableName).delete().eq('id', entryId)
    if (error) {
      onError(error.message)
      return
    }
    setRefreshKey((k) => k + 1)
  }

  function startEdit(entry) {
    setEditing({ open: true, entry })
    setDraftValue(String(formatValue(entry[valueColumn])))
  }

  function closeEdit() {
    setEditing((current) => ({ ...current, open: false }))
  }

  async function saveEdit(e) {
    e.preventDefault()
    const { entry } = editing
    const value = parseInput(draftValue)
    if (!isPositiveNumber(value)) return
    // Untouched: saving would only round the stored value to what's on screen.
    if (draftValue === String(formatValue(entry[valueColumn]))) return closeEdit()

    onError('')
    const { error } = await supabase.from(tableName).update({ [valueColumn]: value }).eq('id', entry.id)

    if (error) {
      onError(error.message)
      return
    }
    closeEdit()
    setRefreshKey((k) => k + 1)
  }

  function toggleExpanded(id) {
    setExpandedUserId((current) => (current === id ? null : id))
    setDateFilter('')
  }

  const groupedEntries = groupByUser(entries, profiles, userId, 'entries')
  const normalizedDateFilter = dateFilter.trim()

  const inputClasses =
    'h-11 w-full min-w-0 rounded-field bg-surface-2 px-4 text-base text-chalk placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none'

  const rowClasses = 'flex min-h-12 w-full items-center gap-2 pr-4 text-left text-base tabular-nums'
  const sheetFieldClasses =
    'h-14 w-full min-w-0 rounded-field bg-surface-2 px-4 text-[22px] font-semibold tabular-nums text-chalk focus:ring-2 focus:ring-blue-500 focus:outline-none'

  return (
    <>
      {renderSummary ? (
        renderSummary(() => setLogOpen(true))
      ) : (
        <Card className="p-4">
          <h2 className="text-headline text-chalk">{logLabel}</h2>
          <form onSubmit={handleSubmit} className="mt-3 flex gap-2">
            <input
              type="number"
              {...inputProps}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={placeholder}
              aria-label={placeholder}
              required
              className={inputClasses}
            />
            <button
              type="submit"
              disabled={submitting}
              className="h-11 shrink-0 rounded-full bg-blue-500 px-5 text-[15px] font-semibold text-onblue active:bg-blue-600 disabled:opacity-40"
            >
              {submitting ? 'Saving…' : accumulate ? 'Add' : 'Log'}
            </button>
          </form>
        </Card>
      )}

      <div className="mt-2 flex flex-col gap-3">
        <h2 className="px-1 text-headline text-chalk">History</h2>
        {!entriesLoaded && failed ? (
          <LoadError what={`the ${chartLabel.toLowerCase()} history`} onRetry={retry} />
        ) : !entriesLoaded ? (
          <div aria-busy="true" className="flex flex-col gap-3">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : groupedEntries.length === 0 ? (
          <Card className="p-4">
            <p className="text-[15px] text-chalk-dim">{emptyLogMessage}</p>
          </Card>
        ) : (
          groupedEntries.map((group) => {
            const expanded = expandedUserId === group.userId
            const visibleEntries = expanded
              ? group.entries.filter((entry) => entry.date.includes(normalizedDateFilter))
              : group.entries.slice(0, COLLAPSED_COUNT)

            return (
              <Card key={group.userId} className="divide-y divide-line overflow-hidden pl-4">
                <button
                  type="button"
                  onClick={() => setChartGroup(group)}
                  aria-haspopup="dialog"
                  className="flex min-h-12 w-full items-center justify-between gap-2 pr-4 text-left active:opacity-60"
                >
                  <span className="min-w-0 truncate text-base font-semibold text-chalk">{group.name}</span>
                  <span className="shrink-0 text-base text-blue-400">Chart</span>
                </button>
                {expanded && (
                  <div className="py-2 pr-4">
                    <input
                      type="text"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      placeholder="Filter by date (e.g. 2026-03)"
                      aria-label="Filter by date"
                      autoComplete="off"
                      className={inputClasses}
                    />
                  </div>
                )}
                {visibleEntries.length === 0 ? (
                  <p className="py-3 pr-4 text-[15px] text-chalk-dim">No entries match “{normalizedDateFilter}”.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {visibleEntries.map((entry) => {
                      const date = formatRecentDate(entry.date)
                      const value = `${formatValue(entry[valueColumn])} ${unitSuffix}`
                      return (
                        <li key={entry.id}>
                          {entry.user_id === userId ? (
                            <button
                              type="button"
                              onClick={() => startEdit(entry)}
                              aria-haspopup="dialog"
                              aria-label={`Edit ${date}, ${value}`}
                              className={`${rowClasses} active:opacity-60`}
                            >
                              <span className="flex-1 text-chalk-dim">{date}</span>
                              <span className="font-medium text-chalk">{value}</span>
                              <ChevronRightIcon className="h-4 w-4 text-chalk-dim" aria-hidden="true" />
                            </button>
                          ) : (
                            <div className={rowClasses}>
                              <span className="flex-1 text-chalk-dim">{date}</span>
                              <span className="font-medium text-chalk">{value}</span>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {group.entries.length > COLLAPSED_COUNT && (
                  <button
                    type="button"
                    onClick={() => toggleExpanded(group.userId)}
                    aria-expanded={expanded}
                    className="flex min-h-12 w-full items-center pr-4 text-left text-base font-semibold text-blue-400 active:text-blue-300"
                  >
                    {expanded ? 'Show less' : `Show all ${group.entries.length}`}
                  </button>
                )}
              </Card>
            )
          })
        )}
      </div>

      <Sheet open={logOpen} onClose={() => setLogOpen(false)} title={logLabel}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-caption text-chalk-dim">
            {placeholder}
            <input
              data-autofocus
              type="number"
              {...inputProps}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              required
              className={sheetFieldClasses}
            />
          </label>
          <Button type="submit" variant="accent" loading={submitting} disabled={!isPositiveNumber(parseInput(inputValue))}>
            Save
          </Button>
        </form>
      </Sheet>

      <Sheet
        open={editing.open}
        onClose={closeEdit}
        title={editing.entry && formatDate(editing.entry.date, { year: true })}
      >
        {editing.entry && (
          <form onSubmit={saveEdit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-caption text-chalk-dim">
              {chartLabel} ({unitSuffix})
              <input
                type="number"
                {...inputProps}
                value={draftValue}
                onChange={(e) => setDraftValue(e.target.value)}
                required
                className={sheetFieldClasses}
              />
            </label>
            <Button type="submit" variant="accent" disabled={!isPositiveNumber(parseInput(draftValue))}>
              Save
            </Button>
            <ConfirmDeleteButton
              key={editing.entry.id}
              onConfirm={() => handleDelete(editing.entry.id)}
              label={`${formatDate(editing.entry.date, { year: true })} entry`}
              armedChildren="Tap again to delete"
              className="h-[52px] w-full rounded-full bg-surface-2 text-[17px] font-semibold"
              idleClassName="text-danger"
            >
              Delete entry
            </ConfirmDeleteButton>
          </form>
        )}
      </Sheet>

      <HistoryChartModal
        group={chartGroup}
        getValue={(entry) => formatValue(entry[valueColumn])}
        formatTooltip={(value) => [`${value} ${unitSuffix}`, chartLabel]}
        referenceValue={chartGroup?.userId === userId ? chartTarget : null}
        onClose={() => setChartGroup(null)}
      />
    </>
  )
}

export default HistoryLogSection
