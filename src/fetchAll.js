// Supabase returns at most 1,000 rows per request and says nothing about the
// rest. `buildQuery` must return a fresh query each call; rows come back by id.
// shortcut: assumes the project's max-rows setting is at least 1,000 (the default), lower PAGE if it is ever reduced.
const PAGE = 1000

export async function fetchAll(buildQuery) {
  const rows = []
  for (;;) {
    const { data, error } = await buildQuery()
      .order('id')
      .range(rows.length, rows.length + PAGE - 1)
    if (error) return { data: null, error }
    rows.push(...data)
    if (data.length < PAGE) return { data: rows, error: null }
  }
}
