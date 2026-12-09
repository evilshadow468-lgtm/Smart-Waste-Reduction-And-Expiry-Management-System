import {
  Html5Qrcode,
  Html5QrcodeSupportedFormats,
  type CameraDevice,
} from 'html5-qrcode'
import { AlertTriangle, Camera, RefreshCw, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

interface CameraBarcodeScannerProps {
  onScanSuccess: (barcode: string) => void
  onClose: () => void
}

const SUPPORTED_BARCODE_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
]

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1040, ctx.currentTime)
    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.15)
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined)
    }, 250)
  } catch {
    // Ignore audio errors when autoplay/audio context is blocked
  }
}

function classifyCameraError(err: unknown): string {
  const isInsecureContext =
    typeof window !== 'undefined' &&
    !window.isSecureContext &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'

  if (isInsecureContext) {
    return 'Camera access requires a secure HTTPS connection (or localhost). If testing on a phone over local Wi-Fi, open the app via an HTTPS tunnel or localhost.'
  }

  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const lower = message.toLowerCase()

  if (
    lower.includes('permission') ||
    lower.includes('notallowed') ||
    lower.includes('denied')
  ) {
    return 'Camera permission was denied. Please allow camera access in your browser address bar or site settings and try again.'
  }

  if (lower.includes('notfound') || lower.includes('no camera')) {
    return 'No camera was detected on this device. You can switch to manual barcode entry or use an image upload instead.'
  }

  return (
    message ||
    'Unable to start the camera. Check that no other app is using the camera and try again.'
  )
}

export function CameraBarcodeScanner({
  onScanSuccess,
  onClose,
}: CameraBarcodeScannerProps) {
  const readerElementId = `barcode-reader-${useId().replace(/:/g, '')}`
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const hasHandledScanRef = useRef(false)
  const onScanSuccessRef = useRef(onScanSuccess)

  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess
  }, [onScanSuccess])

  const [cameras, setCameras] = useState<CameraDevice[]>([])
  const [selectedCameraIndex, setSelectedCameraIndex] = useState<number>(-1)
  const [useEnvironmentConstraint, setUseEnvironmentConstraint] = useState(true)
  const [isStarting, setIsStarting] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [scanFlash, setScanFlash] = useState(false)

  const stopAndClearScanner = useCallback(async () => {
    const scanner = scannerRef.current
    scannerRef.current = null
    if (!scanner) return

    try {
      if (scanner.isScanning) {
        await scanner.stop()
      }
    } catch {
      // Ignore stop errors if stream was already halted
    }

    try {
      scanner.clear()
    } catch {
      // Ignore clear errors if DOM element was already removed
    }
  }, [])

  const handleClose = useCallback(async () => {
    await stopAndClearScanner()
    onClose()
  }, [onClose, stopAndClearScanner])

  useEffect(() => {
    let cancelled = false
    hasHandledScanRef.current = false

    const startScanner = async () => {
      setIsStarting(true)
      setErrorMsg(null)

      if (
        !window.isSecureContext &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
      ) {
        setIsStarting(false)
        setErrorMsg(classifyCameraError(new Error('Insecure context')))
        return
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setIsStarting(false)
        setErrorMsg(
          'This browser does not support camera streaming (navigator.mediaDevices unavailable). Ensure HTTPS is enabled.',
        )
        return
      }

      await stopAndClearScanner()
      if (cancelled) return

      const scanner = new Html5Qrcode(readerElementId, {
        formatsToSupport: SUPPORTED_BARCODE_FORMATS,
        verbose: false,
      })
      scannerRef.current = scanner

      const scanConfig = {
        fps: 12,
        qrbox: { width: 250, height: 140 },
        aspectRatio: 1.333,
      }

      const handleDecoded = (decodedText: string) => {
        if (hasHandledScanRef.current || cancelled) return
        hasHandledScanRef.current = true
        setScanFlash(true)
        playBeep()

        void stopAndClearScanner().finally(() => {
          window.setTimeout(() => {
            if (!cancelled) {
              onScanSuccessRef.current(decodedText.trim())
            }
          }, 180)
        })
      }

      try {
        // Discover available cameras for switching
        let discoveredCameras: CameraDevice[] = []
        try {
          discoveredCameras = await Html5Qrcode.getCameras()
          if (!cancelled) {
            setCameras(discoveredCameras)
          }
        } catch {
          // Proceed with facingMode constraint if enumeration fails pre-permission
        }

        if (cancelled) {
          await stopAndClearScanner()
          return
        }

        const chosenDevice =
          selectedCameraIndex >= 0 && discoveredCameras[selectedCameraIndex]
            ? discoveredCameras[selectedCameraIndex].id
            : null

        if (chosenDevice) {
          await scanner.start(
            chosenDevice,
            scanConfig,
            handleDecoded,
            () => undefined,
          )
        } else {
          // Prefer rear camera ("environment"), fall back to default webcam if unavailable
          try {
            await scanner.start(
              {
                facingMode: useEnvironmentConstraint
                  ? { ideal: 'environment' }
                  : 'user',
              },
              scanConfig,
              handleDecoded,
              () => undefined,
            )
          } catch (primaryErr) {
            if (discoveredCameras.length > 0 && !cancelled) {
              await scanner.start(
                discoveredCameras[0].id,
                scanConfig,
                handleDecoded,
                () => undefined,
              )
            } else {
              throw primaryErr
            }
          }
        }

        if (!cancelled) {
          setIsStarting(false)
        } else {
          await stopAndClearScanner()
        }
      } catch (err) {
        await stopAndClearScanner()
        if (!cancelled) {
          setIsStarting(false)
          setErrorMsg(classifyCameraError(err))
        }
      }
    }

    void startScanner()

    return () => {
      cancelled = true
      void stopAndClearScanner()
    }
  }, [
    readerElementId,
    selectedCameraIndex,
    stopAndClearScanner,
    useEnvironmentConstraint,
  ])

  const handleSwitchCamera = () => {
    if (cameras.length > 1) {
      setSelectedCameraIndex((prev) =>
        prev < 0 ? 1 : (prev + 1) % cameras.length,
      )
    } else {
      setSelectedCameraIndex(-1)
      setUseEnvironmentConstraint((prev) => !prev)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Barcode Camera Scanner"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-stone-800 bg-stone-900 text-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-emerald-400" />
            <span className="text-sm font-bold">Scan Product Barcode</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSwitchCamera}
              title="Switch camera"
              className="inline-flex items-center gap-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-xs font-semibold text-stone-200 hover:bg-stone-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Switch</span>
            </button>
            <button
              type="button"
              onClick={() => void handleClose()}
              aria-label="Close scanner"
              className="rounded-lg bg-stone-800 p-1.5 text-stone-300 hover:bg-stone-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Camera Viewport */}
        <div className="relative bg-black">
          <div id={readerElementId} className="min-h-[260px] w-full" />

          {/* Aim Viewfinder Overlay */}
          {!errorMsg && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-36 w-64 rounded-xl border border-white/25 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                <span className="absolute -top-0.5 -left-0.5 h-5 w-5 rounded-tl-lg border-t-3 border-l-3 border-emerald-400" />
                <span className="absolute -top-0.5 -right-0.5 h-5 w-5 rounded-tr-lg border-t-3 border-r-3 border-emerald-400" />
                <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-3 border-l-3 border-emerald-400" />
                <span className="absolute -right-0.5 -bottom-0.5 h-5 w-5 rounded-br-lg border-r-3 border-b-3 border-emerald-400" />
                <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-emerald-400/80 shadow-[0_0_8px_#34d399]" />
              </div>
            </div>
          )}

          {/* Visual Flash on Successful Scan */}
          {scanFlash && (
            <div className="pointer-events-none absolute inset-0 bg-emerald-400/50 transition-opacity" />
          )}

          {/* Starting Indicator */}
          {isStarting && !errorMsg && (
            <div className="absolute inset-0 flex items-center justify-center bg-stone-950/70">
              <p className="text-xs font-medium text-stone-200">
                Starting camera...
              </p>
            </div>
          )}
        </div>

        {/* Footer / Error */}
        <div className="px-4 py-3">
          {errorMsg ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div className="space-y-2">
                <p>{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => void handleClose()}
                  className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  Close & Enter Manually
                </button>
              </div>
            </div>
          ) : (
            <p className="text-center text-[11px] text-stone-400">
              Align EAN-13, EAN-8, UPC, or Code-128 barcode inside the frame.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
