import {
  Bell,
  Building2,
  Globe,
  Home,
  Users,
  UtensilsCrossed,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getUserProfile, updateUserProfile } from '../api/pantryService'
import type {
  AccountMode,
  AlertPreferences,
  SupportedLanguage,
  UserProfile,
} from '../types'

const MODE_OPTIONS: {
  value: AccountMode
  icon: typeof Home
}[] = [
  { value: 'household', icon: Home },
  { value: 'hostel', icon: Building2 },
  { value: 'bulk_canteen', icon: UtensilsCrossed },
]

const LANGUAGE_OPTIONS: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'English (EN)' },
  { code: 'kn', label: 'ಕನ್ನಡ (KN)' },
  { code: 'hi', label: 'हिंदी (HI)' },
]

export function ProfileSettingsPage() {
  const { t, i18n } = useTranslation()
  const [profile, setProfile] = useState<UserProfile | null>(null)

  useEffect(() => {
    void getUserProfile().then(setProfile)
  }, [])

  const handleModeChange = async (mode: AccountMode) => {
    const updated = await updateUserProfile({ mode })
    setProfile(updated)
  }

  const handleLanguageChange = async (language: SupportedLanguage) => {
    await i18n.changeLanguage(language)
    const updated = await updateUserProfile({ language })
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

  if (!profile) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500">
        Loading profile...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-stone-900">
          {t('profile.title')}
        </h2>
        <p className="mt-0.5 text-xs text-stone-500">{t('profile.subtitle')}</p>
      </div>

      {/* Account Mode Selector */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
          {t('profile.accountMode')}
        </h3>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {MODE_OPTIONS.map(({ value, icon: Icon }) => {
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
                <span>{t(`profile.modes.${value}`)}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Shared Members List */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
            <Users className="h-3.5 w-3.5" />
            <span>{t('profile.members')}</span>
          </h3>
          <span className="text-[11px] font-medium text-stone-400">
            {profile.householdName}
          </span>
        </div>

        <ul className="mt-3 space-y-2.5">
          {profile.members.map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  {member.initials}
                </div>
                <div>
                  <p className="text-xs font-bold text-stone-900">
                    {member.name}
                  </p>
                  <p className="text-[11px] text-stone-500">{member.role}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Language Selector */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
          <Globe className="h-3.5 w-3.5" />
          <span>{t('profile.language')}</span>
        </h3>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {LANGUAGE_OPTIONS.map((lang) => {
            const active = i18n.language === lang.code
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => void handleLanguageChange(lang.code)}
                className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {lang.label}
              </button>
            )
          })}
        </div>
      </section>

      {/* Alert Toggles */}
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
