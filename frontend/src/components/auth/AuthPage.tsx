import { useState, type FormEvent } from 'react'
import { loginUser, signupUser } from '../../api/authService'
import type { AccountMode, AuthUser } from '../../types'

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [modeTab, setModeTab] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [accountType, setAccountType] = useState<AccountMode>('household')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const user =
        modeTab === 'login'
          ? await loginUser(email, password)
          : await signupUser({
              name,
              email,
              password,
              phone,
              mode: accountType,
            })
      onAuthenticated(user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-stone-50 px-4 py-8">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="mb-5">
          <h1 className="text-xl font-bold text-stone-900">AnnapurnaShelf</h1>
          <p className="mt-1 text-xs text-stone-500">
            Sign in or create an account to manage your pantry items and share surplus food.
          </p>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => {
              setModeTab('login')
              setError(null)
            }}
            className={`rounded-lg py-2 text-xs font-bold transition-colors ${
              modeTab === 'login'
                ? 'bg-emerald-600 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setModeTab('signup')
              setError(null)
            }}
            className={`rounded-lg py-2 text-xs font-bold transition-colors ${
              modeTab === 'signup'
                ? 'bg-emerald-600 text-white'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {modeTab === 'signup' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Contact Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g., 9876543210"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Account Type
                </label>
                <select
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountMode)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                >
                  <option value="household">House</option>
                  <option value="hostel">Hostel</option>
                  <option value="bulk_canteen">Bulk Canteen</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Email *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Password *
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            {loading
              ? 'Please wait...'
              : modeTab === 'login'
                ? 'Login'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  )
}