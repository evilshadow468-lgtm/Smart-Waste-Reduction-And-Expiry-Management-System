import { Barcode, Crosshair, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react'

interface CameraBarcodeScannerProps {
  onScanSuccess: (barcode: string) => void
  onClose: () => void
}

interface FocusReticle {
  xPx: number
  yPx: number
  status: 'focusing' | 'locked' | 'unsupported'
}

interface BarcodeDetectorLike {
  detect: (
    source: ImageBitmapSource,
  ) => Promise<Array<{ rawValue?: string }>>
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike
}

export function CameraBarcodeScanner({
  onScanSuccess,
  onClose,
}: CameraBarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanFrameRef = useRef<number | null>(null)
  const detectedRef = useRef(false)

  const [error, setError] = useState<string | null>(null)
  const [statusText, setStatusText] = useState(
    'Tap the barcode to focus and hold steady inside the frame.',
  )
  const [manualCode, setManualCode] = useState('')
  const [reticle, setReticle] = useState<FocusReticle | null>(null)

  const stopScanner = useCallback(() => {
    if (scanFrameRef.current !== null) {
      cancelAnimationFrame(scanFrameRef.current)
      scanFrameRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  const finishWithCode = useCallback(
    (code: string) => {
      const cleaned = code.trim()
      if (!cleaned || detectedRef.current) return
      detectedRef.current = true
      stopScanner()
      onScanSuccess(cleaned)
    },
    [onScanSuccess, stopScanner],
  )

  const startScanner = useCallback(async () => {
    setError(null)
    detectedRef.current = false
    stopScanner()

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is not supported in this browser. Enter barcode below.')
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

      const video = videoRef.current
      if (!video) return
      video.srcObject = stream
      await video.play().catch(() => {})

      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: BarcodeDetectorConstructorLike
        }
      ).BarcodeDetector

      if (!DetectorCtor) {
        setStatusText(
          'Tap to focus on the barcode, or enter/paste the barcode number below.',
        )
        return
      }

      const detector = new DetectorCtor({
        formats: [
          'ean_13',
          'ean_8',
          'upc_a',
          'upc_e',
          'code_128',
          'code_39',
          'itf',
        ],
      })

      const tick = async () => {
        if (detectedRef.current || !videoRef.current) return
        if (videoRef.current.readyState >= 2) {
          try {
            const barcodes = await detector.detect(videoRef.current)
            const hit = barcodes.find((b) => Boolean(b.rawValue?.trim()))
            if (hit?.rawValue) {
              finishWithCode(hit.rawValue)
              return
            }
          } catch {
            // Keep scanning on transient frame errors
          }
        }
        scanFrameRef.current = requestAnimationFrame(() => {
          void tick()
        })
      }

      scanFrameRef.current = requestAnimationFrame(() => {
        void tick()
      })
    } catch {
      setError(
        'Could not access rear camera. Check camera permissions or enter barcode below.',
      )
    }
  }, [finishWithCode, stopScanner])

  useEffect(() => {
    void startScanner()
    return () => {
      stopScanner()
    }
  }, [startScanner, stopScanner])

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
        setStatusText('Focus adjusted to tapped barcode.')
      } else {
        setReticle({ xPx, yPx, status: 'unsupported' })
        setStatusText(
          'Browser manages focus automatically; hold ~10–15 cm away from barcode.',
        )
      }
    } catch {
      setReticle({ xPx, yPx, status: 'unsupported' })
    }

    window.setTimeout(() => {
      setReticle(null)
    }, 1200)
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Barcode className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-stone-900">
              Scan Barcode (Camera)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopScanner()
              onClose()
            }}
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
            aria-label="Close barcode scanner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-950">
          {error ? (
            <div className="flex h-52 items-center justify-center p-4 text-center text-xs text-rose-200">
              {error}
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
                Tap barcode to focus
              </div>
            </div>
          )}
        </div>

        <p className="text-xs font-medium text-stone-600">{statusText}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            finishWithCode(manualCode)
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            inputMode="numeric"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Or enter barcode manually (e.g., 8901725111014)"
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 outline-none focus:border-emerald-500 focus:bg-white"
          />
          <button
            type="submit"
            disabled={!manualCode.trim()}
            className="shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Use
          </button>
        </form>
      </div>
    </div>
  )
}