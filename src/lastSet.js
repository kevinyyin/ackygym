import { supabase } from './supabaseClient'
import { withTimeLimit } from './timeLimit'

// The highest `id` is the set saved last. Only a set retried after midnight is
// older by date. Ordering by `id` (the sets table's own column) also
// sidesteps `.order(col, { foreignTable })`, which sorts only the embedded
// workout, not the sets.
export async function fetchLastSet(userId, exerciseId, limitMs) {
  const { data, error } = await withTimeLimit(
    (signal) =>
      supabase
        .from('sets')
        .select('weight, reps')
        .eq('user_id', userId)
        .eq('exercise_id', exerciseId)
        .order('id', { ascending: false })
        .limit(1)
        .abortSignal(signal)
        .maybeSingle(),
    limitMs
  )

  return { data, error }
}
