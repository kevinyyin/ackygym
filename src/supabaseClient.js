import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Still there when a login couldn't be renewed for lack of a connection; gone
// after signing out or once the server has rejected it.
export const hasStoredLogin = () => localStorage.getItem(supabase.auth.storageKey) !== null
