import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// For a page's fetch effects: call fail() when one errors and list `version`
// in their deps. After a failure they run again when the connection returns,
// when the login is renewed, when the app is reopened, or on retry() from LoadError's button.
export function useLoadRetry() {
  const [{ failed, version }, setState] = useState({ failed: false, version: 0 })
  const fail = useCallback(() => setState((s) => ({ ...s, failed: true })), [])
  const retry = useCallback(() => setState((s) => ({ failed: false, version: s.version + 1 })), [])

  useEffect(() => {
    if (!failed) return
    const onVisible = () => document.visibilityState === 'visible' && retry()
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', onVisible)
    // The connection can be back up to a minute before the login is.
    const { data } = supabase.auth.onAuthStateChange((event) => event === 'TOKEN_REFRESHED' && retry())
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [failed, retry])

  return { failed, version, fail, retry }
}
