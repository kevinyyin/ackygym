import { useEffect, useRef, useState } from 'react'
import { groupByMuscle } from './exerciseGrouping'

const DEFAULT_INPUT_CLASSES =
  'w-full rounded-md border border-line bg-surface-2 px-4 py-3 font-body text-base text-chalk placeholder:text-chalk-dim focus:border-blue-500 focus:outline-none'

// A searchable exercise dropdown: types like a text field but behaves like a
// <select>, so long exercise lists don't need to be scrolled through to find
// one by name. `value`/`onChange` mirror a native select (id as a string).
function ExercisePicker({
  exercises,
  value,
  onChange,
  placeholder = 'Search exercises',
  emptyMessage = 'No exercises yet',
  inputClassName = DEFAULT_INPUT_CLASSES,
}) {
  const selected = exercises.find((ex) => ex.id === Number(value)) ?? null
  const [search, setSearch] = useState(selected?.name ?? '')
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  // Resync the search text when the selected id changes externally (e.g. a
  // routine switch), without clobbering what the user is actively typing.
  const [syncedValue, setSyncedValue] = useState(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    setSearch(selected?.name ?? '')
  }

  // Closing without a pick puts the selected name back: leftover search text
  // would show one exercise while the form logs another.
  const selectedName = selected?.name ?? ''
  function close() {
    setOpen(false)
    setSearch(selectedName)
  }

  useEffect(() => {
    if (!open) return

    function handlePointerDown(e) {
      if (rootRef.current?.contains(e.target)) return
      setOpen(false)
      setSearch(selectedName)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open, selectedName])

  // The field opens holding the current pick; that isn't a search, so list everything.
  const normalized = search === selectedName ? '' : search.trim().toLowerCase()
  const filtered = normalized
    ? exercises.filter((ex) => ex.name.toLowerCase().includes(normalized))
    : exercises
  const groups = groupByMuscle(filtered, (ex) => ex)

  function selectExercise(exercise) {
    setSearch(exercise.name)
    setOpen(false)
    onChange(String(exercise.id))
  }

  function handleKeyDown(e) {
    if (e.key !== 'Enter' || !open) return
    e.preventDefault() // would submit the form with the previous exercise
    if (!normalized) return close()
    const match = filtered.find((ex) => ex.name.toLowerCase() === normalized) ?? groups[0]?.items[0]
    if (match) selectExercise(match)
  }

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      // Tabbing away only: with no relatedTarget it's the iOS keyboard being
      // dismissed, often to see more of the list.
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      <input
        type="text"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value)
          setOpen(true)
        }}
        onFocus={(e) => {
          e.target.select()
          setOpen(true)
        }}
        onKeyDown={handleKeyDown}
        placeholder={exercises.length === 0 ? emptyMessage : placeholder}
        disabled={exercises.length === 0}
        autoComplete="off"
        className={inputClassName}
      />
      {open && exercises.length > 0 && (
        <div className="absolute top-full left-0 z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-field bg-surface-2 py-1 shadow-[0_10px_30px_var(--shadow-tint)]">
          {groups.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-chalk-dim">No matches</p>
          ) : (
            groups.map((group) => (
              <div key={group.key}>
                <p className="px-4 pt-3 pb-1 text-caption text-chalk-dim">
                  {group.label}
                </p>
                {group.items.map((exercise) => (
                  <button
                    key={exercise.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectExercise(exercise)}
                    className={`block min-h-11 w-full truncate px-4 text-left text-[15px] hover:bg-surface active:bg-surface ${
                      exercise.id === selected?.id ? 'font-semibold text-blue-400' : 'text-chalk'
                    }`}
                  >
                    {exercise.name}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default ExercisePicker
