import {
  Camera,
  Check,
  Crosshair,
  RotateCcw,
  ScanLine,
  Upload,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from 'react'
import { createWorker } from 'tesseract.js'

export interface OcrExpiryResult {
  expiryDate: string // YYYY-MM-DD
  batchCode?: string
  rawText: string
  rawMatch?: string
}

interface CameraExpiryOcrProps {
  onExpiryDetected: (result: OcrExpiryResult) => void
  onClose: () => void
}

interface FocusReticle {
  xPx: number
  yPx: number
  status: 'focusing' | 'locked' | 'unsupported'
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function normalizeYear(rawYear: string): number | null {
  const num = Number(rawYear)
  if (Number.isNaN(num)) return null
  if (rawYear.length === 2) {
    return num >= 70 ? 1900 + num : 2000 + num
  }
  if (rawYear.length === 4 && num >= 2020 && num <= 2040) {
    return num
  }
  return null
}

function isValidDateParts(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12) return false
  const maxDay = daysInMonth(year, month)
  return day >= 1 && day <= maxDay
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!isValidDateParts(year, month, day)) return null
  return `${year}-${pad2(month)}-${pad2(day)}`
}

/**
 * Normalizes common OCR confusions inside date-like tokens while keeping
 * letters intact for month names and EXP/BB/USE-BY keywords.
 */
function cleanOcrTextForDates(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[|]/g, '/')
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}

function fixNumericToken(token: string): string {
  return token
    .replace(/[OQ]/g, '0')
    .replace(/[IL!]/g, '1')
    .replace(/Z/g, '2')
    .replace(/S/g, '5')
    .replace(/B/g, '8')
}

export function extractExpiryDateFromText(rawText: string): string | null {
  const text = cleanOcrTextForDates(rawText)
  if (!text) return null

  // Split into lines so we can prioritize lines mentioning EXP / BB / USE BY
  // and avoid picking MFG / PKD dates if an expiry date is also present.
  const lines = text.split(/\n+/)
  const expiryLines = lines.filter((l) =>
    /(EXP|EXPIRY|EXP\.|BB|BEST\s*BEF|USE\s*BY|VALID\s*(?:TILL|UNTIL|THRU))/.test(
      l,
    ),
  )
  const searchPool =
    expiryLines.length > 0
      ? [...expiryLines, ...lines.filter((l) => !/(\bMFG\b|\bPKD\b|\bMFD\b)/.test(l))]
      : lines

  const candidates: { date: string; priority: number }[] = []

  const addCandidate = (iso: string | null, priority: number) => {
    if (!iso) return
    // Reject obvious old manufacturing years before 2024 unless nothing else exists
    const year = Number(iso.slice(0, 4))
    const adjustedPriority = year < 2024 ? priority - 5 : priority
    candidates.push({ date: iso, priority: adjustedPriority })
  }

  for (let idx = 0; idx < searchPool.length; idx++) {
    const line = searchPool[idx]
    const basePrio = idx < expiryLines.length ? 20 : 10

    // 1. YYYY-MM-DD or YYYY/MM/DD
    for (const m of line.matchAll(
      /\b([0-9OIL!SZB]{4})[\/\-.]([0-9OIL!SZB]{1,2})[\/\-.]([0-9OIL!SZB]{1,2})\b/g,
    )) {
      const y = normalizeYear(fixNumericToken(m[1]))
      const mo = Number(fixNumericToken(m[2]))
      const d = Number(fixNumericToken(m[3]))
      if (y) addCandidate(toIsoDate(y, mo, d), basePrio + 3)
    }

    // 2. DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (and 2-digit year DD/MM/YY)
    for (const m of line.matchAll(
      /\b([0-9OIL!SZB]{1,2})\s*[\/\-.]\s*([0-9OIL!SZB]{1,2})\s*[\/\-.]\s*([0-9OIL!SZB]{2,4})\b/g,
    )) {
      const a = Number(fixNumericToken(m[1]))
      const b = Number(fixNumericToken(m[2]))
      const y = normalizeYear(fixNumericToken(m[3]))
      if (!y) continue

      // Indian / standard DD/MM first; if day > 12 and month <= 12, swap
      if (a >= 1 && a <= 31 && b >= 1 && b <= 12) {
        if (a > 12) {
          addCandidate(toIsoDate(y, b, a), basePrio + 4)
        } else {
          addCandidate(toIsoDate(y, b, a), basePrio + 2)
          // Also keep MM/DD fallback slightly lower priority if ambiguous
          if (b > 12 && a <= 12) {
            addCandidate(toIsoDate(y, a, b), basePrio + 1)
          }
        }
      }
    }

    // 3. Named month + day + year (e.g., 15 AUG 2026 or AUG 15, 2026)
    for (const m of line.matchAll(
      /\b([A-Z]{3,9})\s+([0-9OIL!SZB]{1,2})(?:ST|ND|RD|TH)?,?\s+([0-9OIL!SZB]{2,4})\b/g,
    )) {
      const mo = MONTH_MAP[m[1].toLowerCase()]
      const d = Number(fixNumericToken(m[2]))
      const y = normalizeYear(fixNumericToken(m[3]))
      if (mo && y) addCandidate(toIsoDate(y, mo, d), basePrio + 3)
    }

    // 4. Named month + year (e.g., DEC 2026, OCT/26, FEB-2027) -> last day of month
    for (const m of line.matchAll(
      /\b([A-Z]{3,9})\s*[\/\-.]?\s*([0-9OIL!SZB]{2,4})\b/g,
    )) {
      const mo = MONTH_MAP[m[1].toLowerCase()]
      const y = normalizeYear(fixNumericToken(m[2]))
      if (mo && y) {
        const lastDay = daysInMonth(y, mo)
        addCandidate(toIsoDate(y, mo, lastDay), basePrio + 1)
      }
    }

    // 5. MM/YYYY or MM/YY -> last day of month
    for (const m of line.matchAll(
      /\b([0-9OIL!SZB]{1,2})\s*[\/\-.]\s*([0-9OIL!SZB]{2,4})\b/g,
    )) {
      const mo = Number(fixNumericToken(m[1]))
      const y = normalizeYear(fixNumericToken(m[2]))
      if (mo >= 1 && mo <= 12 && y) {
        const lastDay = daysInMonth(y, mo)
        addCandidate(toIsoDate(y, mo, lastDay), basePrio)
      }
    }
  }

  if (candidates.length === 0) return null
  candidates.sort((a, b) => b.priority - a.priority)
  return candidates[0].date
}

function extractBatchCode(rawText: string): string | undefined {
  const match = rawText.match(
    /\b(?:BATCH|LOT|B\.?\s*NO\.?|BATCH\s*NO\.?)[:\s#-]*([A-Z0-9-]{3,16})\b/i,
  )
  return match?.[1]?.toUpperCase()
}

/**
 * Creates a preprocessed canvas for OCR.
 * Mode 'balanced' preserves thin/faint ink; 'high_contrast' boosts faint labels.
 */
function buildProcessedCanvas(
  source: HTMLVideoElement | HTMLImageElement,
  mode: 'balanced' | 'high_contrast',
): HTMLCanvasElement {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight

  const safeW = srcWidth || 1280
  const safeH = srcHeight || 720
  const targetWidth = Math.min(1800, Math.max(1100, safeW))
  const scale = targetWidth / safeW

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(safeW * scale)
  canvas.height = Math.round(safeH * scale)

  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  if (mode === 'balanced') {
    ctx.filter = 'grayscale(100%) contrast(145%) brightness(105%)'
  } else {
    ctx.filter = 'grayscale(100%) contrast(210%) brightness(110%)'
  }

  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  ctx.filter = 'none'
  return canvas
}

export function CameraExpiryOcr({ onExpiryDetected, onClose }: CameraExpiryOcrProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [cameraError, setCameraError] = useState<string | null>(null)
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [statusText, setStatusText] = useState<string>(
    'Tap on the expiry date to focus, then capture or upload a clear photo.',
  )
  const [detectedDate, setDetectedDate] = useState<string>('')
  const [detectedBatch, setDetectedBatch] = useState<string | undefined>(
    undefined,
  )
  const [rawSnippet, setRawSnippet] = useState<string>('')
  const [reticle, setReticle] = useState<FocusReticle | null>(null)

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  const startCamera = useCallback(async () => {
    setCameraError(null)
    stopCamera()

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera API is unavailable in this browser. Use "Upload Photo" instead.',
      )
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
    } catch {
      setCameraError(
        'Could not access rear camera. Check camera permission or upload a photo.',
      )
    }
  }, [stopCamera])

  useEffect(() => {
    void startCamera()
    return () => {
      stopCamera()
    }
  }, [startCamera, stopCamera])

  const handleTapToFocus = async (e: MouseEvent<HTMLVideoElement>) => {
    const video = videoRef.current
    if (!video) return

    const rect = video.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const xPx = e.clientX - rect.left
    const yPx = e.clientY - rect.top
    const nx = Math.min(1, Math.max(0, xPx / rect.width))
    const ny = Math.min(1, Math.max(0, yPx / rect.height))

    setReticle({ xPx, yPx, status: 'focusing' })

    const track = streamRef.current?.getVideoTracks()?.[0]
    if (!track) {
      setReticle({ xPx, yPx, status: 'unsupported' })
      return
    }

    try {
      const caps = (track.getCapabilities?.() ?? {}) as Record<string, unknown>
      const focusModes = Array.isArray(caps.focusMode)
        ? (caps.focusMode as string[])
        : []

      const advancedConstraint: Record<string, unknown> = {}
      if (focusModes.includes('manual')) {
        advancedConstraint.focusMode = 'manual'
      } else if (focusModes.includes('single-shot')) {
        advancedConstraint.focusMode = 'single-shot'
      } else if (focusModes.includes('continuous')) {
        advancedConstraint.focusMode = 'continuous'
      }

      if ('pointsOfInterest' in caps) {
        advancedConstraint.pointsOfInterest = [{ x: nx, y: ny }]
      }

      if (Object.keys(advancedConstraint).length > 0) {
        await track.applyConstraints({
          advanced: [advancedConstraint as MediaTrackConstraintSet],
        })
        setReticle({ xPx, yPx, status: 'locked' })
        setStatusText('Focus adjusted to tapped area.')
      } else {
        setReticle({ xPx, yPx, status: 'unsupported' })
        setStatusText(
          'Browser locks auto-focus; hold ~10–15 cm away and tap Capture.',
        )
      }
    } catch {
      setReticle({ xPx, yPx, status: 'unsupported' })
    }

    window.setTimeout(() => {
      setReticle((prev) => (prev ? null : null))
    }, 1200)
  }

  const runOcrPasses = async (
    imageSource: HTMLVideoElement | HTMLImageElement,
  ) => {
    setProcessing(true)
    setDetectedDate('')
    setDetectedBatch(undefined)
    setRawSnippet('')
    setStatusText('Reading expiry date with OCR...')

    const worker = await createWorker('eng')
    try {
      await worker.setParameters({
        tessedit_char_whitelist:
          '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/.-: ',
      })

      const balancedCanvas = buildProcessedCanvas(imageSource, 'balanced')
      const firstPass = await worker.recognize(balancedCanvas)
      const firstText = firstPass.data.text || ''
      let dateFound = extractExpiryDateFromText(firstText)
      let combinedText = firstText

      if (!dateFound) {
        setStatusText('Trying high-contrast pass on label...')
        const highContrastCanvas = buildProcessedCanvas(
          imageSource,
          'high_contrast',
        )
        const secondPass = await worker.recognize(highContrastCanvas)
        const secondText = secondPass.data.text || ''
        combinedText = `${firstText}\n---\n${secondText}`
        dateFound = extractExpiryDateFromText(secondText)
      }

      const batchFound = extractBatchCode(combinedText)
      setRawSnippet(combinedText.trim().slice(0, 180))

      if (dateFound) {
        setDetectedDate(dateFound)
        setDetectedBatch(batchFound)
        setStatusText(`Detected expiry date: ${dateFound}`)
      } else {
        setStatusText(
          'Could not clearly read a date. Enter/adjust it below or retake closer.',
        )
      }
    } catch {
      setStatusText(
        'OCR failed to process image. You can still enter the date below.',
      )
    } finally {
      await worker.terminate()
      setProcessing(false)
    }
  }

  const handleCapturePhoto = async () => {
    const video = videoRef.current
    if (!video || video.readyState < 2) return

    const snapCanvas = document.createElement('canvas')
    snapCanvas.width = video.videoWidth || 1280
    snapCanvas.height = video.videoHeight || 720
    const ctx = snapCanvas.getContext('2d')
    if (!ctx) return

    ctx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height)
    const dataUrl = snapCanvas.toDataURL('image/jpeg', 0.92)
    setCapturedPreview(dataUrl)
    stopCamera()

    const img = new Image()
    img.onload = () => {
      void runOcrPasses(img)
    }
    img.src = dataUrl
  }

  const handleUploadFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      setCapturedPreview(reader.result)
      stopCamera()

      const img = new Image()
      img.onload = () => {
        void runOcrPasses(img)
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  }

  const handleRetake = () => {
    setCapturedPreview(null)
    setDetectedDate('')
    setDetectedBatch(undefined)
    setRawSnippet('')
    setStatusText(
      'Tap on the expiry date to focus, then capture or upload a clear photo.',
    )
    void startCamera()
  }

  const handleConfirm = () => {
    if (!detectedDate) return
    onExpiryDetected({
      expiryDate: detectedDate,
      batchCode: detectedBatch,
      rawText: rawSnippet,
      rawMatch: detectedDate
    })
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-stone-900">
              Scan Expiry Date (OCR)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera()
              onClose()
            }}
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
            aria-label="Close OCR scanner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-950">
          {capturedPreview ? (
            <img
              src={capturedPreview}
              alt="Captured packaging label"
              className="max-h-60 w-full object-contain"
            />
          ) : cameraError ? (
            <div className="flex h-52 items-center justify-center p-4 text-center text-xs text-rose-200">
              {cameraError}
            </div>
          ) : (
            <div className="relative">
              <video
                ref={videoRef}
                playsInline
                muted
                onClick={(e) => void handleTapToFocus(e)}
                className="h-56 w-full cursor-crosshair object-cover"
              />
              {reticle && (
                <div
                  style={{ left: reticle.xPx, top: reticle.yPx }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full border-2 transition-transform ${
                      reticle.status === 'locked'
                        ? 'scale-95 border-emerald-400 bg-emerald-400/15'
                        : 'border-amber-300 bg-amber-300/15'
                    }`}
                  >
                    <Crosshair className="h-4 w-4 text-white" />
                  </div>
                </div>
              )}
              <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white">
                Tap date to focus
              </div>
            </div>
          )}
        </div>

        <p className="text-xs font-medium text-stone-600">{statusText}</p>

        <div className="flex items-center gap-2">
          {!capturedPreview && !cameraError && (
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleCapturePhoto()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              <span>Capture & Scan</span>
            </button>
          )}

          {capturedPreview && (
            <button
              type="button"
              disabled={processing}
              onClick={handleRetake}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retake</span>
            </button>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Photo</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadFile}
            className="hidden"
          />
        </div>

        <div className="space-y-1 pt-1">
          <label className="block text-[11px] font-semibold text-stone-700">
            Detected / Editable Expiry Date
          </label>
          <input
            type="date"
            value={detectedDate}
            onChange={(e) => setDetectedDate(e.target.value)}
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
        </div>

        {rawSnippet && (
          <details className="rounded-xl bg-stone-50 p-2 text-[10px] text-stone-500">
            <summary className="cursor-pointer font-semibold text-stone-600">
              View OCR raw text
            </summary>
            <pre className="mt-1 whitespace-pre-wrap break-all font-mono">
              {rawSnippet}
            </pre>
          </details>
        )}

        <button
          type="button"
          disabled={!detectedDate || processing}
          onClick={handleConfirm}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          <span>{processing ? 'Scanning...' : 'Use Expiry Date'}</span>
        </button>
      </div>
    </div>
  )
}