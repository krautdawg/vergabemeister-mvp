'use client'

import { useActionState } from 'react'
import { loginAction } from './actions'

export default function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, null)

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="block text-xs font-mono uppercase tracking-widest text-gray-500 mb-2">
          Password
        </label>
        <input
          type="password"
          name="password"
          autoFocus
          autoComplete="current-password"
          className="w-full px-4 py-3 rounded-lg text-sm text-white placeholder-gray-600 border transition-colors focus:outline-none"
          style={{
            background: '#070e18',
            borderColor: state?.error ? '#7f1d1d' : 'var(--surface-border)',
          }}
          placeholder="••••••••••••••"
        />
      </div>

      {state?.error && (
        <p className="text-red-400 text-sm">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full py-3 rounded-lg text-sm font-semibold text-black transition-colors disabled:opacity-50"
        style={{ background: pending ? '#a07028' : 'var(--accent)' }}
      >
        {pending ? 'Signing in…' : 'Sign In'}
      </button>
    </form>
  )
}
