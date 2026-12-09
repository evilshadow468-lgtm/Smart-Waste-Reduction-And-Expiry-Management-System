import {
  AlertCircle,
  Barcode,
  Calendar,
  Camera,
  CheckCircle2,
  DatabaseZap,
  Loader2,
  ScanLine,
  Search,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { lookupBarcode, upsertItem } from '../api/pantryService'
import { CameraBarcodeScanner } from '../components/scanner/CameraBarcodeScanner'
import {
  CameraExpiryOcr,
  type OcrExpiryResult,
} from '../components/scanner/CameraExpiryOcr'
import {
  addDaysToDate,
  estimateExpiryFromIndianDB,
} from '../data/indianShelfLife'
import type { ExpirySource, PantryItem, StorageType } from '../types'

export function AddItemPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false)
  const [showOcrScanner, setShowOcrScanner] = useState(false)
  const [isLookingUp, setIsLookingUp] = useState(false)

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

  const handleBarcodeLookup = async (codeToLookup: string) => {
    const cleanCode = codeToLookup.trim()
    if (!cleanCode) return

    setBarcode(cleanCode)
    setIsLookingUp(true)
    setStatusBanner(null)

    try {
      const result = await lookupBarcode(cleanCode)

      if (result.existingItem) {
        setExistingMatch(result.existingItem)
        setName(result.existingItem.name)
        setCategory(result.existingItem.category)
        setUnit(result.existingItem.unit)
        setStorage(result.existingItem.storage)
        setQuantity(1)
        setEstimatedValueInr(
          result.catalogMatch?.estimatedValueInr ??
            Math.max(
              10,
              Math.round(
                result.existingItem.estimatedValueInr /
                  Math.max(1, result.existingItem.quantity),
              ),
            ),
        )
        setWeightKg(
          result.catalogMatch?.weightKg ??
            Number(
              Math.max(
                0.1,
                result.existingItem.weightKg /
                  Math.max(1, result.existingItem.quantity),
              ).toFixed(2),
            ),
        )
        setExpiryDate(
          result.estimatedExpiryDate ?? result.existingItem.expiryDate,
        )
        setExpirySource(
          result.expirySource ?? result.existingItem.expirySource,
        )
        return
      }

      setExistingMatch(null)

      if (result.catalogMatch) {
        setName(result.catalogMatch.name)
        setCategory(result.catalogMatch.category)
        setUnit(result.catalogMatch.defaultUnit)
        setStorage(result.catalogMatch.defaultStorage)
        setEstimatedValueInr(result.catalogMatch.estimatedValueInr)
        setWeightKg(result.catalogMatch.weightKg)
        setExpiryDate(
          result.estimatedExpiryDate ??
            addDaysToDate(new Date(), result.catalogMatch.defaultShelfLifeDays),
        )
        setExpirySource(result.expirySource ?? 'indian_db_fallback')

        const sourceLabel =
          result.source === 'openfoodfacts'
            ? 'Open Food Facts'
            : 'Indian Barcode Cache'
        setStatusBanner(
          `Found via ${sourceLabel}: ${result.catalogMatch.name}${
            result.shelfLifeTip ? ` · ${result.shelfLifeTip}` : ''
          }`,
        )
      } else {
        setStatusBanner(
          `Barcode ${cleanCode} not found in Open Food Facts or local cache. Enter the item name and use "Auto Indian DB" or scan the expiry stamp.`,
        )
      }
    } finally {
      setIsLookingUp(false)
    }
  }

  const handleBarcodeScanned = (scannedCode: string) => {
    setShowBarcodeScanner(false)
    void handleBarcodeLookup(scannedCode)
  }

  const handleOcrDetected = (result: OcrExpiryResult) => {
    setShowOcrScanner(false)
    setExpiryDate(result.expiryDate)
    setExpirySource('ocr')
    if (result.batchCode) {
      setBatchCode(result.batchCode)
    }
    setStatusBanner(
      `OCR detected expiry date ${result.expiryDate} (from "${result.rawMatch}")${
        result.batchCode ? ` · Batch ${result.batchCode}` : ''
      }`,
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

      {/* Real Camera Barcode & OCR Scanners */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowBarcodeScanner(true)}
          className="flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-900 shadow-xs transition-colors hover:bg-emerald-100"
        >
          <ScanLine className="h-4 w-4 text-emerald-600" />
          <span>{t('addItem.scanBarcodeBtn')}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowOcrScanner(true)}
          className="flex items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2.5 text-xs font-bold text-sky-900 shadow-xs transition-colors hover:bg-sky-100"
        >
          <Camera className="h-4 w-4 text-sky-600" />
          <span>{t('addItem.ocrCaptureBtn')}</span>
        </button>
      </div>

      {/* Barcode Lookup Loading Indicator */}
      {isLookingUp && (
        <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white p-3 text-xs font-semibold text-stone-700">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Looking up barcode in shelf & Open Food Facts...</span>
        </div>
      )}

      {/* Existing Shelf Match Alert */}
      {existingMatch && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              {t('addItem.existingMatchTitle', {
                qty: existingMatch.quantity,
                unit: existingMatch.unit,
              })}
            </p>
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

      {/* Status Banner for OpenFoodFacts / OCR / Indian DB */}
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
          <div className="flex gap-2">
            <input
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="8901725111014"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
            />
            <button
              type="button"
              disabled={!barcode.trim() || isLookingUp}
              onClick={() => void handleBarcodeLookup(barcode)}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Lookup</span>
            </button>
          </div>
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

      {/* Camera Modals */}
      {showBarcodeScanner && (
        <CameraBarcodeScanner
          onScanSuccess={handleBarcodeScanned}
          onClose={() => setShowBarcodeScanner(false)}
        />
      )}

      {showOcrScanner && (
        <CameraExpiryOcr
          onExpiryDetected={handleOcrDetected}
          onClose={() => setShowOcrScanner(false)}
        />
      )}
    </div>
  )
}
