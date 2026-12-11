import {
  Bell,
  Building2,
  Home,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  User,
  Users,
  UtensilsCrossed,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { logoutUser, syncStoredUserFromProfile } from '../api/authService'
import { getUserProfile, updateUserProfile } from '../api/pantryService'
import type {
  AccountMode,
  AlertPreferences,
  SharedMember,
  UserProfile,
} from '../types'
import { applyTheme, getStoredTheme, type AppTheme } from '../utils/theme'

const MODE_OPTIONS: {
  value: AccountMode
  label: string
  icon: typeof Home
}[] = [
  { value: 'household', label: 'House', icon: Home },
  { value: 'hostel', label: 'Hostel', icon: Building2 },
  { value: 'bulk_canteen', label: 'Bulk Canteen', icon: UtensilsCrossed },
]

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'M'
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
}

export function ProfileSettingsPage() {
  const { t } = useTranslation()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [newMemberName, setNewMemberName] = useState('')
  const [theme, setTheme] = useState<AppTheme>(() => getStoredTheme())

  useEffect(() => {
    void getUserProfile().then((loaded) => {
      setProfile(loaded)
      syncStoredUserFromProfile(loaded)
    })
  }, [])

  const handleThemeChange = (nextTheme: AppTheme) => {
    setTheme(nextTheme)
    applyTheme(nextTheme)
  }

  const handleModeChange = async (mode: AccountMode) => {
    if (profile?.role === 'orphanage') return
    const updated = await updateUserProfile({ mode })
    setProfile(updated)
    syncStoredUserFromProfile(updated)
  }

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault()
    if (!profile) return
    const trimmed = newMemberName.trim()
    if (!trimmed) return

    const nextMember: SharedMember = {
      id: `member-${Date.now()}`,
      name: trimmed,
      role: 'Member',
      initials: makeInitials(trimmed),
    }

    const updated = await updateUserProfile({
      members: [...profile.members, nextMember],
    })
    setProfile(updated)
    setNewMemberName('')
  }

  const handleRemoveMember = async (memberId: string) => {
    if (!profile) return
    const updated = await updateUserProfile({
      members: profile.members.filter((m) => m.id !== memberId),
    })
    setProfile(updated)
  }

  const handleAlertToggle = async (key: keyof AlertPreferences) => {
    if (!profile) return
    const nextAlerts: AlertPreferences = {
      ...profile.alerts,
      [key]: !profile.alerts[key],
    }
    const updated = await updateUserProfile({ alerts: nextAlerts })
    setProfile(updated)
  }

  const handleLogout = () => {
    logoutUser()
    window.location.reload()
  }

  if (!profile) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500">
        Loading settings...
      </div>
    )
  }

  const isOrphanage = profile.role === 'orphanage'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-stone-900">
            {t('profile.title')}
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {t('profile.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Logout</span>
        </button>
      </div>

      {/* Appearance (Light / Dark Mode) */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
          Appearance
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleThemeChange('light')}
            className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-semibold transition-colors ${
              theme === 'light'
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
            }`}
          >
            <Sun className="h-4 w-4" />
            <span>Light Mode</span>
          </button>
          <button
            type="button"
            onClick={() => handleThemeChange('dark')}
            className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-semibold transition-colors ${
              theme === 'dark'
                ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
                : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
            }`}
          >
            <Moon className="h-4 w-4" />
            <span>Dark Mode</span>
          </button>
        </div>
      </section>

      {/* Name */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
          <User className="h-3.5 w-3.5" />
          <span>Name</span>
        </h3>
        <p className="mt-2 text-sm font-bold text-stone-900">
          {isOrphanage && profile.orphanageName
            ? profile.orphanageName
            : profile.name}
        </p>
        {isOrphanage && profile.registrationNumber && (
          <p className="mt-0.5 text-xs text-stone-500">
            Reg. No: {profile.registrationNumber}
          </p>
        )}
      </section>

      {/* Account Type */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
          Account Type
        </h3>

        {isOrphanage ? (
          <div className="mt-2.5 flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-indigo-600" />
              <div>
                <p className="text-xs font-bold text-indigo-950">Orphanage</p>
                <p className="text-[11px] text-indigo-700">
                  Verified food-rescue recipient account
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
              <ShieldCheck className="h-3 w-3" />
              <span>Fixed</span>
            </span>
          </div>
        ) : (
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {MODE_OPTIONS.map(({ value, label, icon: Icon }) => {
              const active = profile.mode === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => void handleModeChange(value)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-center text-xs font-semibold transition-colors ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Members */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
          <Users className="h-3.5 w-3.5" />
          <span>Members</span>
        </h3>

        <form
          onSubmit={(e) => void handleAddMember(e)}
          className="mt-2.5 flex gap-2"
        >
          <input
            type="text"
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            placeholder="Add member name"
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </form>

        <ul className="mt-3 space-y-2">
          {profile.members.map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
                  {member.initials}
                </div>
                <span className="text-xs font-semibold text-stone-900">
                  {member.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleRemoveMember(member.id)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-200/70 hover:text-red-600"
                aria-label={`Remove ${member.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Expiry Alert Schedule */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
          <Bell className="h-3.5 w-3.5" />
          <span>{t('profile.alerts')}</span>
        </h3>

        <div className="mt-3 space-y-2.5">
          {(
            [
              { key: 'threeDaysBefore', label: t('profile.alert3d') },
              { key: 'oneDayBefore', label: t('profile.alert1d') },
              { key: 'onExpiryDay', label: t('profile.alert0d') },
            ] as const
          ).map(({ key, label }) => {
            const enabled = profile.alerts[key]
            return (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-xl bg-stone-50 px-3 py-2.5"
              >
                <span className="text-xs font-semibold text-stone-800">
                  {label}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => void handleAlertToggle(key)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    enabled ? 'bg-emerald-600' : 'bg-stone-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </label>
            )
          })}
        </div>
      </section>
    </div>
  )
}