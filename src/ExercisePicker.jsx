import { useEffect, useRef, useState } from 'react'
import { normalizeExerciseName } from './normalizeExerciseName'
import { searchGroups } from './searchExercises'

const DEFAULT_INPUT_CLASSES =
  'w-full rounded-md border border-line bg-surface-2 px-4 py-3 font-body text-base text-chalk placeholder:text-chalk-dim focus:border-blue-500 focus:outline-none'

// Stops the click that the current press turns into, and a double tap's second.
// Later presses work as normal, and so does the keyboard (its clicks have detail 0).
function swallowClick() {
  const pressedAt = Date.now()
  const stop = (e) => {
    if (e.detail === 0) return
    e.preventDefault()
    e.stopPropagation()
  }
  const release = () => {
    if (Date.now() - pressedAt < 500) return
    document.removeEventListener('click', stop, true)
    document.removeEventListener('pointerdown', release, true)
  }
  document.addEventListener('click', stop, true)
  document.addEventListener('pointerdown', release, true)
}

// A searchable exercise dropdown: types like a text field but behaves like a
// <select>, so long exercise lists don't need to be scrolled through to find
// one by name. `value`/`onChange` mirror a native select (id as a string).
// `library` is every exercise, when `exercises` is only some of them.
function ExercisePicker({
  exercises,
  library = exercises,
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
  const inputRef = useRef(null)

  // Resync the search text when the selected name changes externally (a routine
  // switch, a rename, today's sets loading), but never over what's being typed.
  const selectedName = selected?.name ?? ''
  const [syncedName, setSyncedName] = useState(selectedName)
  if (selectedName !== syncedName) {
    setSyncedName(selectedName)
    if (!open || search === syncedName) setSearch(selectedName)
  }

  // New text in the field drops its selection, so typing would add to the name.
  useEffect(() => {
    if (open && search === selectedName) inputRef.current.select()
    // Only when the name changes, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedName])

  // Closing without a pick puts the selected name back: leftover search text
  // would show one exercise while the form logs another.
  function close() {
    setOpen(false)
    setSearch(selectedName)
  }

  // The field opens holding the current pick; that isn't a search, so list everything.
  const query = search === selectedName ? '' : search
  const isSearching = normalizeExerciseName(query) !== ''

  useEffect(() => {
    if (!open) return

    function handlePointerDown(e) {
      if (rootRef.current?.contains(e.target)) return
      setOpen(false)
      setSearch(selectedName)
      // With a search typed but nothing picked, this tap only closes the list:
      // on a button, it would act on the previous exercise.
      if (isSearching) swallowClick()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open, selectedName, isSearching])

  const groups = searchGroups(exercises, query, library)

  function selectExercise(exercise) {
    setSearch(exercise.name)
    setOpen(false)
    onChange(String(exercise.id))
  }

  function handleKeyDown(e) {
    if (e.key !== 'Enter' || !open) return
    e.preventDefault() // would submit the form with the previous exercise
    if (!isSearching) return close()
    const match = groups[0]?.items[0]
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
        ref={inputRef}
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
        // Still focused after a pick, so tapping it again is no new focus.
        onClick={(e) => {
          if (open) return
          e.target.select()
          setOpen(true)
        }}
        onKeyDown={handleKeyDown}
        placeholder={exercises.length === 0 ? emptyMessage : placeholder}
        disabled={exercises.length === 0}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className={inputClassName}
      />
      {open && exercises.length > 0 && (
        // Keyed so each keystroke starts at the top, where the best match is.
        <div key={query} className="absolute top-full left-0 z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-field bg-surface-2 py-1 shadow-[0_10px_30px_var(--shadow-tint)]">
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
