import {
  CheckCircle2,
  ChefHat,
  Clock,
  IndianRupee,
  Lock,
  LockOpen,
  Package,
  Pencil,
  Pill,
  Scale,
  Search,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { apiRequest } from '../api/client'
import {
  getItems,
  getUserProfile,
  markItemUsed,
  toggleOpened,
  upsertItem,
} from '../api/pantryService'
import { getDaysUntilExpiry } from '../data/indianShelfLife'
import {
  ITEM_CATEGORIES,
  isMedicineCategory,
  type MedicineStorageCondition,
  type PantryItem,
  type StorageType,
  type UserProfile,
} from '../types'

type FilterChip = 'all' | 'expiring_soon' | 'expired' | 'fridge' | 'medicine'

export function DashboardPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [items, setItems] = useState<PantryItem[]>([])
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [activeFilter, setActiveFilter] = useState<FilterChip>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [editingItem, setEditingItem] = useState<PantryItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editQuantity, setEditQuantity] = useState('1')
  const [editUnit, setEditUnit] = useState('pack')
  const [editStorage, setEditStorage] = useState<StorageType>('pantry')
  const [editExpiryDate, setEditExpiryDate] = useState('')
  const [editValueInr, setEditValueInr] = useState('0')
  const [editWeightKg, setEditWeightKg] = useState('0')
  const [editBatchCode, setEditBatchCode] = useState('')
  const [editDosage, setEditDosage] = useState('')
  const [editStorageCondition, setEditStorageCondition] =
    useState<MedicineStorageCondition>('room_temp')
  const [savingEdit, setSavingEdit] = useState(false)

  const isEditingMedicine = isMedicineCategory(editCategory)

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

  const expiryWindowDays = profile?.expiryAlertDays ?? 2

  const fefoSortedItems = useMemo(() => {
    return [...items].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
  }, [items])

  const expiringSoonItems = useMemo(() => {
    return fefoSortedItems.filter((item) => {
      const days = getDaysUntilExpiry(item.expiryDate)
      return days >= 0 && days <= expiryWindowDays
    })
  }, [fefoSortedItems, expiryWindowDays])

  const expiredItems = useMemo(() => {
    return fefoSortedItems.filter(
      (item) => getDaysUntilExpiry(item.expiryDate) < 0,
    )
  }, [fefoSortedItems])

  const fridgeItemsCount = useMemo(() => {
    return fefoSortedItems.filter((item) => item.storage === 'fridge').length
  }, [fefoSortedItems])

  const medicineItems = useMemo(() => {
    return fefoSortedItems.filter((item) => isMedicineCategory(item.category))
  }, [fefoSortedItems])

  const filteredItems = useMemo(() => {
    let base = fefoSortedItems
    if (activeFilter === 'expiring_soon') {
      base = expiringSoonItems
    } else if (activeFilter === 'expired') {
      base = expiredItems
    } else if (activeFilter === 'fridge') {
      base = fefoSortedItems.filter((item) => item.storage === 'fridge')
    } else if (activeFilter === 'medicine') {
      base = medicineItems
    }

    const q = searchQuery.trim().toLowerCase()
    if (!q) return base

    return base.filter((item) =>
      [
        item.name,
        item.category,
        item.storage,
        item.batchCode ?? '',
        item.addedBy ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }, [
    activeFilter,
    expiringSoonItems,
    expiredItems,
    fefoSortedItems,
    medicineItems,
    searchQuery,
  ])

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

  const handleDeleteItem = async (item: PantryItem) => {
    setBusyId(item.id)
    try {
      await apiRequest(`/pantry/items/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      }).catch(() => null)
      setItems((prev) => prev.filter((entry) => entry.id !== item.id))
    } finally {
      setBusyId(null)
    }
  }

  const openEditModal = (item: PantryItem) => {
    setEditingItem(item)
    setEditName(item.name)
    setEditCategory(item.category)
    setEditQuantity(String(item.quantity))
    setEditUnit(item.unit)
    setEditStorage(item.storage)
    setEditExpiryDate(item.expiryDate)
    setEditValueInr(String(item.estimatedValueInr))
    setEditWeightKg(String(item.weightKg))
    setEditBatchCode(item.batchCode ?? '')
    setEditDosage(item.dosageOrStrength ?? '')
    setEditStorageCondition(item.storageCondition ?? 'room_temp')
  }

  const handleEditCategoryChange = (nextCategory: string) => {
    setEditCategory(nextCategory)
    if (!isMedicineCategory(nextCategory)) {
      setEditDosage('')
      setEditStorageCondition('room_temp')
    } else if (editStorage === 'fridge') {
      setEditStorage('pantry')
    }
  }

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingItem || !editName.trim()) return

    const nextIsMed = isMedicineCategory(editCategory)
    setSavingEdit(true)
    try {
      await upsertItem({
        id: editingItem.id,
        barcode: editingItem.barcode,
        name: editName.trim(),
        category: editCategory.trim() || editingItem.category,
        quantity: Number(editQuantity) || 1,
        unit: editUnit.trim() || 'pack',
        storage: editStorage,
        expiryDate: editExpiryDate || editingItem.expiryDate,
        originalExpiryDate: editingItem.originalExpiryDate,
        expirySource: editingItem.expirySource,
        isOpened: editingItem.isOpened,
        openedDate: editingItem.openedDate,
        estimatedValueInr: Number(editValueInr) || 0,
        weightKg: nextIsMed ? 0.1 : Number(editWeightKg) || 0,
        batchCode: editBatchCode.trim() || undefined,
        addedBy: editingItem.addedBy,
        dosageOrStrength: nextIsMed ? editDosage.trim() || undefined : undefined,
        storageCondition: nextIsMed ? editStorageCondition : undefined,
      })
      setEditingItem(null)
      await refreshData()
    } finally {
      setSavingEdit(false)
    }
  }

  const handleShareItem = (item: PantryItem) => {
    navigate('/community', {
      state: {
        sourceItemId: item.id,
        prefillTitle: item.name,
        prefillQuantity: `${item.quantity} ${item.unit}`,
        prefillDescription: `${item.quantity} ${item.unit} of ${item.name} (${item.storage}, exp ${item.expiryDate}).`,
      },
    })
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
    if (days <= expiryWindowDays) {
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

  const foodExpiringSoon = useMemo(
    () => expiringSoonItems.filter((i) => !isMedicineCategory(i.category)),
    [expiringSoonItems],
  )

  return (
    <div className="space-y-4">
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

      {foodExpiringSoon.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 shadow-xs">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
              <ChefHat className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-amber-950">
                  {t('dashboard.useFirstTitle')} ({foodExpiringSoon.length})
                </h2>
                <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
              </div>
              <p className="mt-0.5 text-xs text-amber-800">
                {t('dashboard.useFirstSubtitle', { days: expiryWindowDays })}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {foodExpiringSoon.slice(0, 4).map((item) => (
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

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search items, category, storage, or batch..."
            className="w-full rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-8 text-xs text-stone-900 outline-none focus:border-emerald-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-stone-400 hover:text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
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
            {t('dashboard.filters.expiringSoon', { days: expiryWindowDays })} (
            {expiringSoonItems.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveFilter('expired')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeFilter === 'expired'
                ? 'bg-rose-600 text-white'
                : 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            Expired ({expiredItems.length})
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

          <button
            type="button"
            onClick={() => setActiveFilter('medicine')}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeFilter === 'medicine'
                ? 'bg-indigo-600 text-white'
                : 'border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
            }`}
          >
            <Pill className="h-3 w-3" />
            <span>
              {t('dashboard.filters.medicine', 'Medicines')} (
              {medicineItems.length})
            </span>
          </button>
        </div>
      </section>

      <section className="space-y-2.5">
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <Package className="mx-auto h-8 w-8 text-stone-400" />
            <p className="mt-2 text-sm font-medium text-stone-600">
              {searchQuery.trim()
                ? `No items match "${searchQuery.trim()}".`
                : t('dashboard.empty')}
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const badge = formatExpiryBadge(item.expiryDate)
            const isExpired = getDaysUntilExpiry(item.expiryDate) < 0
            const isMed = isMedicineCategory(item.category)
            const isBusy = busyId === item.id

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {isMed && (
                        <Pill className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      )}
                      <h3 className="truncate text-sm font-bold text-stone-900">
                        {item.name}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {item.quantity} {item.unit} ·{' '}
                      {isExpired
                        ? 'Expired'
                        : isMed
                          ? 'Medicine'
                          : item.category}{' '}
                      · {t(`dashboard.storage.${item.storage}`)}
                    </p>
                    {isMed &&
                      (item.dosageOrStrength || item.storageCondition) && (
                        <p className="mt-0.5 text-[11px] font-medium text-indigo-700">
                          {[
                            item.dosageOrStrength,
                            item.storageCondition === 'refrigerated'
                              ? 'Refrigerated'
                              : item.storageCondition === 'room_temp'
                                ? 'Room Temp'
                                : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditModal(item)}
                      className="rounded-lg border border-stone-200 bg-stone-50 p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                      aria-label={`Edit ${item.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteItem(item)}
                      className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 hover:text-rose-800"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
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
                  {item.batchCode && (
                    <span className="rounded-md bg-stone-100 px-2 py-0.5 font-medium text-stone-600">
                      {item.batchCode}
                    </span>
                  )}
                  <span className="ml-auto text-[11px] text-stone-400">
                    {t('dashboard.addedBy', { name: item.addedBy })}
                  </span>
                </div>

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

                  {!isMed && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleShareItem(item)}
                      className="flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </button>
                  )}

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

      {editingItem && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-md space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900">
                {isEditingMedicine ? 'Edit Medicine' : 'Edit Item'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Item Name
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Quantity
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Unit
                </label>
                <input
                  type="text"
                  required
                  value={editUnit}
                  onChange={(e) => setEditUnit(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Storage
                </label>
                <select
                  value={editStorage}
                  onChange={(e) => setEditStorage(e.target.value as StorageType)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                >
                  <option value="fridge">Fridge</option>
                  <option value="pantry">Pantry</option>
                  <option value="freezer">Freezer</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => handleEditCategoryChange(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                >
                  {ITEM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'medicine' ? 'Medicine' : cat}
                    </option>
                  ))}
                  {!ITEM_CATEGORIES.includes(
                    editCategory as (typeof ITEM_CATEGORIES)[number],
                  ) &&
                    editCategory && (
                      <option value={editCategory}>{editCategory}</option>
                    )}
                </select>
              </div>
            </div>

            <div
              className={`grid gap-2 ${isEditingMedicine ? 'grid-cols-2' : 'grid-cols-3'}`}
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Expiry Date
                </label>
                <input
                  type="date"
                  required
                  value={editExpiryDate}
                  onChange={(e) => setEditExpiryDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-700">
                  Value (₹)
                </label>
                <input
                  type="number"
                  step="any"
                  value={editValueInr}
                  onChange={(e) => setEditValueInr(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                />
              </div>

              {!isEditingMedicine && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-stone-700">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={editWeightKg}
                    onChange={(e) => setEditWeightKg(e.target.value)}
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-700">
                Batch / Note
              </label>
              <input
                type="text"
                value={editBatchCode}
                onChange={(e) => setEditBatchCode(e.target.value)}
                placeholder="Batch code or note"
                className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            {isEditingMedicine && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                  Medicine Details
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                      Dosage / Strength
                    </label>
                    <input
                      type="text"
                      value={editDosage}
                      onChange={(e) => setEditDosage(e.target.value)}
                      placeholder="e.g., 500mg"
                      className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-stone-700">
                      Storage Condition
                    </label>
                    <select
                      value={editStorageCondition}
                      onChange={(e) =>
                        setEditStorageCondition(
                          e.target.value as MedicineStorageCondition,
                        )
                      }
                      className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 outline-none focus:border-emerald-500"
                    >
                      <option value="room_temp">Room Temp</option>
                      <option value="refrigerated">Refrigerated</option>
                    </select>
                  </div>
                </div>
                <p className="text-[11px] text-amber-900">
                  Note: Requires prescription (Rx) — not eligible for community
                  sharing.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
