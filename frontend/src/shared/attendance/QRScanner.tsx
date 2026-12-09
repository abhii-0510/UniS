import { useState, useEffect, useRef } from 'react'
import QrScanner from 'qr-scanner'
import {
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  Send,
  RefreshCw,
  Loader2,
} from 'lucide-react'
import { PrimaryButton, SecondaryButton } from '../ui/Buttons'

export interface QRScannerProps {
  onScan: (decodedText: string) => void
  isVerifying?: boolean
  error?: string | null
  verified?: boolean
  autoOpenManual?: boolean
}

export function QRScanner({
  onScan,
  isVerifying = false,
  error,
  verified = false,
  autoOpenManual = false,
}: QRScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const scannerRef = useRef<QrScanner | null>(null)
  const lastDecodedRef = useRef<{ data: string; at: number }>({ data: '', at: 0 })

  const [cameraActive, setCameraActive] = useState(false)
  const [isStartingCamera, setIsStartingCamera] = useState(false)
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([])
  const [selectedCameraId, setSelectedCameraId] = useState<string>('')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [manualInput, setManualInput] = useState('')
  const [showManual, setShowManual] = useState(autoOpenManual)

  const stopCamera = () => {
    if (scannerRef.current) {
      try {
        scannerRef.current.stop()
        scannerRef.current.destroy()
      } catch {}
      scannerRef.current = null
    }
    const videoEl = videoRef.current
    if (videoEl) {
      try {
        if (videoEl.srcObject instanceof MediaStream) {
          for (const track of videoEl.srcObject.getTracks()) {
            track.stop()
          }
        }
        videoEl.srcObject = null
      } catch {}
    }
    setCameraActive(false)
    setIsStartingCamera(false)
  }

  useEffect(() => {
    return () => stopCamera()
  }, [])

  const emitDecoded = (decodedText: string) => {
    const clean = decodedText.trim()
    if (!clean) return
    const now = Date.now()
    if (lastDecodedRef.current.data === clean && now - lastDecodedRef.current.at < 2500) {
      return
    }
    lastDecodedRef.current = { data: clean, at: now }
    onScan(clean)
  }

  const startCamera = async (overrideCameraId?: string) => {
    setCameraError(null)
    const videoEl = videoRef.current
    if (!videoEl) return

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setCameraError(
        'Live camera requires HTTPS (run start-mobile.bat -> https://<ip>:5173) or localhost. Or paste the QR payload below.'
      )
      setShowManual(true)
      return
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API unavailable in this browser. Paste the Faculty QR payload below.')
      setShowManual(true)
      return
    }

    stopCamera()
    setIsStartingCamera(true)

    try {
      // Ensure <video> stays laid out with real dimensions before QrScanner inspects it;
      // qr-scanner forces opacity:0 / width:0 / height:0 if display === 'none' on init.
      videoEl.style.display = 'block'
      videoEl.style.opacity = '1'
      videoEl.style.width = '100%'
      videoEl.style.height = '100%'
      videoEl.setAttribute('playsinline', 'true')
      videoEl.muted = true

      const preferred = overrideCameraId || selectedCameraId || 'environment'
      const scanner = new QrScanner(
        videoEl,
        (result) => {
          if (result?.data) {
            stopCamera()
            emitDecoded(result.data)
          }
        },
        {
          preferredCamera: preferred,
          highlightScanRegion: true,
          highlightCodeOutline: true,
          maxScansPerSecond: 10,
        }
      )
      scannerRef.current = scanner

      await scanner.start()

      // Verify stream attached cleanly and ensure video playback started on mobile WebKit/Chromium
      const stream = videoEl.srcObject instanceof MediaStream ? videoEl.srcObject : null
      const liveTrack = stream?.getVideoTracks()?.[0]
      if (!liveTrack || liveTrack.readyState !== 'live') {
        throw new Error('Camera opened without a live video stream. Please tap Open Camera again or switch camera.')
      }
      if (videoEl.paused) {
        await videoEl.play().catch(() => {})
      }

      setCameraActive(true)
      setIsStartingCamera(false)

      // Enumerate cameras ONLY after start() succeeds so we never open a competing temporary stream
      const available = await QrScanner.listCameras(false).catch(() => [])
      setCameras(available)
      if (available.length > 0) {
        const activeLabel = liveTrack.label
        const matched =
          (overrideCameraId && available.find((c) => c.id === overrideCameraId)) ||
          (activeLabel && available.find((c) => c.label === activeLabel)) ||
          available.find((c) => /back|rear|environment/i.test(c.label)) ||
          available[0]
        if (matched) setSelectedCameraId(matched.id)
      }
    } catch (err: any) {
      stopCamera()
      const errText = String(err?.message || err || '')
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access in your browser settings or paste the QR payload below.'
          : err?.name === 'NotFoundError' || /camera not found/i.test(errText)
          ? 'No accessible camera found on this device. Paste the QR payload below.'
          : err?.name === 'NotReadableError'
          ? 'Camera is busy in another app. Close other camera apps and tap Open Camera again.'
          : errText || 'Unable to start camera scanner.'
      setCameraError(msg)
      setShowManual(true)
    }
  }

  const handleCameraSwitch = async (newCamId: string) => {
    setSelectedCameraId(newCamId)
    if (scannerRef.current && cameraActive) {
      try {
        await scannerRef.current.setCamera(newCamId)
      } catch {
        await startCamera(newCamId)
      }
    }
  }

  if (verified) {
    return (
      <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-xs text-emerald-800">
        <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
        <div>
          <div className="font-bold">Dynamic QR Verified</div>
          <div className="text-[11px]">Single-use verification pass issued by server.</div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden bg-slate-900 border border-slate-700">
        {/* Always keep <video> laid out (never display:none) so qr-scanner never collapses it to 0x0 / opacity:0 */}
        <video
          ref={videoRef}
          className="block w-full h-full object-cover"
          autoPlay
          playsInline
          muted
        />

        {!cameraActive && (
          <div className="absolute inset-0 z-10 bg-slate-900/95 flex flex-col items-center justify-center text-center p-4 text-slate-300 space-y-2.5">
            {isStartingCamera ? (
              <Loader2 className="w-8 h-8 mx-auto text-violet-400 animate-spin" />
            ) : cameraError ? (
              <CameraOff className="w-8 h-8 mx-auto text-amber-400" />
            ) : (
              <Camera className="w-8 h-8 mx-auto text-violet-400" />
            )}
            <p className="text-xs max-w-xs mx-auto leading-relaxed">
              {isStartingCamera
                ? 'Starting live camera preview...'
                : cameraError || 'Point your camera at the Faculty QR code to check in automatically.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <PrimaryButton
                type="button"
                size="sm"
                variant="violet"
                onClick={() => startCamera()}
                disabled={isVerifying || isStartingCamera}
                icon={<Camera className="w-3.5 h-3.5" />}
              >
                {isStartingCamera ? 'Opening Camera...' : 'Open Camera'}
              </PrimaryButton>
            </div>
          </div>
        )}

        {cameraActive && (
          <div className="absolute bottom-2 right-2 left-2 z-10 flex items-center justify-between gap-2 px-2">
            {cameras.length > 1 ? (
              <select
                value={selectedCameraId}
                onChange={(e) => handleCameraSwitch(e.target.value)}
                aria-label="Switch Camera"
                className="px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold border border-white/20 max-w-[180px]"
              >
                {cameras.map((cam, idx) => (
                  <option key={cam.id} value={cam.id}>
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-emerald-600/85 text-white text-[10px] font-bold flex items-center gap-1">
                <RefreshCw className="w-3 h-3 animate-spin" /> Scanning...
              </span>
            )}
            <button
              type="button"
              onClick={stopCamera}
              className="px-3 py-1 rounded-full bg-black/75 hover:bg-black text-white text-[11px] font-semibold cursor-pointer"
            >
              Stop Camera
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {error}
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={() => setShowManual(!showManual)}
          className="text-[11px] font-semibold text-violet-700 hover:underline flex items-center gap-1 cursor-pointer"
        >
          <QrCode className="w-3.5 h-3.5" />
          {showManual ? 'Hide manual QR token / payload entry' : 'Or paste Faculty QR token / payload directly'}
        </button>

        {showManual && (
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && manualInput.trim() && !isVerifying) {
                  e.preventDefault()
                  emitDecoded(manualInput.trim())
                }
              }}
              placeholder="Paste copied Faculty QR payload or token..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
            />
            <SecondaryButton
              type="button"
              size="sm"
              disabled={!manualInput.trim() || isVerifying}
              isLoading={isVerifying}
              onClick={() => emitDecoded(manualInput.trim())}
              icon={<Send className="w-3.5 h-3.5" />}
            >
              Verify QR
            </SecondaryButton>
          </div>
        )}
      </div>
    </div>
  )
}
