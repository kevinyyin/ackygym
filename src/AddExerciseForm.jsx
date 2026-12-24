import { useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { normalizeExerciseName } from './normalizeExerciseName'
import { searchExercises } from './searchExercises'
import MusclePicker from './MusclePicker'

function AddExerciseForm({ exercises, showMuscleGroups, onAdded, onError }) {
  const [name, setName] = useState('')
  const [selected, setSelected] = useState({})
  const [catalog, setCatalog] = useState(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)

  // Resolves null when it couldn't load; the next call tries again.
  async function ensureCatalogLoaded() {
    if (catalog !== null) return catalog

    const { data, error } = await supabase
      .from('exercise_catalog')
      .select('id, name, exercise_catalog_muscles(muscle, role)')
      .order('name')

    if (error) {
      onError(error.message)
      return null
    }
    setCatalog(data)
    return data
  }

  async function addToCatalogIfMissing(trimmedName, normalizedName, muscleRows) {
    const currentCatalog = await ensureCatalogLoaded()
    const alreadyCataloged = currentCatalog?.some(
      (item) => normalizeExerciseName(item.name) === normalizedName
    )
    if (!currentCatalog || alreadyCataloged) return

    const { data: catalogInserted, error: catalogError } = await supabase
      .from('exercise_catalog')
      .insert({ name: trimmedName })
      .select('id')
      .single()

    // Catalog enrichment is a background nice-to-have — the exercise the
    // user actually asked for is already saved, so don't surface an error
    // for this secondary step.
    if (catalogError) return

    const catalogMuscles = muscleRows.map((m) => ({ muscle: m.muscle, role: m.role }))
    if (catalogMuscles.length > 0) {
      await supabase.from('exercise_catalog_muscles').insert(
        catalogMuscles.map((m) => ({ catalog_id: catalogInserted.id, ...m }))
      )
    }

    setCatalog((current) => [
      ...(current ?? []),
      {
        id: catalogInserted.id,
        name: trimmedName,
        exercise_catalog_muscles: catalogMuscles,
      },
    ])
  }

  const { matches, isClose } = searchExercises(catalog ?? [], name)
  const suggestions = normalizeExerciseName(name) ? matches.slice(0, 8) : []

  const musclesOf = (item) => Object.fromEntries(item.exercise_catalog_muscles.map((m) => [m.muscle, m.role]))

  function selectSuggestion(item) {
    setName(item.name)
    setSelected(musclesOf(item))
    setDropdownOpen(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submittingRef.current) return

    const trimmedName = name.trim()
    if (!trimmedName) return

    const normalizedName = normalizeExerciseName(trimmedName)
    const isDuplicate = exercises.some(
      (exercise) => normalizeExerciseName(exercise.name) === normalizedName
    )
    if (isDuplicate) {
      onError('That exercise already exists.')
      return
    }

    submittingRef.current = true
    onError('')
    setSubmitting(true)

    // A name typed out in full counts as picking its suggestion.
    const cataloged =
      Object.keys(selected).length === 0 &&
      (await ensureCatalogLoaded())?.find((item) => normalizeExerciseName(item.name) === normalizedName)
    const muscles = cataloged ? musclesOf(cataloged) : selected

    const { data: inserted, error } = await supabase
      .from('exercises')
      .insert({ name: trimmedName })
      .select('id')
      .single()

    if (error) {
      onError(error.message)
      submittingRef.current = false
      setSubmitting(false)
      return
    }

    const muscleRows = Object.entries(muscles).map(([muscle, role]) => ({
      exercise_id: inserted.id,
      muscle,
      role,
    }))

    if (muscleRows.length > 0) {
      const { error: muscleError } = await supabase.from('exercise_muscles').insert(muscleRows)
      if (muscleError) {
        // Without this, trying again would add the exercise a second time.
        await supabase.from('exercises').delete().eq('id', inserted.id)
        onError(muscleError.message)
        submittingRef.current = false
        setSubmitting(false)
        return
      }
    }

    await addToCatalogIfMissing(trimmedName, normalizedName, muscleRows)

    submittingRef.current = false
    setSubmitting(false)
    setName('')
    setSelected({})
    setDropdownOpen(false)
    onAdded()
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setDropdownOpen(true)
            }}
            onFocus={() => {
              ensureCatalogLoaded()
              setDropdownOpen(true)
            }}
            onBlur={() => setTimeout(() => setDropdownOpen(false), 150)}
            placeholder="Search or add an exercise"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Exercise name"
            className="h-11 w-full min-w-0 rounded-field bg-surface-2 px-4 text-base text-chalk placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
          {dropdownOpen && suggestions.length > 0 && (
            <ul className="absolute top-full left-0 z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-field bg-surface-2 py-1 shadow-[0_10px_30px_var(--shadow-tint)]">
              {isClose && <li className="px-4 pt-3 pb-1 text-caption text-chalk-dim">Closest matches</li>}
              {suggestions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => selectSuggestion(item)}
                    className="block min-h-11 w-full truncate px-4 text-left text-[15px] text-chalk hover:bg-surface active:bg-surface"
                  >
                    {item.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="h-11 shrink-0 rounded-full bg-blue-500 px-5 text-[15px] font-semibold text-onblue active:bg-blue-600 disabled:opacity-40"
        >
          {submitting ? 'Adding…' : 'Add'}
        </button>
      </div>

      {showMuscleGroups && <MusclePicker selected={selected} onChange={setSelected} onError={onError} />}
    </form>
  )
}

export default AddExerciseForm
