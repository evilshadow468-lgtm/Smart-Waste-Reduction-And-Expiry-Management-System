import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Video,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createWorker } from 'tesseract.js'
import { formatIsoDate } from '../../data/indianShelfLife'

export interface OcrExpiryResult {
  expiryDate: string
  rawMatch: string
  batchCode?: string
  rawText: string
}

interface CameraExpiryOcrProps {
  onExpiryDetected: (result: OcrExpiryResult) => void
  onClose: () => void
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
}

function normalizeYear(rawYear: string): number {
  const num = Number(rawYear)
  if (rawYear.length === 2) {
    return 2000 + num
  }
  return num
}

function buildValidIsoDate(year: number, monthIndex: number, day: number): string | null {
  if (year < 2020 || year > 2040) return null
  if (monthIndex < 0 || monthIndex > 11) return null
  if (day < 1 || day > 31) return null

  const candidate = new Date(year, monthIndex, day)
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== monthIndex ||
    candidate.getDate() !== day
  ) {
    return null
  }
  return formatIsoDate(candidate)
}

function lastDayOfMonthIso(year: number, monthIndex: number): string | null {
  if (year < 2020 || year > 2040 || monthIndex < 0 || monthIndex > 11) {
    return null
  }
  const lastDay = new Date(year, monthIndex + 1, 0)
  return formatIsoDate(lastDay)
}

function parseIndianExpiryDate(
  text: string,
): { expiryDate: string; rawMatch: string; batchCode?: string } | null {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (!normalized) return null

  // Extract optional batch code like "BATCH NO: KA123" or "BN 45B"
  const batchMatch = normalized.match(
    /(?:BATCH(?:\s*NO)?|B\.?\s*N\.?|LOT)\s*[:.\-#]?\s*([A-Z0-9-]{3,14})/i,
  )
  const batchCode = batchMatch?.[1]?.toUpperCase()

  const datePatterns: RegExp[] = [
    // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY or DD/MM/YY
    /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/gi,
    // DD MMM YYYY or DD-MMM-YY or DD MMM YY
    /\b(\d{1,2})[\s./-](JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*[\s./-]+(\d{2,4})\b/gi,
    // MMM YYYY or MMM YY (e.g. DEC 2026)
    /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*[\s./-]+(\d{2,4})\b/gi,
    // MM/YYYY or MM-YY
    /\b(\d{1,2})[./-](\d{2,4})\b/gi,
  ]

  const tryExtractFromSegment = (
    segment: string,
  ): { expiryDate: string; rawMatch: string } | null => {
    // 1. DD/MM/YYYY or DD-MM-YY
    const numericFull = Array.from(segment.matchAll(datePatterns[0]))
    for (const match of numericFull) {
      const day = Number(match[1])
      const month = Number(match[2]) - 1
      const year = normalizeYear(match[3])
      const iso = buildValidIsoDate(year, month, day)
      if (iso) return { expiryDate: iso, rawMatch: match[0] }
    }

    // 2. DD MMM YYYY or DD-MMM-YY
    const namedDayMonth = Array.from(segment.matchAll(datePatterns[1]))
    for (const match of namedDayMonth) {
      const day = Number(match[1])
      const month = MONTH_MAP[match[2].toLowerCase()]
      const year = normalizeYear(match[3])
      if (month !== undefined) {
        const iso = buildValidIsoDate(year, month, day)
        if (iso) return { expiryDate: iso, rawMatch: match[0] }
      }
    }

    // 3. MMM YYYY
    const namedMonthYear = Array.from(segment.matchAll(datePatterns[2]))
    for (const match of namedMonthYear) {
      const month = MONTH_MAP[match[1].toLowerCase()]
      const year = normalizeYear(match[2])
      if (month !== undefined) {
        const iso = lastDayOfMonthIso(year, month)
        if (iso) return { expiryDate: iso, rawMatch: match[0] }
      }
    }

    // 4. MM/YYYY or MM/YY
    const monthYearMatches = Array.from(segment.matchAll(datePatterns[3]))
    for (const match of monthYearMatches) {
      const month = Number(match[1]) - 1
      const year = normalizeYear(match[2])
      const iso = lastDayOfMonthIso(year, month)
      if (iso) return { expiryDate: iso, rawMatch: match[0] }
    }

    return null
  }

  // First priority: segments anchored by EXP / USE BY / BEST BEFORE / BB / B.B.
  const keywordRegex =
    /(?:EXP(?:IRY)?(?:\s*DATE)?|USE\s*BY|BEST\s*BEFORE|B\.?\s*B\.?)[^A-Z0-9]{0,6}([^;\n]{4,36})/gi
  const keywordMatches = Array.from(normalized.matchAll(keywordRegex))
  for (const kwMatch of keywordMatches) {
    const parsed = tryExtractFromSegment(kwMatch[1])
    if (parsed) {
      return { ...parsed, batchCode }
    }
  }

  // Fallback: scan full text, removing PKD/MFG segments if present
  const withoutMfg = normalized.replace(
    /(?:PKD|MFD|MFG)(?:\s*DATE)?[^A-Z0-9]{0,6}\d{1,2}[./-][A-Z0-9]{1,4}[./-]\d{2,4}/gi,
    ' ',
  )
  const fallbackParsed =
    tryExtractFromSegment(withoutMfg) ?? tryExtractFromSegment(normalized)

  if (!fallbackParsed) return null
  return { ...fallbackParsed, batchCode }
}

export function CameraExpiryOcr({
  onExpiryDetected,
  onClose,
}: CameraExpiryOcrProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progressPct, setProgressPct] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [ocrTextPreview, setOcrTextPreview] = useState<string | null>(null)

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

  const runOcrOnSource = async (
    imageSource: File | Blob | string,
    objectUrlForPreview?: string,
  ) => {
    setErrorMsg(null)
    setOcrTextPreview(null)
    setIsProcessing(true)
    setProgressPct(10)

    if (objectUrlForPreview) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return objectUrlForPreview
      })
    }

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null
    try {
      worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setProgressPct(Math.max(15, Math.round(m.progress * 100)))
          }
        },
      })

      const {
        data: { text },
      } = await worker.recognize(imageSource)

      setOcrTextPreview(text.trim() || '(No readable text detected)')
      const parsed = parseIndianExpiryDate(text)

      if (!parsed) {
        setErrorMsg(
          'Could not find an EXP / USE BY / BEST BEFORE date in that photo. Try a closer, well-lit shot of the date stamp.',
        )
        return
      }

      onExpiryDetected({
        expiryDate: parsed.expiryDate,
        rawMatch: parsed.rawMatch,
        batchCode: parsed.batchCode,
        rawText: text.trim(),
      })
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'OCR failed to process the image.'
      setErrorMsg(msg)
    } finally {
      if (worker) {
        await worker.terminate().catch(() => undefined)
      }
      setIsProcessing(false)
    }
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    void runOcrOnSource(file, url)
    e.target.value = ''
  }

  const handleStartLiveCamera = async () => {
    setErrorMsg(null)
    if (
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setErrorMsg(
        'Live video requires HTTPS or localhost. Use "Snap / Upload Photo" below instead.',
      )
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        'Live video camera is unavailable on this browser. Use "Snap / Upload Photo" instead.',
      )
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
        'Camera permission denied or camera busy. You can still use "Snap / Upload Photo" below.',
      )
    }
  }

  const handleCaptureVideoFrame = () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    stopVideoStream()

    canvas.toBlob(
      (blob) => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        void runOcrOnSource(blob, url)
      },
      'image/jpeg',
      0.92,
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
      aria-label="OCR Expiry Date Capture"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-sky-600" />
            <span className="text-sm font-bold text-stone-900">
              Scan Expiry Stamp (OCR)
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close OCR scanner"
            className="rounded-lg bg-stone-100 p-1.5 text-stone-600 hover:bg-stone-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <p className="text-xs text-stone-600">
            Capture a clear photo of <span className="font-semibold">EXP</span>,{' '}
            <span className="font-semibold">USE BY</span>, or{' '}
            <span className="font-semibold">BEST BEFORE / BB</span> in Indian
            date formats (DD/MM/YYYY, DD MMM YYYY, MM/YY).
          </p>

          {/* Live Video Snapshot Mode */}
          {isLiveCameraOpen && (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-xl bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="max-h-60 w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-6 top-1/2 h-14 -translate-y-1/2 rounded-lg border-2 border-dashed border-sky-400/90" />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCaptureVideoFrame}
                  className="flex-1 rounded-xl bg-sky-600 py-2 text-xs font-bold text-white hover:bg-sky-700"
                >
                  Capture & Read Date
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

          {/* Action Buttons */}
          {!isLiveCameraOpen && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Snap / Upload Photo</span>
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleStartLiveCamera()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-100 disabled:opacity-60"
              >
                <Video className="h-4 w-4 text-sky-600" />
                <span>Live Snapshot</span>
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

          {/* Preview Image */}
          {previewUrl && !isLiveCameraOpen && (
            <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
              <img
                src={previewUrl}
                alt="Captured expiry stamp"
                className="max-h-44 w-full object-contain"
              />
            </div>
          )}

          {/* Processing Progress */}
          {isProcessing && (
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-900">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              <span>Reading expiry date with Tesseract OCR ({progressPct}%)...</span>
            </div>
          )}

          {/* OCR Raw Text Preview */}
          {ocrTextPreview && !isProcessing && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-[11px] text-stone-600">
              <div className="mb-1 flex items-center gap-1 font-semibold text-stone-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Detected OCR Text:</span>
              </div>
              <p className="line-clamp-3 font-mono text-[10px]">
                {ocrTextPreview}
              </p>
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
