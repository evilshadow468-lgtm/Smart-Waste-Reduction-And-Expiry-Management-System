import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Sparkles,
  Video,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { API_BASE_URL } from '../../api/client'
import { estimateExpiryFromIndianDB } from '../../data/indianShelfLife'
import type { StorageType } from '../../types'

export interface NonPackedSuggestion {
  id: string
  name: string
  category: string
  storage: StorageType
  defaultShelfLifeDays: number
  expiryDate: string
  unit: string
  weightKg: number
  estimatedValueInr: number
  confidencePct: number
  reason: string
}

interface NonPackedItemScannerProps {
  onSelectSuggestion: (suggestion: NonPackedSuggestion) => void
  onClose: () => void
}

interface VisualTemplate {
  id: string
  name: string
  category: string
  storage: StorageType
  unit: string
  weightKg: number
  estimatedValueInr: number
  targetHue: number // 0-360
  hueTolerance: number
  minSat: number
  minBri: number
  maxBri: number
  preferLowSat?: boolean
  reason: string
}

const INDIAN_NON_PACKED_TEMPLATES: VisualTemplate[] = [
  {
    id: 'tomatoes',
    name: 'Fresh Tomatoes (Tamatar)',
    category: 'Fresh Produce',
    storage: 'fridge',
    unit: 'g',
    weightKg: 0.5,
    estimatedValueInr: 30,
    targetHue: 8,
    hueTolerance: 24,
    minSat: 0.35,
    minBri: 0.25,
    maxBri: 0.9,
    reason: 'Rich red-orange hue matched loose tomatoes',
  },
  {
    id: 'bananas',
    name: 'Ripe Bananas (Yelakki)',
    category: 'Fresh Produce',
    storage: 'pantry',
    unit: 'bunch (6 pcs)',
    weightKg: 0.6,
    estimatedValueInr: 45,
    targetHue: 50,
    hueTolerance: 20,
    minSat: 0.32,
    minBri: 0.45,
    maxBri: 0.95,
    reason: 'Warm yellow tone matched ripe bananas',
  },
  {
    id: 'leafy-greens',
    name: 'Fresh Spinach / Coriander Leaves',
    category: 'Fresh Produce',
    storage: 'fridge',
    unit: 'bunch',
    weightKg: 0.25,
    estimatedValueInr: 25,
    targetHue: 120,
    hueTolerance: 42,
    minSat: 0.22,
    minBri: 0.15,
    maxBri: 0.85,
    reason: 'Natural green foliage color matched leafy greens',
  },
  {
    id: 'cut-fruit',
    name: 'Cut Papaya / Watermelon Bowl',
    category: 'Fresh Produce',
    storage: 'fridge',
    unit: 'bowl (400g)',
    weightKg: 0.4,
    estimatedValueInr: 50,
    targetHue: 22,
    hueTolerance: 24,
    minSat: 0.35,
    minBri: 0.35,
    maxBri: 0.92,
    reason: 'Bright coral-orange tone matched cut fruit',
  },
  {
    id: 'cooked-rice',
    name: 'Cooked Rice / Anna',
    category: 'Cooked Meals',
    storage: 'fridge',
    unit: 'container',
    weightKg: 0.5,
    estimatedValueInr: 55,
    targetHue: 45,
    hueTolerance: 180,
    minSat: 0,
    minBri: 0.62,
    maxBri: 0.98,
    preferLowSat: true,
    reason: 'Bright off-white texture matched cooked rice',
  },
  {
    id: 'curd-dahi',
    name: 'Homemade Curd / Dahi',
    category: 'Dairy',
    storage: 'fridge',
    unit: 'bowl (400g)',
    weightKg: 0.4,
    estimatedValueInr: 45,
    targetHue: 50,
    hueTolerance: 180,
    minSat: 0,
    minBri: 0.68,
    maxBri: 1.0,
    preferLowSat: true,
    reason: 'Creamy white surface matched curd or paneer',
  },
  {
    id: 'chapati-roti',
    name: 'Fresh Chapati / Roti',
    category: 'Breads & Grains',
    storage: 'pantry',
    unit: 'pack (6 pcs)',
    weightKg: 0.35,
    estimatedValueInr: 45,
    targetHue: 34,
    hueTolerance: 20,
    minSat: 0.18,
    minBri: 0.38,
    maxBri: 0.82,
    reason: 'Golden-wheat brown tones matched chapati or bread',
  },
  {
    id: 'dal-sambar',
    name: 'Cooked Dal / Sambar',
    category: 'Cooked Meals',
    storage: 'fridge',
    unit: 'container (500ml)',
    weightKg: 0.5,
    estimatedValueInr: 65,
    targetHue: 38,
    hueTolerance: 22,
    minSat: 0.35,
    minBri: 0.3,
    maxBri: 0.85,
    reason: 'Turmeric amber tone matched cooked dal or sambar',
  },
  {
    id: 'idli-batter',
    name: 'Idli / Dosa Batter',
    category: 'Fermented Staples',
    storage: 'fridge',
    unit: 'container (1kg)',
    weightKg: 1.0,
    estimatedValueInr: 85,
    targetHue: 45,
    hueTolerance: 180,
    minSat: 0,
    minBri: 0.65,
    maxBri: 0.98,
    preferLowSat: true,
    reason: 'Light ivory tone matched fermented batter',
  },
]

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min

  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
    if (h < 0) h += 360
  }

  const s = max === 0 ? 0 : d / max
  return { h, s, v: max }
}

function circularHueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360
  return diff > 180 ? 360 - diff : diff
}

function classifyCanvasHeuristically(canvas: HTMLCanvasElement): NonPackedSuggestion[] {
  const ctx = canvas.getContext('2d')
  if (!ctx) return []

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  let totalR = 0
  let totalG = 0
  let totalB = 0
  let count = 0

  // Focus on center 70% of frame to reduce background noise
  const startX = Math.floor(canvas.width * 0.15)
  const endX = Math.ceil(canvas.width * 0.85)
  const startY = Math.floor(canvas.height * 0.15)
  const endY = Math.ceil(canvas.height * 0.85)

  for (let y = startY; y < endY; y += 2) {
    for (let x = startX; x < endX; x += 2) {
      const idx = (y * canvas.width + x) * 4
      totalR += data[idx]
      totalG += data[idx + 1]
      totalB += data[idx + 2]
      count++
    }
  }

  if (count === 0) return []
  const avgR = totalR / count
  const avgG = totalG / count
  const avgB = totalB / count
  const { h, s, v } = rgbToHsv(avgR, avgG, avgB)

  const scored = INDIAN_NON_PACKED_TEMPLATES.map((tpl) => {
    let score = 50
    if (tpl.preferLowSat) {
      score += s < 0.22 ? 32 : -Math.round((s - 0.22) * 80)
      if (v >= tpl.minBri && v <= tpl.maxBri) score += 16
    } else {
      const hueDist = circularHueDistance(h, tpl.targetHue)
      const hueScore = Math.max(-25, 36 - (hueDist / tpl.hueTolerance) * 28)
      score += hueScore
      score += s >= tpl.minSat ? 14 : -12
      score += v >= tpl.minBri && v <= tpl.maxBri ? 10 : -8
    }

    const confidencePct = Math.max(42, Math.min(94, Math.round(score)))
    const est = estimateExpiryFromIndianDB(tpl.name, tpl.storage)
    return {
      id: tpl.id,
      name: tpl.name,
      category: tpl.category,
      storage: tpl.storage,
      defaultShelfLifeDays: est.shelfLifeDays,
      expiryDate: est.expiryDate,
      unit: tpl.unit,
      weightKg: tpl.weightKg,
      estimatedValueInr: tpl.estimatedValueInr,
      confidencePct,
      reason: tpl.reason,
    }
  })

  return scored
    .sort((a, b) => b.confidencePct - a.confidencePct)
    .slice(0, 3)
}

interface VisionApiPrediction {
  name: string
  category?: string
  storage?: StorageType
  shelfLifeDays?: number
  confidence?: number
  unit?: string
}

async function tryRemoteVisionClassify(
  blob: Blob,
): Promise<NonPackedSuggestion[] | null> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), 2200)
  try {
    const formData = new FormData()
    formData.append('file', blob, 'item.jpg')

    const response = await fetch(`${API_BASE_URL}/vision/classify`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    })
    if (!response.ok) return null
    const data = (await response.json()) as {
      predictions?: VisionApiPrediction[]
    }
    if (!data.predictions?.length) return null

    return data.predictions.slice(0, 3).map((pred, idx) => {
      const storage = pred.storage ?? 'fridge'
      const est = estimateExpiryFromIndianDB(pred.name, storage)
      return {
        id: `vision-${idx}-${pred.name}`,
        name: pred.name,
        category: pred.category ?? est.category,
        storage,
        defaultShelfLifeDays: pred.shelfLifeDays ?? est.shelfLifeDays,
        expiryDate: est.expiryDate,
        unit: pred.unit ?? 'portion',
        weightKg: 0.4,
        estimatedValueInr: 45,
        confidencePct: Math.round((pred.confidence ?? 0.8) * 100),
        reason: 'Matched via Vision API',
      }
    })
  } catch {
    return null
  } finally {
    window.clearTimeout(timeoutId)
  }
}

export function NonPackedItemScanner({
  onSelectSuggestion,
  onClose,
}: NonPackedItemScannerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [suggestions, setSuggestions] = useState<NonPackedSuggestion[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const stopVideoStream = useCallback(() => {
    const stream = streamRef.current
    streamRef.current = null
    if (stream) {
      stream.getTracks().forEach((track) => track.stop())
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setIsLiveCameraOpen(false)
  }, [])

  useEffect(() => {
    return () => {
      stopVideoStream()
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl, stopVideoStream])

  const analyzeImageSource = async (
    source: HTMLVideoElement | HTMLImageElement,
    blobForApi: Blob,
    displayUrl: string,
  ) => {
    setErrorMsg(null)
    setIsAnalyzing(true)
    setSuggestions([])
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return displayUrl
    })

    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 160
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    }

    try {
      const remoteResults = await tryRemoteVisionClassify(blobForApi)
      if (remoteResults && remoteResults.length > 0) {
        setSuggestions(remoteResults)
      } else {
        setSuggestions(classifyCanvasHeuristically(canvas))
      }
    } finally {
      setIsAnalyzing(false)
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      void analyzeImageSource(img, file, url)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setErrorMsg('Unable to decode the selected image.')
    }
    img.src = url
  }

  const handleStartLiveCamera = async () => {
    setErrorMsg(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Live camera unavailable. Use "Snap / Upload Photo" below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      setIsLiveCameraOpen(true)
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play().catch(() => undefined)
        }
      })
    } catch {
      setErrorMsg(
        'Camera permission denied or busy. Use "Snap / Upload Photo" instead.',
      )
    }
  }

  const handleCaptureFrame = () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) return

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    canvas.toBlob(
      (blob) => {
        stopVideoStream()
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const img = new Image()
        img.onload = () => {
          void analyzeImageSource(img, blob, url)
        }
        img.src = url
      },
      'image/jpeg',
      0.88,
    )
  }

  const handleClose = () => {
    stopVideoStream()
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Non-Packed Item"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-600" />
            <span className="text-sm font-bold text-stone-900">
              Scan Non-Packed Food
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close non-packed scanner"
            className="rounded-lg bg-stone-100 p-1.5 text-stone-600 hover:bg-stone-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[82vh] space-y-3 overflow-y-auto p-4">
          <p className="text-xs text-stone-600">
            Snap loose produce, bakery items, grains, or home-cooked meals
            without barcodes to get instant Indian shelf-life suggestions.
          </p>

          {isLiveCameraOpen && (
            <div className="space-y-2">
              <div className="overflow-hidden rounded-xl bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="max-h-56 w-full object-cover"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="flex-1 rounded-xl bg-amber-600 py-2 text-xs font-bold text-white hover:bg-amber-700"
                >
                  Capture & Identify
                </button>
                <button
                  type="button"
                  onClick={stopVideoStream}
                  className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {!isLiveCameraOpen && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Snap / Upload Photo</span>
              </button>

              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => void handleStartLiveCamera()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-100 disabled:opacity-60"
              >
                <Video className="h-4 w-4 text-amber-600" />
                <span>Live Camera</span>
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          {previewUrl && !isLiveCameraOpen && (
            <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
              <img
                src={previewUrl}
                alt="Captured non-packed item"
                className="max-h-40 w-full object-cover"
              />
            </div>
          )}

          {isAnalyzing && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
              <span>Identifying loose food item...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="space-y-2">
              <p className="flex items-center gap-1 text-xs font-bold text-stone-800">
                <Camera className="h-3.5 w-3.5 text-emerald-600" />
                <span>Top 3 Suggestions (Tap to Confirm)</span>
              </p>

              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSuggestion(item)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50/70"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-stone-900">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-600">
                      {item.category} · {item.storage} · ~{item.defaultShelfLifeDays}d
                      shelf life
                    </p>
                    <p className="mt-0.5 text-[10px] text-stone-400">
                      {item.reason}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {item.confidencePct}%
                    </span>
                    <Check className="h-4 w-4 text-emerald-600" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
