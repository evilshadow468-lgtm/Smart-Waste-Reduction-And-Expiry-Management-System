import {
  CheckCircle2,
  ChefHat,
  Clock,
  IndianRupee,
  Lock,
  LockOpen,
  Package,
  Scale,
  Sparkles,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getItems,
  getUserProfile,
  markItemUsed,
  toggleOpened,
} from '../api/pantryService'
import { getDaysUntilExpiry } from '../data/indianShelfLife'
import type { PantryItem, UserProfile } from '../types'

type FilterChip = 'all' | 'expiring_soon' | 'fridge'

export function DashboardPage() {
  const { t } = useTranslation()
  const [items, setItems] = useState<PantryItem[]>([])
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [activeFilter, setActiveFilter] = useState<FilterChip>('all')
  const [busyId, setBusyId] = useState<string | null>(null)

  const refreshData = async () => {
    const [loadedItems, loadedProfile] = await Promise.all([
      getItems(),
      getUserProfile(),
    ])
    setItems(loadedItems)
    setProfile(loadedProfile)
  }

  useEffect(() => {
    let active = true
    void Promise.all([getItems(), getUserProfile()]).then(
      ([loadedItems, loadedProfile]) => {
        if (!active) return
        setItems(loadedItems)
        setProfile(loadedProfile)
      },
    )
    return () => {
      active = false
    }
  }, [])

  // FEFO sorting: earliest expiryDate first
  const fefoSortedItems = useMemo(() => {
    return [...items].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
  }, [items])

  const expiringSoonItems = useMemo(() => {
    return fefoSortedItems.filter(
      (item) => getDaysUntilExpiry(item.expiryDate) <= 2,
    )
  }, [fefoSortedItems])

  const fridgeItemsCount = useMemo(() => {
    return fefoSortedItems.filter((item) => item.storage === 'fridge').length
  }, [fefoSortedItems])

  const filteredItems = useMemo(() => {
    if (activeFilter === 'expiring_soon') {
      return expiringSoonItems
    }
    if (activeFilter === 'fridge') {
      return fefoSortedItems.filter((item) => item.storage === 'fridge')
    }
    return fefoSortedItems
  }, [activeFilter, expiringSoonItems, fefoSortedItems])

  const handleToggleOpened = async (itemId: string) => {
    setBusyId(itemId)
    try {
      const updated = await toggleOpened(itemId)
      if (updated) {
        setItems((prev) =>
          prev.map((item) => (item.id === itemId ? updated : item)),
        )
      }
    } finally {
      setBusyId(null)
    }
  }

  const handleMarkUsed = async (itemId: string) => {
    setBusyId(itemId)
    try {
      await markItemUsed(itemId)
      await refreshData()
    } finally {
      setBusyId(null)
    }
  }

  const formatExpiryBadge = (expiryDate: string) => {
    const days = getDaysUntilExpiry(expiryDate)
    if (days < 0) {
      return {
        label: t('dashboard.expiredDaysAgo', { count: Math.abs(days) }),
        classes: 'bg-rose-100 text-rose-800 border-rose-200',
      }
    }
    if (days === 0) {
      return {
        label: t('dashboard.expiresToday'),
        classes: 'bg-rose-100 text-rose-700 border-rose-200',
      }
    }
    if (days <= 2) {
      return {
        label: t('dashboard.expiresInDays', { count: days }),
        classes: 'bg-amber-100 text-amber-800 border-amber-200',
      }
    }
    return {
      label: t('dashboard.expiresInDays', { count: days }),
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  }

  return (
    <div className="space-y-4">
      {/* Impact Stats */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-600 to-teal-700 p-3.5 text-white shadow-xs">
          <div className="flex items-center justify-between text-emerald-100">
            <span className="text-xs font-medium">{t('dashboard.savedInr')}</span>
            <IndianRupee className="h-4 w-4" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tracking-tight">
            ₹{profile?.impactStats.savedInr ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-100">
            {profile?.impactStats.itemsRescued ?? 0} {t('dashboard.itemsRescued')}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-medium">{t('dashboard.savedKg')}</span>
            <Scale className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-stone-900">
            {profile?.impactStats.savedKg ?? 0} kg
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
            SDG 2 & 12 Impact
          </p>
        </div>
      </section>

      {/* "Use First" Recipe Banner for items expiring <= 2 days */}
      {expiringSoonItems.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 shadow-xs">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
              <ChefHat className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-amber-950">
                  {t('dashboard.useFirstTitle')} ({expiringSoonItems.length})
                </h2>
                <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
              </div>
              <p className="mt-0.5 text-xs text-amber-800">
                {t('dashboard.useFirstSubtitle')}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {expiringSoonItems.slice(0, 4).map((item) => (
                  <span
                    key={item.id}
                    className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-amber-900"
                  >
                    {item.name}
                  </span>
                ))}
              </div>
              <p className="mt-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                {t('dashboard.recipeSuggestion')}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Filter Chips & FEFO label */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-stone-900">
            {t('dashboard.title')}
          </h2>
          <span className="flex items-center gap-1 text-[11px] font-medium text-stone-500">
            <Clock className="h-3 w-3" />
            {t('dashboard.fefoSorted')}
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeFilter === 'all'
                ? 'bg-stone-900 text-white'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {t('dashboard.filters.all')} ({fefoSortedItems.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter('expiring_soon')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeFilter === 'expiring_soon'
                ? 'bg-amber-600 text-white'
                : 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {t('dashboard.filters.expiringSoon')} ({expiringSoonItems.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter('fridge')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeFilter === 'fridge'
                ? 'bg-emerald-600 text-white'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
            }`}
          >
            {t('dashboard.filters.fridge')} ({fridgeItemsCount})
          </button>
        </div>
      </section>

      {/* Pantry Items List */}
      <section className="space-y-2.5">
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <Package className="mx-auto h-8 w-8 text-stone-400" />
            <p className="mt-2 text-sm font-medium text-stone-600">
              {t('dashboard.empty')}
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const badge = formatExpiryBadge(item.expiryDate)
            const isBusy = busyId === item.id

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-stone-900">
                      {item.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {item.quantity} {item.unit} · {item.category} ·{' '}
                      {t(`dashboard.storage.${item.storage}`)}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                    {item.expiryDate}
                  </span>
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-600">
                    {t(`dashboard.source.${item.expirySource}`)}
                  </span>
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-600">
                    ₹{item.estimatedValueInr}
                  </span>
                  <span className="ml-auto text-[11px] text-stone-400">
                    {t('dashboard.addedBy', { name: item.addedBy })}
                  </span>
                </div>

                {/* Actions: Opened/Sealed toggle & Mark Used */}
                <div className="mt-3 flex items-center gap-2 border-t border-stone-100 pt-2.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleOpened(item.id)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      item.isOpened
                        ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {item.isOpened ? (
                      <>
                        <LockOpen className="h-3.5 w-3.5" />
                        <span>{t('dashboard.opened')}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>{t('dashboard.sealed')}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleMarkUsed(item.id)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t('dashboard.markUsed')}</span>
                  </button>
                </div>
              </article>
            )
          })
        )}
      </section>
    </div>
  )
}
