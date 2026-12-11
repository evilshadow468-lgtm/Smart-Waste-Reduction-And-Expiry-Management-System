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
import { createWorker } from 'tesseract.js'
import { getStoredUser } from '../api/authService'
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

function normalizeYear(rawYear: string): number {
  const n = Number(rawYear)
  if (rawYear.length === 2) {
    return n >= 70 ? 1900 + n : 2000 + n
  }
  return n
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    year < 2020 ||
    year > 2040
  ) {
    return null
  }
  const d = new Date(Date.UTC(year, month - 1, day))
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function extractExpiryDateFromOcrText(rawText: string): string | null {
  const cleaned = rawText
    .toUpperCase()
    .replace(/[|]/g, '/')
    .replace(/(?<=\d)[O](?=\d)/g, '0')
    .replace(/(?<=\d)[I](?=\d)/g, '1')
    .replace(/(?<=\d)[S](?=\d)/g, '5')

  const dmyMatches = [
    ...cleaned.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g),
  ]
  for (const m of dmyMatches) {
    const iso = toIsoDate(
      normalizeYear(m[3]),
      Number(m[2]),
      Number(m[1]),
    )
    if (iso) return iso
  }

  const ymdMatches = [
    ...cleaned.matchAll(/\b(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/g),
  ]
  for (const m of ymdMatches) {
    const iso = toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]))
    if (iso) return iso
  }

  const myMatches = [
    ...cleaned.matchAll(/\b(0?[1-9]|1[0-2])[./-](20\d{2})\b/g),
  ]
  for (const m of myMatches) {
    const month = Number(m[1])
    const year = Number(m[2])
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    const iso = toIsoDate(year, month, lastDay)
    if (iso) return iso
  }

  const months: Record<string, number> = {
    JAN: 1,
    FEB: 2,
    MAR: 3,
    APR: 4,
    MAY: 5,
    JUN: 6,
    JUL: 7,
    AUG: 8,
    SEP: 9,
    OCT: 10,
    NOV: 11,
    DEC: 12,
  }
  const namedMatches = [
    ...cleaned.matchAll(
      /\b(?:(\d{1,2})\s+)?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*[\s,/-]+(\d{2,4})\b/g,
    ),
  ]
  for (const m of namedMatches) {
    const month = months[m[2]]
    const year = normalizeYear(m[3])
    const day = m[1]
      ? Number(m[1])
      : new Date(Date.UTC(year, month, 0)).getUTCDate()
    const iso = toIsoDate(year, month, day)
    if (iso) return iso
  }

  return null
}

function buildEnhancedCanvas(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const targetWidth = Math.min(1600, Math.max(900, img.naturalWidth * 2))
      const scale = targetWidth / Math.max(1, img.naturalWidth)
      const targetHeight = Math.max(240, Math.round(img.naturalHeight * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetWidth
      canvas.height = targetHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(canvas)
        return
      }

      ctx.filter = 'grayscale(100%) contrast(180%) brightness(105%)'
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const data = imageData.data
      for (let i = 0; i < data.length; i += 4) {
        const avg = (data[i] + data[i + 1] + data[i + 2]) / 3
        const val = avg > 145 ? 255 : avg < 95 ? 0 : avg
        data[i] = val
        data[i + 1] = val
        data[i + 2] = val
      }
      ctx.putImageData(imageData, 0, 0)
      resolve(canvas)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

export function AddItemPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const currentUser = getStoredUser()

  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false)
  const [showOcrScanner, setShowOcrScanner] = useState(false)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [isReadingPhotoOcr, setIsReadingPhotoOcr] = useState(false)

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
    const parsedFromMatch = extractExpiryDateFromOcrText(result.rawMatch ?? result.rawText ?? result.expiryDate)
    const finalExpiry = parsedFromMatch || result.expiryDate
    setExpiryDate(finalExpiry)
    setExpirySource('ocr')
    if (result.batchCode) {
      setBatchCode(result.batchCode)
    }
    setStatusBanner(
      `OCR detected expiry date ${finalExpiry} (from "${result.rawMatch}")${
        result.batchCode ? ` · Batch ${result.batchCode}` : ''
      }`,
    )
  }

  const handlePhotoExpiryUpload = async (file: File) => {
    setIsReadingPhotoOcr(true)
    setStatusBanner(null)
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null
    try {
      const canvas = await buildEnhancedCanvas(file)
      worker = await createWorker('eng')
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789/.-ABCDEFGHIJKLMNOPQRSTUVWXYZ ',
      })
      const { data } = await worker.recognize(canvas)
      const rawText = (data.text || '').trim()
      const detectedIso = extractExpiryDateFromOcrText(rawText)

      if (detectedIso) {
        setExpiryDate(detectedIso)
        setExpirySource('ocr')
        setStatusBanner(
          `OCR detected expiry date ${detectedIso} from photo.`,
        )
      } else {
        setStatusBanner(
          `Could not clearly read a date from photo${
            rawText ? ` (read: "${rawText.slice(0, 60)}")` : ''
          }. Try cropping closer to the date or pick it manually.`,
        )
      }
    } catch {
      setStatusBanner('Photo OCR failed. Please pick the expiry date manually.')
    } finally {
      if (worker) {
        await worker.terminate()
      }
      setIsReadingPhotoOcr(false)
    }
  }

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
        addedBy: currentUser?.name || 'User',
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

      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-sky-300 bg-white px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50">
        <Camera className="h-3.5 w-3.5 text-sky-600" />
        <span>
          {isReadingPhotoOcr
            ? 'Reading date from photo...'
            : 'Upload / Snap Expiry Photo (High-Contrast OCR)'}
        </span>
        <input
          type="file"
          accept="image/*"
          disabled={isReadingPhotoOcr}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) {
              void handlePhotoExpiryUpload(file)
            }
            e.target.value = ''
          }}
          className="hidden"
        />
      </label>

      {(isLookingUp || isReadingPhotoOcr) && (
        <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white p-3 text-xs font-semibold text-stone-700">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>
            {isReadingPhotoOcr
              ? 'Enhancing image contrast and reading expiry date...'
              : 'Looking up barcode in shelf & Open Food Facts...'}
          </span>
        </div>
      )}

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

      {statusBanner && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{statusBanner}</span>
        </div>
      )}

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

        {category.toLowerCase() === 'medicine' && (
  <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
    <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
      Medicine Details &amp; Safety
    </p>
    <div className="grid grid-cols-2 gap-2">
      <div>
        <label className="mb-1 block text-[11px] font-semibold text-stone-700">
          Dosage / Strength
        </label>
        <input
          type="text"
          name="medicineDosage"
          placeholder="e.g., 500mg, 10ml"
          className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 outline-none focus:border-emerald-500"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-semibold text-stone-700">
          Storage Condition
        </label>
        <input
          type="text"
          name="medicineStorage"
          placeholder="e.g., Cool & dry, <25°C"
          className="w-full rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 outline-none focus:border-emerald-500"
        />
      </div>
    </div>
    <label className="flex items-center gap-2 text-xs text-stone-700">
      <input
        type="checkbox"
        name="medicinePrescription"
        className="rounded border-stone-300 text-emerald-600 focus:ring-emerald-500"
      />
      <span>Requires prescription (Rx) — not eligible for community sharing</span>
    </label>
    {expiryDate && new Date(expiryDate) < new Date(new Date().toDateString()) && (
      <p className="rounded-lg bg-red-100 px-2.5 py-1.5 text-[11px] font-semibold text-red-800">
        Warning: This medicine is past its expiry date. Dispose of safely and do not consume or share.
      </p>
    )}
  </div>
)}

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