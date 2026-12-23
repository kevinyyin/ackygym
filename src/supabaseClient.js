import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  // Deletes are sent as the app is being closed (see useDeferredDelete), which would cancel them.
  global: { fetch: (url, options) => fetch(url, options?.method === 'DELETE' ? { ...options, keepalive: true } : options) },
})

// Still there when a login couldn't be renewed for lack of a connection; gone
// after signing out or once the server has rejected it.
export const hasStoredLogin = () => localStorage.getItem(supabase.auth.storageKey) !== null
