import {
  HeartHandshake,
  LayoutGrid,
  Leaf,
  PlusCircle,
  Settings,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet } from 'react-router-dom'
import { updateUserProfile } from '../../api/pantryService'
import type { SupportedLanguage } from '../../types'

const LANGUAGES: { code: SupportedLanguage; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिंदी' },
]

export function AppShell() {
  const { t, i18n } = useTranslation()

  const handleLanguageChange = async (lang: SupportedLanguage) => {
    await i18n.changeLanguage(lang)
    await updateUserProfile({ language: lang })
  }

  const subtitleText = t('app.subtitle').replace(/\s*[·•-]\s*SDG.*$/i, '')

  return (
    <div className="min-h-dvh bg-stone-100 dark:bg-stone-950">
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-stone-50 shadow-sm dark:bg-stone-950">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/95 px-4 py-3 backdrop-blur-sm dark:border-stone-800 dark:bg-stone-900/95">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                <Leaf className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold leading-tight text-stone-900 dark:text-stone-100">
                  {t('app.name')}
                </h1>
                <p className="truncate text-[11px] font-medium text-stone-500 dark:text-stone-400">
                  {subtitleText}
                </p>
              </div>
            </div>

            {/* Language Switcher */}
            <div
              className="flex shrink-0 items-center rounded-lg border border-stone-200 bg-stone-100 p-0.5 dark:border-stone-700 dark:bg-stone-800"
              role="group"
              aria-label="Language switcher"
            >
              {LANGUAGES.map((lang) => {
                const active = i18n.language === lang.code
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => void handleLanguageChange(lang.code)}
                    className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white'
                    }`}
                  >
                    {lang.label}
                  </button>
                )
              })}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-4 pt-4 pb-24">
          <Outlet />
        </main>

        {/* Bottom Navigation */}
        <nav
          aria-label="Bottom Navigation"
          className="fixed bottom-0 left-1/2 z-20 w-full max-w-md -translate-x-1/2 border-t border-stone-200 bg-white/95 px-2 py-1.5 backdrop-blur-sm dark:border-stone-800 dark:bg-stone-900/95"
        >
          <div className="grid grid-cols-4 gap-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                }`
              }
            >
              <LayoutGrid className="h-5 w-5" />
              <span>{t('nav.dashboard')}</span>
            </NavLink>

            <NavLink
              to="/add"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                }`
              }
            >
              <PlusCircle className="h-5 w-5" />
              <span>{t('nav.add')}</span>
            </NavLink>

            <NavLink
              to="/community"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                }`
              }
            >
              <HeartHandshake className="h-5 w-5" />
              <span>{t('nav.community')}</span>
            </NavLink>

            <NavLink
              to="/profile"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                }`
              }
            >
              <Settings className="h-5 w-5" />
              <span>{t('nav.profile')}</span>
            </NavLink>
          </div>
        </nav>
      </div>
    </div>
  )
}
