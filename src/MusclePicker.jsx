import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { sortMuscleGroups } from './muscleGroupOrder'

// selected: { [muscle name]: 'primary' | 'secondary' }. onChange gets an updater, like a state setter.
function MusclePicker({ selected, onChange, onError }) {
  const [muscleGroups, setMuscleGroups] = useState([])

  useEffect(() => {
    async function fetchMuscleGroups() {
      const { data, error } = await supabase.from('muscle_groups').select('name, label')
      if (error) {
        onError(error.message)
        return
      }
      setMuscleGroups(sortMuscleGroups(data))
    }

    fetchMuscleGroups()
  }, [onError])

  function cycleMuscle(muscleName) {
    onChange((current) => {
      const next = { ...current }
      if (next[muscleName] === 'primary') {
        next[muscleName] = 'secondary'
      } else if (next[muscleName] === 'secondary') {
        delete next[muscleName]
      } else {
        next[muscleName] = 'primary'
      }
      return next
    })
  }

  if (muscleGroups.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      <p className="px-1 text-caption text-chalk-dim">
        Muscles worked. Tap once for primary, again for secondary, again to clear.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {muscleGroups.map((muscle) => {
          const role = selected[muscle.name]
          return (
            <button
              key={muscle.name}
              type="button"
              onClick={() => cycleMuscle(muscle.name)}
              aria-label={`${muscle.label}: ${role ?? 'not worked'}`}
              className={`h-11 rounded-full border px-4 text-[15px] font-medium transition-colors ${
                role === 'primary'
                  ? 'border-blue-500 bg-blue-500 text-onblue'
                  : role === 'secondary'
                    ? 'border-blue-500/50 bg-blue-500/15 text-blue-400'
                    : 'border-transparent bg-surface-2 text-chalk-dim'
              }`}
            >
              {muscle.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default MusclePicker
