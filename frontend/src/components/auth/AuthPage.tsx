import {
  Building2,
  CheckCircle2,
  FileCheck2,
  ShieldCheck,
  User,
} from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { loginUser, signupUser } from '../../api/authService'
import type { AccountMode, AuthUser, UserRole } from '../../types'

interface AuthPageProps {
  onAuthenticated: (user: AuthUser) => void
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [modeTab, setModeTab] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [accountRole, setAccountRole] = useState<UserRole>('user')
  const [accountType, setAccountType] = useState<AccountMode>('household')

  // Orphanage verification fields
  const [orphanageName, setOrphanageName] = useState('')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [proofDocumentUrl, setProofDocumentUrl] = useState('')
  const [proofDocumentName, setProofDocumentName] = useState('')
  const [proofDocumentSizeKb, setProofDocumentSizeKb] = useState<number | null>(
    null,
  )

  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleProofFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setError(null)
    setProofDocumentName(file.name)
    setProofDocumentSizeKb(Math.max(1, Math.round(file.size / 1024)))

    if (file.size <= 350 * 1024) {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setProofDocumentUrl(reader.result)
        }
      }
      reader.readAsDataURL(file)
    } else {
      setProofDocumentUrl(`uploaded://${file.name}`)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (modeTab === 'signup' && accountRole === 'orphanage') {
      if (
        !orphanageName.trim() ||
        !registrationNumber.trim() ||
        !contactPerson.trim() ||
        !address.trim() ||
        !city.trim() ||
        (!proofDocumentUrl.trim() && !proofDocumentName.trim())
      ) {
        setError(
          'Please complete all orphanage verification fields including registration number, address, and certificate upload/URL.',
        )
        return
      }
    }

    setLoading(true)
    try {
      const user =
        modeTab === 'login'
          ? await loginUser(email, password)
          : await signupUser({
              name:
                accountRole === 'orphanage' && !name.trim()
                  ? orphanageName.trim()
                  : name.trim(),
              email,
              password,
              phone,
              mode: accountRole === 'orphanage' ? 'bulk_canteen' : accountType,
              role: accountRole,
              orphanageName:
                accountRole === 'orphanage' ? orphanageName.trim() : undefined,
              registrationNumber:
                accountRole === 'orphanage'
                  ? registrationNumber.trim()
                  : undefined,
              contactPerson:
                accountRole === 'orphanage' ? contactPerson.trim() : undefined,
              address: accountRole === 'orphanage' ? address.trim() : undefined,
              city: accountRole === 'orphanage' ? city.trim() : undefined,
              proofDocumentUrl:
                accountRole === 'orphanage'
                  ? proofDocumentUrl.trim() || undefined
                  : undefined,
              proofDocumentName:
                accountRole === 'orphanage'
                  ? proofDocumentName.trim() || undefined
                  : undefined,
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
              {/* Role Selector: Individual User vs Orphanage */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-stone-700">
                  Register As *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountRole('user')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-colors ${
                      accountRole === 'user'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>Individual User</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountRole('orphanage')}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-colors ${
                      accountRole === 'orphanage'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                        : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    <span>Orphanage</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  {accountRole === 'orphanage' ? 'Account Display Name *' : 'Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    accountRole === 'orphanage'
                      ? 'e.g., Asha Kiran Trust'
                      : 'Your name'
                  }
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

              {accountRole === 'user' ? (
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
              ) : (
                <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                    <ShieldCheck className="h-4 w-4 text-indigo-600" />
                    <span>Orphanage Verification Details</span>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                      Organization / Orphanage Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={orphanageName}
                      onChange={(e) => setOrphanageName(e.target.value)}
                      placeholder="e.g., Sri Sai Children's Home"
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                      Govt / NGO / DARPAN Registration Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                      placeholder="e.g., KA/2021/0284910"
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                      Contact Person Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      placeholder="Authorized coordinator name"
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                        Street Address *
                      </label>
                      <input
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="12th Main, Indiranagar"
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Bengaluru"
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                      Registration Certificate / Proof Document *
                    </label>
                    <label
                      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2 text-xs font-semibold transition-colors ${
                        proofDocumentName
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                          : 'border-indigo-300 bg-white text-indigo-800 hover:bg-indigo-50'
                      }`}
                    >
                      <FileCheck2
                        className={`h-4 w-4 ${
                          proofDocumentName ? 'text-emerald-600' : 'text-indigo-600'
                        }`}
                      />
                      <span>
                        {proofDocumentName
                          ? `Replace file (${proofDocumentName})`
                          : 'Upload Certificate (PDF / Image)'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,image/*"
                        onChange={handleProofFileChange}
                        className="hidden"
                      />
                    </label>

                    {proofDocumentName && (
                      <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                        <span className="flex items-center gap-1.5 truncate">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="truncate">
                            Document uploaded: {proofDocumentName}
                            {proofDocumentSizeKb ? ` (${proofDocumentSizeKb} KB)` : ''}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setProofDocumentName('')
                            setProofDocumentUrl('')
                            setProofDocumentSizeKb(null)
                          }}
                          className="shrink-0 text-[10px] font-bold text-emerald-700 underline hover:text-emerald-950"
                        >
                          Remove
                        </button>
                      </div>
                    )}

                    <input
                      type="url"
                      value={
                        proofDocumentUrl.startsWith('data:') ||
                        proofDocumentUrl.startsWith('uploaded://')
                          ? ''
                          : proofDocumentUrl
                      }
                      onChange={(e) => setProofDocumentUrl(e.target.value)}
                      placeholder="Or paste verification document URL (optional if uploaded)"
                      className="mt-1.5 w-full rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <p className="text-[11px] text-indigo-800">
                    Orphanage accounts start in <strong>Pending Verification</strong> until reviewed.
                  </p>
                </div>
              )}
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