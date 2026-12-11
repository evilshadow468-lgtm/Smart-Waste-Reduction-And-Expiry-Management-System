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
  confidence: number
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
    return num >= 70 ? 1900 + num : 2000 + num
  }
  return num
}

function buildValidIsoDate(
  year: number,
  monthIndex: number,
  day: number,
): string | null {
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

function cleanOcrNumericConfusions(text: string): string {
  return text
    .toUpperCase()
    .replace(/[|]/g, '/')
    .replace(/(?<=\d)[O](?=\d)/g, '0')
    .replace(/(?<=\d)[IL](?=\d)/g, '1')
    .replace(/(?<=\d)[S](?=\d)/g, '5')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseIndianExpiryDate(
  text: string,
): { expiryDate: string; rawMatch: string; batchCode?: string } | null {
  const normalized = cleanOcrNumericConfusions(text)
  if (!normalized) return null

  const batchMatch = normalized.match(
    /(?:BATCH(?:\s*NO)?|B\.?\s*N\.?|LOT)\s*[:.\-#]?\s*([A-Z0-9-]{3,14})/i,
  )
  const batchCode = batchMatch?.[1]?.toUpperCase()

  const tryExtractFromSegment = (
    segment: string,
  ): { expiryDate: string; rawMatch: string } | null => {
    // 1. YYYY-MM-DD or YYYY/MM/DD
    const ymdMatches = Array.from(
      segment.matchAll(/\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/g),
    )
    for (const match of ymdMatches) {
      const iso = buildValidIsoDate(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
      )
      if (iso) return { expiryDate: iso, rawMatch: match[0] }
    }

    // 2. DD/MM/YYYY or DD-MM-YY
    const dmyMatches = Array.from(
      segment.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g),
    )
    for (const match of dmyMatches) {
      const iso = buildValidIsoDate(
        normalizeYear(match[3]),
        Number(match[2]) - 1,
        Number(match[1]),
      )
      if (iso) return { expiryDate: iso, rawMatch: match[0] }
    }

    // 3. DD-MMM-YYYY or DD MMM YY
    const namedDayMonth = Array.from(
      segment.matchAll(
        /\b(\d{1,2})[\s./-]+(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*[\s./-]+(\d{2,4})\b/gi,
      ),
    )
    for (const match of namedDayMonth) {
      const month = MONTH_MAP[match[2].toLowerCase()]
      if (month !== undefined) {
        const iso = buildValidIsoDate(
          normalizeYear(match[3]),
          month,
          Number(match[1]),
        )
        if (iso) return { expiryDate: iso, rawMatch: match[0] }
      }
    }

    // 4. MMM YYYY or MMM-YY
    const namedMonthYear = Array.from(
      segment.matchAll(
        /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*[\s,./-]+(\d{2,4})\b/gi,
      ),
    )
    for (const match of namedMonthYear) {
      const month = MONTH_MAP[match[1].toLowerCase()]
      if (month !== undefined) {
        const iso = lastDayOfMonthIso(normalizeYear(match[2]), month)
        if (iso) return { expiryDate: iso, rawMatch: match[0] }
      }
    }

    // 5. MM/YYYY or MM/YY
    const monthYearMatches = Array.from(
      segment.matchAll(/\b(0?[1-9]|1[0-2])[./-](\d{2,4})\b/g),
    )
    for (const match of monthYearMatches) {
      const month = Number(match[1]) - 1
      const year = normalizeYear(match[2])
      const iso = lastDayOfMonthIso(year, month)
      if (iso) return { expiryDate: iso, rawMatch: match[0] }
    }

    return null
  }

  // Prioritize dates near EXP / EXPIRY / BEST BEFORE / BB / USE BY
  const keywordRegex =
    /(?:EXP(?:IRY)?(?:\s*DATE)?|USE\s*BY|BEST\s*BEFORE|B\.?\s*B\.?)[^A-Z0-9]{0,6}([^;\n]{4,38})/gi
  const keywordMatches = Array.from(normalized.matchAll(keywordRegex))
  for (const kwMatch of keywordMatches) {
    const parsed = tryExtractFromSegment(kwMatch[1])
    if (parsed) {
      return { ...parsed, batchCode }
    }
  }

  // Fallback excluding PKD/MFG if another date exists
  const withoutMfg = normalized.replace(
    /(?:PKD|MFD|MFG)(?:\s*DATE)?[^A-Z0-9]{0,6}\d{1,2}[./-][A-Z0-9]{1,4}[./-]\d{2,4}/gi,
    ' ',
  )
  const fallbackParsed =
    tryExtractFromSegment(withoutMfg) ?? tryExtractFromSegment(normalized)

  if (!fallbackParsed) return null
  return { ...fallbackParsed, batchCode }
}

/**
 * Preprocess a cropped or full image onto an offscreen canvas:
 * - Upscale 2x (clamped for OCR clarity & speed)
 * - Convert to grayscale and stretch/boost contrast for faint packaging stamps
 */
function preprocessCanvasForOcr(
  source: HTMLVideoElement | HTMLImageElement,
  cropRect?: { sx: number; sy: number; sw: number; sh: number },
): HTMLCanvasElement {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.naturalHeight

  const sx = cropRect ? Math.max(0, Math.round(cropRect.sx)) : 0
  const sy = cropRect ? Math.max(0, Math.round(cropRect.sy)) : 0
  const sw = cropRect
    ? Math.max(1, Math.min(srcWidth - sx, Math.round(cropRect.sw)))
    : Math.max(1, srcWidth)
  const sh = cropRect
    ? Math.max(1, Math.min(srcHeight - sy, Math.round(cropRect.sh)))
    : Math.max(1, srcHeight)

  const targetWidth = Math.min(1800, Math.max(720, sw * 2))
  const scale = targetWidth / sw
  const targetHeight = Math.max(180, Math.round(sh * scale))

  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight)

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight)
  const data = imageData.data

  // Convert to grayscale and find dynamic min/max luminance for contrast stretch
  let minLum = 255
  let maxLum = 0
  const lumBuffer = new Uint8ClampedArray(targetWidth * targetHeight)
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const lum = Math.round(
      0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2],
    )
    lumBuffer[p] = lum
    if (lum < minLum) minLum = lum
    if (lum > maxLum) maxLum = lum
  }

  const range = Math.max(20, maxLum - minLum)
  const contrastFactor = 1.65

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const stretched = ((lumBuffer[p] - minLum) / range) * 255
    const contrasted = Math.min(
      255,
      Math.max(0, (stretched - 128) * contrastFactor + 128),
    )
    // Soft crisp threshold to sharpen dot-matrix / faint ink stamps
    const finalVal =
      contrasted > 175 ? 255 : contrasted < 82 ? 0 : Math.round(contrasted)
    data[i] = finalVal
    data[i + 1] = finalVal
    data[i + 2] = finalVal
  }

  ctx.putImageData(imageData, 0, 0)
  return canvas
}

function loadFileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err)
    }
    img.src = url
  })
}

export function CameraExpiryOcr({
  onExpiryDetected,
  onClose,
}: CameraExpiryOcrProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const guideBoxRef = useRef<HTMLDivElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progressPct, setProgressPct] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [ocrTextPreview, setOcrTextPreview] = useState<string | null>(null)
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null)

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

  const runOcrOnCanvas = async (canvas: HTMLCanvasElement) => {
    setErrorMsg(null)
    setOcrTextPreview(null)
    setOcrConfidence(null)
    setIsProcessing(true)
    setProgressPct(10)

    const processedUrl = canvas.toDataURL('image/png')
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev)
      return processedUrl
    })

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null
    try {
      worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setProgressPct(Math.max(15, Math.round(m.progress * 100)))
          }
        },
      })

      await worker.setParameters({
        tessedit_char_whitelist:
          '0123456789/.-: ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
      })

      const { data } = await worker.recognize(canvas)
      const text = (data.text || '').trim()
      const confidence = Math.round(data.confidence || 0)

      setOcrTextPreview(text || '(No readable text detected)')
      setOcrConfidence(confidence)

      const parsed = parseIndianExpiryDate(text)
      if (!parsed) {
        setErrorMsg(
          'Could not find an EXP / USE BY / BEST BEFORE date in the highlighted region. Align the date inside the guide box with good lighting and retry.',
        )
        return
      }

      onExpiryDetected({
        expiryDate: parsed.expiryDate,
        rawMatch: parsed.rawMatch,
        batchCode: parsed.batchCode,
        rawText: text,
        confidence,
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

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      const img = await loadFileToImage(file)
      const enhancedCanvas = preprocessCanvasForOcr(img)
      await runOcrOnCanvas(enhancedCanvas)
    } catch {
      setErrorMsg('Failed to read the selected image file.')
    }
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
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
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

    // Compute crop rectangle matching the focused rectangular guide box overlay
    let cropRect: { sx: number; sy: number; sw: number; sh: number } | undefined
    const guideEl = guideBoxRef.current
    if (guideEl) {
      const videoRect = video.getBoundingClientRect()
      const guideRect = guideEl.getBoundingClientRect()

      if (videoRect.width > 0 && videoRect.height > 0) {
        const relLeft = Math.max(0, (guideRect.left - videoRect.left) / videoRect.width)
        const relTop = Math.max(0, (guideRect.top - videoRect.top) / videoRect.height)
        const relWidth = Math.min(1 - relLeft, guideRect.width / videoRect.width)
        const relHeight = Math.min(1 - relTop, guideRect.height / videoRect.height)

        cropRect = {
          sx: relLeft * video.videoWidth,
          sy: relTop * video.videoHeight,
          sw: relWidth * video.videoWidth,
          sh: relHeight * video.videoHeight,
        }
      }
    }

    const enhancedCanvas = preprocessCanvasForOcr(video, cropRect)
    stopVideoStream()
    void runOcrOnCanvas(enhancedCanvas)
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
            Align <span className="font-semibold">EXP</span>,{' '}
            <span className="font-semibold">USE BY</span>, or{' '}
            <span className="font-semibold">BEST BEFORE / BB</span> inside the
            guide box. Frames are cropped, upscaled 2×, grayscaled, and contrast-boosted
            for glossy packets.
          </p>

          {/* Live Video Snapshot Mode with Focused Guide Box */}
          {isLiveCameraOpen && (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-xl bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="max-h-64 w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
                  <div
                    ref={guideBoxRef}
                    className="relative h-16 w-4/5 rounded-lg border-2 border-sky-400 bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]"
                  >
                    <span className="absolute -top-5 left-1 rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Align EXP / BB / USE BY here
                    </span>
                  </div>
                </div>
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
                onClick={() => void handleStartLiveCamera()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                <Video className="h-4 w-4" />
                <span>Live Guide Box</span>
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-100 disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4 text-sky-600" />
                <span>Snap / Upload Photo</span>
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          {/* Preprocessed Crop Preview */}
          {previewUrl && !isLiveCameraOpen && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                Enhanced Grayscale OCR Input (2× Upscaled)
              </p>
              <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-100">
                <img
                  src={previewUrl}
                  alt="Preprocessed expiry stamp"
                  className="max-h-36 w-full object-contain"
                />
              </div>
            </div>
          )}

          {/* Processing Progress */}
          {isProcessing && (
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-900">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              <span>
                Reading expiry date with Tesseract OCR ({progressPct}%)...
              </span>
            </div>
          )}

          {/* OCR Raw Text & Confidence Preview */}
          {ocrTextPreview && !isProcessing && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-[11px] text-stone-600">
              <div className="mb-1 flex items-center justify-between gap-2 font-semibold text-stone-700">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Detected OCR Text
                </span>
                {ocrConfidence !== null && (
                  <span className="rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-stone-800">
                    Confidence: {ocrConfidence}%
                  </span>
                )}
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
