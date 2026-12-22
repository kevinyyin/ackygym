import { useState } from 'react'
import { supabase } from './supabaseClient'
import Button from './Button'

function Auth() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    setMessage('')
    setSubmitting(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setSubmitting(false)
    if (error) setMessage(error.message)
  }

  const inputClasses =
    'h-12 w-full min-w-0 rounded-field bg-surface-2 px-4 text-base text-chalk placeholder:text-chalk-dim focus:ring-2 focus:ring-blue-500 focus:outline-none'

  return (
    <div className="flex min-h-svh flex-col justify-center bg-ink p-4">
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-md flex-col gap-3 rounded-card bg-surface p-6"
      >
        <div className="mb-2">
          <p className="text-caption text-chalk-dim">Ackygym</p>
          <h1 className="text-title text-chalk">Sign in</h1>
          <p className="mt-1 text-[15px] text-chalk-dim">
            Track workouts, weight, and calories with your household. Everyone sees each other’s progress.
          </p>
        </div>
        <label htmlFor="auth-email" className="sr-only">
          Email
        </label>
        <input
          id="auth-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          autoComplete="email"
          className={inputClasses}
        />
        <label htmlFor="auth-password" className="sr-only">
          Password
        </label>
        <div className="relative">
          <input
            id="auth-password"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            autoComplete="current-password"
            className={`${inputClasses} pr-20`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute top-0 right-0 h-12 rounded-field px-4 text-[15px] font-semibold text-blue-400 active:text-blue-300"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        <Button type="submit" variant="accent" loading={submitting} className="mt-1">
          Sign in
        </Button>
        {message && (
          <p role="alert" aria-live="assertive" className="text-center text-[15px] text-danger">
            {message}
          </p>
        )}
        <p className="text-center text-caption text-chalk-dim">New accounts are off. Ask the owner.</p>
      </form>
    </div>
  )
}

export default Auth
