const LIMIT_MS = 15_000

// Gives up on a request that never answers. `run` gets an abort signal for its
// queries, so one that hasn't left the phone yet can't be sent later. Raced as
// well as aborted: a query can also hang before its request, renewing the login.
export async function withTimeLimit(run, ms = LIMIT_MS) {
  const controller = new AbortController()
  let timer
  const timeUp = new Promise((resolve) => {
    timer = setTimeout(() => {
      resolve({ data: null, error: { message: 'The server took too long to answer.' } })
      controller.abort()
    }, ms)
  })
  try {
    return await Promise.race([run(controller.signal), timeUp])
  } finally {
    clearTimeout(timer)
  }
}
