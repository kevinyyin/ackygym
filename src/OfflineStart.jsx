import { useEffect } from 'react'
import Button from './Button'
import { useLoadRetry } from './useLoadRetry'

// Shown when a saved login couldn't be renewed at startup because the server
// can't be reached. The login library then refuses to try again for a minute,
// so a retry reloads the page; checking the server first, as reloading while
// it's out of reach would leave a blank or browser error page.
function OfflineStart() {
  const { failed, version, fail, retry } = useLoadRetry()

  useEffect(() => {
    // no-cors: any answer at all means the server can be reached.
    const check =
      version === 0
        ? Promise.reject()
        : fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, { mode: 'no-cors', cache: 'no-store' })
    check.then(() => window.location.reload(), fail)
  }, [version, fail])

  return (
    <div className="flex min-h-svh flex-col justify-center bg-ink p-4">
      <div className="mx-auto flex w-full max-w-md flex-col gap-1 rounded-card bg-surface p-6">
        <h1 className="text-title text-chalk">You’re offline</h1>
        <p className="text-[15px] text-chalk-dim">
          You’re still signed in. Your workout is saved on this phone.
        </p>
        <Button variant="accent" loading={!failed} onClick={retry} className="mt-4">
          Try again
        </Button>
      </div>
    </div>
  )
}

export default OfflineStart
