import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";

interface CameraBarcodeScannerProps {
  onScanSuccess: (barcode: string) => void;
  onClose: () => void;
  elementId?: string;
}

export function CameraBarcodeScanner({
  onScanSuccess,
  onClose,
  elementId = "barcode-reader-box",
}: CameraBarcodeScannerProps) {
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState<boolean>(true);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const detectedRef = useRef<boolean>(false);
  const onScanSuccessRef = useRef(onScanSuccess);

  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
  }, [onScanSuccess]);

  const enqueue = (task: () => Promise<void>) => {
    const next = queueRef.current.then(task, task);
    queueRef.current = next.catch(() => {});
    return next;
  };

  useEffect(() => {
    let active = true;
    detectedRef.current = false;
    setErrorMessage(null);
    setIsStarting(true);

    const scanner = new Html5Qrcode(elementId, { verbose: false });
    scannerRef.current = scanner;

    enqueue(async () => {
      if (!active) return;
      try {
        await scanner.start(
          { facingMode },
          {
            fps: 10,
            qrbox: { width: 260, height: 140 },
          },
          (decodedText) => {
            if (!active || detectedRef.current) return;
            const cleaned = decodedText.trim();
            if (cleaned) {
              detectedRef.current = true;
              onScanSuccessRef.current(cleaned);
            }
          },
          () => {}
        );
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : "Unable to start camera. Check browser camera permissions."
          );
        }
      } finally {
        if (active) {
          setIsStarting(false);
        }
      }
    });

    return () => {
      active = false;
      void enqueue(async () => {
        try {
          if (scanner.isScanning) {
            await scanner.stop();
          }
        } catch {
          // Ignore stop errors if already stopped or not started
        }
        try {
          await scanner.clear();
        } catch {
          // Ignore clear errors during unmount
        }
        if (scannerRef.current === scanner) {
          scannerRef.current = null;
        }
      });
    };
  }, [elementId, facingMode]);

  const handleSwitchCamera = () => {
    if (isStarting) return;
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  const handleClose = () => {
    void enqueue(async () => {
      const scanner = scannerRef.current;
      if (scanner) {
        try {
          if (scanner.isScanning) {
            await scanner.stop();
          }
        } catch {
          // Ignore
        }
        try {
          await scanner.clear();
        } catch {
          // Ignore
        }
      }
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-4 text-slate-900 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Scan Product Barcode</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSwitchCamera}
              disabled={isStarting}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium hover:bg-slate-100 disabled:opacity-50"
            >
              Switch
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </div>

        <div
          id={elementId}
          className="min-h-[240px] w-full overflow-hidden rounded-xl bg-black"
        />

        {isStarting && !errorMessage && (
          <p className="mt-2 text-xs text-slate-500">Starting camera...</p>
        )}

        {errorMessage && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <p className="font-medium">{errorMessage}</p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-2 rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700"
            >
              Close &amp; Enter Manually
            </button>
          </div>
        )}
      </div>
    </div>
  );
}