import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Camera,
  CheckCircle2,
  Lock,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { PrimaryButton, SecondaryButton } from '../ui/Buttons'
import { attendanceApi } from '../../services/api'
import { useAuth } from '../../modules/auth/AuthContext'

export interface FaceVerifyResult {
  facePassToken: string
  confidenceScore: number
  autoEnrolled?: boolean
}

interface FaceVerificationCardProps {
  sessionId?: string
  required?: boolean
  verifiedResult: FaceVerifyResult | null
  onVerified: (result: FaceVerifyResult) => void
  onReset?: () => void
}

interface ExtractedFace {
  descriptor: number[]
  livenessPassed: boolean
  faceDetected: boolean
  snapshot: string
  reason?: string
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

interface LocalFaceSync {
  descriptor: number[]
  snapshot: string
  enrolledAt: string
}

function getFaceSyncKey(uid: string) {
  return `unis_face_sync_${uid}`
}

function readLocalFaceSync(uid: string): LocalFaceSync | null {
  if (!uid) return null
  try {
    const raw = window.localStorage.getItem(getFaceSyncKey(uid))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed?.descriptor) && parsed.descriptor.length >= 16) {
      return parsed
    }
  } catch {}
  return null
}

function writeLocalFaceSync(uid: string, payload: LocalFaceSync) {
  if (!uid) return
  try {
    window.localStorage.setItem(getFaceSyncKey(uid), JSON.stringify(payload))
  } catch {}
}

function clearLocalFaceSync(uid: string) {
  if (!uid) return
  try {
    window.localStorage.removeItem(getFaceSyncKey(uid))
  } catch {}
}

function sampleFrameStats(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const frame = ctx.getImageData(0, 0, w, h)
  const data = frame.data
  let sumLum = 0
  let sumSqLum = 0
  let skinCount = 0
  const totalPixels = w * h

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    sumLum += lum
    sumSqLum += lum * lum

    // Broad RGB skin-luminance heuristic across varied lighting & skin tones
    const maxC = Math.max(r, g, b)
    const minC = Math.min(r, g, b)
    if (r > 65 && g > 35 && b > 20 && r >= g && maxC - minC > 8 && lum > 30) {
      skinCount++
    }
  }

  const meanLum = sumLum / totalPixels
  const variance = Math.max(0, sumSqLum / totalPixels - meanLum * meanLum)
  return {
    data,
    meanLum,
    stdDev: Math.sqrt(variance),
    skinRatio: skinCount / totalPixels,
  }
}

export async function analyzeFaceFromVideo(video: HTMLVideoElement): Promise<ExtractedFace> {
  const vw = video.videoWidth || 640
  const vh = video.videoHeight || 480

  const fullCanvas = document.createElement('canvas')
  fullCanvas.width = vw
  fullCanvas.height = vh
  const fullCtx = fullCanvas.getContext('2d')!
  fullCtx.drawImage(video, 0, 0, vw, vh)

  // Default centered portrait ROI (46% width x 60% height)
  let box = {
    x: Math.round(vw * 0.27),
    y: Math.round(vh * 0.18),
    w: Math.round(vw * 0.46),
    h: Math.round(vh * 0.6),
  }
  let nativeDetected = false

  // Use Chromium native FaceDetector API when supported
  const NativeFaceDetector = (window as any).FaceDetector
  if (typeof NativeFaceDetector === 'function') {
    try {
      const detector = new NativeFaceDetector({ fastMode: true, maxDetectedFaces: 2 })
      const faces = await detector.detect(fullCanvas)
      if (Array.isArray(faces) && faces.length > 0 && faces[0].boundingBox) {
        const bb = faces[0].boundingBox
        box = {
          x: clamp(Math.round(bb.x), 0, vw - 32),
          y: clamp(Math.round(bb.y), 0, vh - 32),
          w: clamp(Math.round(bb.width), 32, vw),
          h: clamp(Math.round(bb.height), 32, vh),
        }
        nativeDetected = true
      }
    } catch {
      // Fall back cleanly to ROI + pixel analysis
    }
  }

  // Wait briefly and capture second frame for subtle optical liveness delta
  await new Promise((r) => setTimeout(r, 140))

  const roiCanvas = document.createElement('canvas')
  roiCanvas.width = 64
  roiCanvas.height = 64
  const roiCtx = roiCanvas.getContext('2d')!
  roiCtx.drawImage(fullCanvas, box.x, box.y, box.w, box.h, 0, 0, 64, 64)
  const firstStats = sampleFrameStats(roiCtx, 64, 64)

  const secondCanvas = document.createElement('canvas')
  secondCanvas.width = 64
  secondCanvas.height = 64
  const secondCtx = secondCanvas.getContext('2d')!
  secondCtx.drawImage(video, box.x, box.y, box.w, box.h, 0, 0, 64, 64)
  const secondData = secondCtx.getImageData(0, 0, 64, 64).data

  let diffSum = 0
  for (let i = 0; i < firstStats.data.length; i += 4) {
    diffSum += Math.abs(firstStats.data[i] - secondData[i])
  }
  const meanFrameDiff = diffSum / (64 * 64)

  // Extract 64-dim normalized 8x8 grayscale face descriptor
  const gridCanvas = document.createElement('canvas')
  gridCanvas.width = 8
  gridCanvas.height = 8
  const gridCtx = gridCanvas.getContext('2d')!
  gridCtx.drawImage(roiCanvas, 0, 0, 8, 8)
  const gridPixels = gridCtx.getImageData(0, 0, 8, 8).data

  const rawVec: number[] = []
  let meanGrid = 0
  for (let i = 0; i < gridPixels.length; i += 4) {
    const lum = (0.299 * gridPixels[i] + 0.587 * gridPixels[i + 1] + 0.114 * gridPixels[i + 2]) / 255
    rawVec.push(lum)
    meanGrid += lum
  }
  meanGrid /= rawVec.length

  // Zero-mean center normalization improves stability across ambient brightness shifts
  const centeredVec = rawVec.map((v) => Number((v - meanGrid + 0.5).toFixed(5)))

  const snapCanvas = document.createElement('canvas')
  snapCanvas.width = 240
  snapCanvas.height = 180
  const snapCtx = snapCanvas.getContext('2d')!
  snapCtx.drawImage(video, 0, 0, 240, 180)
  const snapshot = snapCanvas.toDataURL('image/jpeg', 0.65)

  if (firstStats.meanLum < 22 || firstStats.stdDev < 10) {
    return {
      descriptor: centeredVec,
      livenessPassed: false,
      faceDetected: false,
      snapshot,
      reason: 'Camera view is too dark or covered. Improve lighting and uncover the lens.',
    }
  }

  const faceLikely = nativeDetected || (firstStats.skinRatio >= 0.12 && firstStats.stdDev >= 16)
  if (!faceLikely) {
    return {
      descriptor: centeredVec,
      livenessPassed: false,
      faceDetected: false,
      snapshot,
      reason: 'No clear face detected in the center guide. Position your face squarely inside the frame.',
    }
  }

  // Real camera feeds naturally show >= 0.25 luma jitter; only completely frozen identical images fail if < 0.01
  const livenessPassed = meanFrameDiff >= 0.01 || nativeDetected

  return {
    descriptor: centeredVec,
    livenessPassed,
    faceDetected: true,
    snapshot,
  }
}

export function FaceVerificationCard({
  sessionId,
  required = false,
  verifiedResult,
  onVerified,
  onReset,
}: FaceVerificationCardProps) {
  const { user } = useAuth()
  const uid = user?.id || user?._id || ''
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [cameraActive, setCameraActive] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [statusLoading, setStatusLoading] = useState(true)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [enrolledInfo, setEnrolledInfo] = useState<{
    enrolled: boolean
    enrolledAt?: string | null
    snapshot?: string
  }>({
    enrolled: false,
  })
  const [previewSnap, setPreviewSnap] = useState<string | null>(null)

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => {
    let active = true
    attendanceApi
      .getFaceStatus()
      .then(async (res) => {
        if (!active) return
        const localSync = readLocalFaceSync(uid)

        if (res.success && res.data?.enrolled) {
          setEnrolledInfo({
            enrolled: true,
            enrolledAt: res.data.enrolledAt,
            snapshot: res.data.snapshot || localSync?.snapshot || '',
          })
          if (res.data.snapshot || localSync?.snapshot) {
            setPreviewSnap(res.data.snapshot || localSync?.snapshot || null)
          }
          return
        }

        // Check if Admin explicitly reset this Face ID after local enrollment
        const resetMs = res.data?.adminResetAt ? new Date(res.data.adminResetAt).getTime() : 0
        const enrolledMs = localSync?.enrolledAt ? new Date(localSync.enrolledAt).getTime() : 0
        if (resetMs > 0 && resetMs >= enrolledMs) {
          clearLocalFaceSync(uid)
          return
        }

        // Re-sync locked 1-time Face ID if ephemeral backend restarted without DB persistence
        if (localSync) {
          try {
            const synced = await attendanceApi.enrollFace({
              descriptor: localSync.descriptor,
              snapshot: localSync.snapshot,
            })
            if (active && synced.success) {
              setEnrolledInfo({
                enrolled: true,
                enrolledAt: synced.data?.enrolledAt || localSync.enrolledAt,
                snapshot: localSync.snapshot,
              })
              if (localSync.snapshot) setPreviewSnap(localSync.snapshot)
            }
          } catch {
            // Keep locked visual state from local sync even if network retry races
            if (active) {
              setEnrolledInfo({
                enrolled: true,
                enrolledAt: localSync.enrolledAt,
                snapshot: localSync.snapshot,
              })
              if (localSync.snapshot) setPreviewSnap(localSync.snapshot)
            }
          }
        }
      })
      .catch(() => {
        if (!active) return
        const localSync = readLocalFaceSync(uid)
        if (localSync) {
          setEnrolledInfo({
            enrolled: true,
            enrolledAt: localSync.enrolledAt,
            snapshot: localSync.snapshot,
          })
          if (localSync.snapshot) setPreviewSnap(localSync.snapshot)
        }
      })
      .finally(() => {
        if (active) setStatusLoading(false)
      })
    return () => {
      active = false
      stopCamera()
    }
  }, [stopCamera, uid])

  const startCamera = async () => {
    setStatusError(null)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const insecure = typeof window !== 'undefined' && !window.isSecureContext
      setStatusError(
        insecure
          ? 'Camera access requires HTTPS on LAN URLs or http://localhost:5173.'
          : 'Camera API is unavailable in this browser.'
      )
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      streamRef.current = stream
      setCameraActive(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      })
    } catch (err: any) {
      setStatusError(err?.message || 'Camera permission denied. Allow camera access in your browser.')
    }
  }

  const runCaptureAction = async () => {
    if (!videoRef.current || !cameraActive) {
      await startCamera()
      return
    }
    setIsBusy(true)
    setStatusError(null)
    try {
      const analyzed = await analyzeFaceFromVideo(videoRef.current)
      setPreviewSnap(analyzed.snapshot)
      if (!analyzed.faceDetected) {
        setStatusError(analyzed.reason || 'Face alignment check failed.')
        return
      }

      const vRes = await attendanceApi.verifyFace({
        sessionId,
        descriptor: analyzed.descriptor,
        livenessPassed: analyzed.livenessPassed,
        snapshot: analyzed.snapshot,
      })
      if (vRes.success && vRes.data?.verified) {
        const enrolledAtNow = new Date().toISOString()
        if (vRes.data.autoEnrolled || !enrolledInfo.enrolled) {
          writeLocalFaceSync(uid, {
            descriptor: analyzed.descriptor,
            snapshot: analyzed.snapshot,
            enrolledAt: enrolledAtNow,
          })
        }
        setEnrolledInfo((prev) => ({
          enrolled: true,
          enrolledAt: prev.enrolledAt || enrolledAtNow,
          snapshot: prev.snapshot || analyzed.snapshot,
        }))
        onVerified({
          facePassToken: vRes.data.facePassToken,
          confidenceScore: vRes.data.confidenceScore,
          autoEnrolled: vRes.data.autoEnrolled,
        })
        stopCamera()
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Face verification failed. Please retry in good lighting.'
      setStatusError(msg)
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-600">
            <ScanFace className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
              Live Face Verification
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  required
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {required ? 'Required' : 'Biometric'}
              </span>
            </h3>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
            verifiedResult
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : enrolledInfo.enrolled
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {verifiedResult ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              Verified ({verifiedResult.confidenceScore}%)
            </>
          ) : enrolledInfo.enrolled ? (
            <>
              <Lock className="w-3.5 h-3.5" />
              Locked (1-Time ID)
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              1-Time Registration
            </>
          )}
        </span>
      </div>

      {/* Camera / Verified Preview Box */}
      <div className="relative rounded-2xl overflow-hidden bg-slate-950/95 border border-slate-800 aspect-[4/3] max-h-64 w-full flex items-center justify-center">
        {cameraActive ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
            {/* Oval Biometric Alignment Guide */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-40 h-52 rounded-full border-2 border-dashed border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.38)]" />
            </div>
            <div className="pointer-events-none absolute bottom-2.5 inset-x-0 text-center">
              <span className="px-2.5 py-1 rounded-full bg-slate-900/80 text-[10px] font-semibold text-emerald-200 border border-emerald-400/30">
                Center your face inside the oval guide
              </span>
            </div>
          </>
        ) : enrolledInfo.enrolled && !sessionId ? (
          <div className="relative w-full h-full flex items-center justify-center">
            {(enrolledInfo.snapshot || previewSnap) && (
              <img
                src={enrolledInfo.snapshot || previewSnap || ''}
                alt="Registered Face ID"
                className="w-full h-full object-cover scale-x-[-1] opacity-60"
              />
            )}
            <div className="absolute inset-0 bg-slate-950/50 flex flex-col items-center justify-center text-center px-6 text-white gap-1.5">
              <Lock className="w-8 h-8 text-emerald-300" />
              <span className="text-xs font-extrabold">
                Face ID Locked
              </span>
            </div>
          </div>
        ) : verifiedResult && previewSnap ? (
          <div className="relative w-full h-full flex items-center justify-center">
            <img src={previewSnap} alt="Verified face capture" className="w-full h-full object-cover scale-x-[-1] opacity-85" />
            <div className="absolute inset-0 bg-emerald-950/35 flex flex-col items-center justify-center text-white gap-1.5">
              <ShieldCheck className="w-9 h-9 text-emerald-300" />
              <span className="text-xs font-extrabold">
                Verified ({verifiedResult.confidenceScore}%)
              </span>
            </div>
          </div>
        ) : (
          <div className="text-center px-6 py-6 space-y-1.5 text-slate-300">
            <ScanFace className="w-9 h-9 text-sky-400 mx-auto" />
            <p className="text-xs font-semibold text-white">
              {statusLoading
                ? 'Checking Face ID...'
                : verifiedResult
                ? 'Face Verified'
                : enrolledInfo.enrolled
                ? 'Face ID Ready'
                : '1-Time Face Registration'}
            </p>
          </div>
        )}
      </div>

      {statusError && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </div>
      )}

      {!statusLoading && !(enrolledInfo.enrolled && !sessionId) && (
        <div className="flex flex-wrap items-center gap-2">
          {!cameraActive ? (
            <PrimaryButton
              type="button"
              size="sm"
              onClick={() => {
                if (verifiedResult && onReset) onReset()
                startCamera()
              }}
              icon={<Camera className="w-4 h-4" />}
            >
              {verifiedResult
                ? 'Re-verify Face'
                : enrolledInfo.enrolled
                ? 'Verify Live Face Match'
                : 'Start Face Camera (1-Time Setup)'}
            </PrimaryButton>
          ) : (
            <>
              <PrimaryButton
                type="button"
                size="sm"
                isLoading={isBusy}
                onClick={runCaptureAction}
                icon={<ScanFace className="w-4 h-4" />}
              >
                {enrolledInfo.enrolled ? 'Capture & Verify Match' : 'Register & Verify Face (1-Time)'}
              </PrimaryButton>
              <SecondaryButton type="button" size="sm" onClick={stopCamera}>
                Stop Camera
              </SecondaryButton>
            </>
          )}
        </div>
      )}
    </div>
  )
}
