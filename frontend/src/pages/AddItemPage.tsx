import {
  AlertCircle,
  Barcode,
  Calendar,
  Camera,
  CheckCircle2,
  DatabaseZap,
  ScanLine,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { lookupBarcode, upsertItem } from '../api/pantryService'
import {
  addDaysToDate,
  estimateExpiryFromIndianDB,
} from '../data/indianShelfLife'
import { MOCK_BARCODE_CATALOG } from '../data/mockData'
import type { ExpirySource, PantryItem, StorageType } from '../types'

export function AddItemPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const [scanIndex, setScanIndex] = useState(0)
  const [barcode, setBarcode] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Dairy')
  const [quantity, setQuantity] = useState(1)
  const [unit, setUnit] = useState('pack')
  const [storage, setStorage] = useState<StorageType>('fridge')
  const [expiryDate, setExpiryDate] = useState(addDaysToDate(new Date(), 4))
  const [expirySource, setExpirySource] = useState<ExpirySource>('manual')
  const [estimatedValueInr, setEstimatedValueInr] = useState(50)
  const [weightKg, setWeightKg] = useState(0.5)
  const [batchCode, setBatchCode] = useState('')

  const [existingMatch, setExistingMatch] = useState<PantryItem | null>(null)
  const [statusBanner, setStatusBanner] = useState<string | null>(null)
  const [submitMessage, setSubmitMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Camera barcode scan simulation hook
  const handleSimulateBarcodeScan = async () => {
    const sample =
      MOCK_BARCODE_CATALOG[scanIndex % MOCK_BARCODE_CATALOG.length]
    setScanIndex((prev) => prev + 1)

    const result = await lookupBarcode(sample.barcode)
    setBarcode(sample.barcode)

    if (result.catalogMatch) {
      setName(result.catalogMatch.name)
      setCategory(result.catalogMatch.category)
      setUnit(result.catalogMatch.defaultUnit)
      setStorage(result.catalogMatch.defaultStorage)
      setEstimatedValueInr(result.catalogMatch.estimatedValueInr)
      setWeightKg(result.catalogMatch.weightKg)
      setExpiryDate(
        addDaysToDate(new Date(), result.catalogMatch.defaultShelfLifeDays),
      )
      setExpirySource('manual')
    }

    if (result.existingItem) {
      setExistingMatch(result.existingItem)
      setStatusBanner(null)
    } else {
      setExistingMatch(null)
      setStatusBanner(`Scanned barcode ${sample.barcode}: ${sample.name}`)
    }
  }

  // OCR expiry date photo capture hook
  const handleSimulateOcrCapture = () => {
    const detectedDate = addDaysToDate(new Date(), 3)
    const detectedBatch = `OCR-KA-${Math.floor(100 + Math.random() * 900)}`
    setExpiryDate(detectedDate)
    setExpirySource('ocr')
    setBatchCode(detectedBatch)
    setStatusBanner(
      t('addItem.ocrSuccess', { date: detectedDate, batch: detectedBatch }),
    )
  }

  // Auto Indian DB fallback button
  const handleAutoIndianDb = () => {
    const queryName = name.trim() || 'Curd / Dahi'
    const estimate = estimateExpiryFromIndianDB(queryName, storage)
    if (!name.trim()) {
      setName(estimate.matchedLabel)
    }
    setCategory(estimate.category)
    setExpiryDate(estimate.expiryDate)
    setExpirySource('indian_db_fallback')
    setStatusBanner(
      `${t('addItem.indianDbApplied', {
        days: estimate.shelfLifeDays,
        storage: t(`dashboard.storage.${storage}`),
        label: estimate.matchedLabel,
      })} — ${estimate.quickTip}`,
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setIsSubmitting(true)
    try {
      const result = await upsertItem({
        barcode: barcode || undefined,
        name,
        category,
        quantity: Number(quantity) || 1,
        unit,
        storage,
        expiryDate,
        expirySource,
        estimatedValueInr: Number(estimatedValueInr) || 0,
        weightKg: Number(weightKg) || 0.25,
        batchCode: batchCode || undefined,
        addedBy: 'Ullas P',
      })

      setSubmitMessage(
        result.merged
          ? t('addItem.mergedToast', { name: result.item.name })
          : t('addItem.savedToast', { name: result.item.name }),
      )

      setTimeout(() => {
        void navigate('/')
      }, 850)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-stone-900">
          {t('addItem.title')}
        </h2>
        <p className="mt-0.5 text-xs text-stone-500">{t('addItem.subtitle')}</p>
      </div>

      {/* Simulation Hooks Toolbar */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => void handleSimulateBarcodeScan()}
          className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-semibold text-stone-800 shadow-xs transition-colors hover:bg-stone-100"
        >
          <ScanLine className="h-4 w-4 text-emerald-600" />
          <span>{t('addItem.scanBarcodeBtn')}</span>
        </button>

        <button
          type="button"
          onClick={handleSimulateOcrCapture}
          className="flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-semibold text-stone-800 shadow-xs transition-colors hover:bg-stone-100"
        >
          <Camera className="h-4 w-4 text-sky-600" />
          <span>{t('addItem.ocrCaptureBtn')}</span>
        </button>
      </div>

      {/* Existing Shelf Match Alert */}
      {existingMatch && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">{t('addItem.existingMatchTitle')}</p>
            <p className="mt-0.5">
              {t('addItem.existingMatchDesc', {
                name: existingMatch.name,
                qty: existingMatch.quantity,
                unit: existingMatch.unit,
                storage: t(`dashboard.storage.${existingMatch.storage}`),
              })}
            </p>
          </div>
        </div>
      )}

      {/* Status Banner for OCR / Indian DB */}
      {statusBanner && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
      >
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-stone-700">
            <Barcode className="h-3.5 w-3.5 text-stone-400" />
            <span>{t('addItem.fields.barcode')}</span>
          </label>
          <input
            type="text"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="8901725111014"
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            {t('addItem.fields.name')} *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('addItem.fields.namePlaceholder')}
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              {t('addItem.fields.quantity')}
            </label>
            <input
              type="number"
              min={0.1}
              step="0.1"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              {t('addItem.fields.unit')}
            </label>
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              {t('addItem.fields.storage')}
            </label>
            <select
              value={storage}
              onChange={(e) => setStorage(e.target.value as StorageType)}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            >
              <option value="fridge">{t('dashboard.storage.fridge')}</option>
              <option value="pantry">{t('dashboard.storage.pantry')}</option>
              <option value="freezer">{t('dashboard.storage.freezer')}</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              {t('addItem.fields.category')}
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>
        </div>

        {/* Expiry Date + Auto Indian DB Button */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
              <Calendar className="h-3.5 w-3.5 text-stone-400" />
              <span>{t('addItem.fields.expiryDate')}</span>
            </label>
            <button
              type="button"
              onClick={handleAutoIndianDb}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 transition-colors hover:bg-amber-200"
            >
              <DatabaseZap className="h-3 w-3" />
              <span>{t('addItem.autoIndianDbBtn')}</span>
            </button>
          </div>
          <input
            type="date"
            required
            value={expiryDate}
            onChange={(e) => {
              setExpiryDate(e.target.value)
              setExpirySource('manual')
            }}
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-stone-700">
              {t('addItem.fields.valueInr')}
            </label>
            <input
              type="number"
              min={0}
              value={estimatedValueInr}
              onChange={(e) => setEstimatedValueInr(Number(e.target.value))}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-stone-700">
              {t('addItem.fields.weightKg')}
            </label>
            <input
              type="number"
              min={0.05}
              step="0.05"
              value={weightKg}
              onChange={(e) => setWeightKg(Number(e.target.value))}
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-stone-700">
              {t('addItem.fields.batchCode')}
            </label>
            <input
              type="text"
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value)}
              placeholder="KA-01"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
          </div>
        </div>

        {submitMessage && (
          <div className="rounded-xl bg-emerald-600 px-3 py-2 text-center text-xs font-semibold text-white">
            {submitMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
        >
          {t('addItem.submit')}
        </button>
      </form>
    </div>
  )
}
