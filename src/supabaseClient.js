import { createClient } from '@supabase/supabase-js'
import { readStored, removeStored, writeStored } from './storage'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// With a login that couldn't be renewed (no signal), supabase-js quietly sends
// requests as a visitor. The database answers those with nothing at all: empty
// lists, or edits that change no rows. So they fail here, like any lost request.
function send(url, options) {
  const asVisitor = new Headers(options?.headers).get('authorization') === `Bearer ${supabaseAnonKey}`
  if (asVisitor && !String(url).includes('/auth/v1/')) return Promise.reject(new TypeError('Failed to fetch'))
  // Signing out clears the login on this device only once this answers or fails.
  if (String(url).includes('/auth/v1/logout')) return fetch(url, { ...options, signal: AbortSignal.timeout(3000) })
  // Deletes are sent as the app is being closed (see useDeferredDelete), which would cancel them.
  return fetch(url, options?.method === 'DELETE' ? { ...options, keepalive: true } : options)
}

// Left to itself, supabase-js ignores a saved login when storage is full.
const storage = { getItem: readStored, setItem: writeStored, removeItem: removeStored }

export const supabase = createClient(supabaseUrl, supabaseAnonKey, { global: { fetch: send }, auth: { storage } })

// Still there when a login couldn't be renewed for lack of a connection; gone
// after signing out or once the server has rejected it.
export const hasStoredLogin = () => readStored(supabase.auth.storageKey) !== null
