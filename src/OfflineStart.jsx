import { useEffect, useState } from 'react'
import Button from './Button'
import { useLoadRetry } from './useLoadRetry'
import { withTimeLimit } from './timeLimit'

const SHOW_CONNECTING_MS = 3000

// Any answer short of a server error means the login service is up. It needs
// the key like every other request, or the answer can't be read.
async function serverIsUp() {
  const { status } = await withTimeLimit(
    (signal) =>
      fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
        cache: 'no-store',
        signal,
      }),
    8000
  )
  return status < 500
}

// Shown when a saved login couldn't be renewed at startup because the server
// can't be reached, and (`connecting`) while the login library is still trying,
// which takes it about 25 seconds. It then refuses to try again for a minute,
// so a retry reloads the page; checking the server first, as reloading while
// it's out of reach would only start the wait over.
function OfflineStart({ connecting = false }) {
  const { failed, version, fail, retry } = useLoadRetry()
  const [visible, setVisible] = useState(!connecting)

  useEffect(() => {
    if (visible) return
    const id = setTimeout(() => setVisible(true), SHOW_CONNECTING_MS)
    return () => clearTimeout(id)
  }, [visible])

  useEffect(() => {
    const check = version === 0 ? Promise.resolve(false) : serverIsUp()
    check.then((up) => (up ? window.location.reload() : fail()), fail)
  }, [version, fail])

  if (!visible) return <div className="min-h-svh bg-ink" />

  return (
    <div className="flex min-h-svh flex-col justify-center bg-ink p-4">
      <div className="mx-auto flex w-full max-w-md flex-col gap-1 rounded-card bg-surface p-6">
        <h1 className="text-title text-chalk">
          {connecting ? 'Connecting…' : navigator.onLine ? 'Can’t reach Ackygym' : 'You’re offline'}
        </h1>
        <p className="text-[15px] text-chalk-dim">
          {connecting
            ? 'This is taking longer than usual.'
            : 'You’re still signed in. A started workout stays on this device.'}
        </p>
        <Button variant="accent" loading={!failed} onClick={retry} className="mt-4">
          Try again
        </Button>
      </div>
    </div>
  )
}

export default OfflineStart
