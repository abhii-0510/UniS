import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Camera,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { PrimaryButton, SecondaryButton } from '../ui/Buttons'
import { attendanceApi } from '../../services/api'
import { useOptionalAuth } from '../../modules/auth/AuthContext'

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
  issue?: 'dark' | 'no_face'
}

type ScanPhase = 'warming' | 'scanning' | 'dark' | 'no_face' | 'locking' | 'verifying' | 'paused'

const REQUIRED_STEADY_ENROLL_HITS = 3
const REQUIRED_STEADY_VERIFY_HITS = 2
const MAX_AUTO_VERIFY_FAILURES = 3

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
  let ovalPixels = 0
  let ovalSkinCount = 0
  let leftEdgeCount = 0
  let rightEdgeCount = 0
  let sampledHalfCells = 0
  const totalPixels = w * h

  const lums = new Float32Array(totalPixels)

  for (let y = 0; y < h; y++) {
    const dy = (y - h / 2) / (h * 0.46)
    for (let x = 0; x < w; x++) {
      const idx = y * w + x
      const p = idx * 4
      const r = data[p]
      const g = data[p + 1]
      const b = data[p + 2]
      const lum = 0.299 * r + 0.587 * g + 0.114 * b
      lums[idx] = lum
      sumLum += lum
      sumSqLum += lum * lum

      const dx = (x - w / 2) / (w * 0.42)
      if (dx * dx + dy * dy <= 1) {
        ovalPixels++
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
        if (lum > 28 && cb >= 72 && cb <= 135 && cr >= 129 && cr <= 185 && cr - cb >= 2) {
          ovalSkinCount++
        }
      }
    }
  }

  // Evaluate facial feature gradient density across left/right halves inside the core box
  const yStart = Math.max(2, Math.round(h * 0.16))
  const yEnd = Math.min(h - 3, Math.round(h * 0.84))
  const xStart = Math.max(2, Math.round(w * 0.16))
  const xEnd = Math.min(w - 3, Math.round(w * 0.84))
  const midX = w / 2

  for (let y = yStart; y <= yEnd; y += 2) {
    for (let x = xStart; x <= xEnd; x += 2) {
      const c = lums[y * w + x]
      const gx = Math.abs(c - lums[y * w + (x + 2)])
      const gy = Math.abs(c - lums[(y + 2) * w + x])
      const isLeft = x < midX
      if (isLeft) sampledHalfCells++
      if (gx + gy >= 14) {
        if (isLeft) leftEdgeCount++
        else rightEdgeCount++
      }
    }
  }

  const meanLum = sumLum / totalPixels
  const variance = Math.max(0, sumSqLum / totalPixels - meanLum * meanLum)
  const halfDenom = Math.max(1, sampledHalfCells)
  const leftEdgeRatio = leftEdgeCount / halfDenom
  const rightEdgeRatio = rightEdgeCount / halfDenom

  return {
    data,
    meanLum,
    stdDev: Math.sqrt(variance),
    ovalSkinRatio: ovalPixels > 0 ? ovalSkinCount / ovalPixels : 0,
    edgeRatio: (leftEdgeRatio + rightEdgeRatio) / 2,
    leftEdgeRatio,
    rightEdgeRatio,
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

  // Default centered portrait ROI adapted for landscape or portrait cameras
  const portrait = vw < vh
  let box = {
    x: Math.round(vw * (portrait ? 0.22 : 0.27)),
    y: Math.round(vh * 0.18),
    w: Math.round(vw * (portrait ? 0.56 : 0.46)),
    h: Math.round(vh * 0.6),
  }
  let nativeDetected = false

  // Use Chromium native FaceDetector API when supported (prefer largest prominent face)
  const NativeFaceDetector = (window as any).FaceDetector
  if (typeof NativeFaceDetector === 'function') {
    try {
      const detector = new NativeFaceDetector({ fastMode: true, maxDetectedFaces: 3 })
      const faces = await detector.detect(fullCanvas)
      const validFaces = Array.isArray(faces)
        ? faces
            .filter(
              (f: any) =>
                f?.boundingBox &&
                f.boundingBox.width >= vw * 0.14 &&
                f.boundingBox.height >= vh * 0.14
            )
            .sort(
              (a: any, b: any) =>
                b.boundingBox.width * b.boundingBox.height - a.boundingBox.width * a.boundingBox.height
            )
        : []
      if (validFaces.length > 0) {
        const bb = validFaces[0].boundingBox
        box = {
          x: clamp(Math.round(bb.x), 0, vw - 32),
          y: clamp(Math.round(bb.y), 0, vh - 32),
          w: clamp(Math.round(bb.width), 32, vw),
          h: clamp(Math.round(bb.height), 32, vh),
        }
        nativeDetected = true
      }
    } catch {
      // Fall back cleanly to ROI + structural skin/edge analysis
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
      issue: 'dark',
      reason: 'Camera view is too dark or covered. Improve lighting and uncover the lens.',
    }
  }

  const faceLikely =
    nativeDetected ||
    (firstStats.ovalSkinRatio >= 0.14 &&
      firstStats.stdDev >= 14 &&
      firstStats.edgeRatio >= 0.07 &&
      firstStats.leftEdgeRatio >= 0.03 &&
      firstStats.rightEdgeRatio >= 0.03)

  if (!faceLikely) {
    return {
      descriptor: centeredVec,
      livenessPassed: false,
      faceDetected: false,
      snapshot,
      issue: 'no_face',
      reason: 'Align your face inside the oval guide.',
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
  const auth = useOptionalAuth()
  const uid = auth?.user?.id || auth?.user?._id || ''
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanSessionRef = useRef(0)

  const [cameraActive, setCameraActive] = useState(false)
  const [scanPhase, setScanPhase] = useState<ScanPhase>('warming')
  const [steadyHits, setSteadyHits] = useState(0)
  const [scanEpoch, setScanEpoch] = useState(0)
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

  const onVerifiedRef = useRef(onVerified)
  onVerifiedRef.current = onVerified
  const enrolledRef = useRef(enrolledInfo.enrolled)
  enrolledRef.current = enrolledInfo.enrolled
  const uidRef = useRef(uid)
  uidRef.current = uid
  const sessionIdRef = useRef(sessionId)
  sessionIdRef.current = sessionId

  const stopCamera = useCallback(() => {
    scanSessionRef.current += 1
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
    setScanPhase('warming')
    setSteadyHits(0)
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
      scanSessionRef.current += 1
      setScanPhase('warming')
      setSteadyHits(0)
      setCameraActive(true)
      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current
          videoRef.current.play().catch(() => {})
        }
      })
    } catch (err: any) {
      setStatusError(err?.message || 'Camera permission denied. Allow camera access in your browser.')
    }
  }

  useEffect(() => {
    if (!cameraActive) return

    let cancelled = false
    const mySession = scanSessionRef.current
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

    const runAutoScan = async () => {
      if (videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current
        videoRef.current.play().catch(() => {})
      }

      // Wait until live video stream produces decoded frames
      while (!cancelled && scanSessionRef.current === mySession) {
        const v = videoRef.current
        if (v && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          break
        }
        await wait(100)
      }
      if (cancelled || scanSessionRef.current !== mySession) return

      // Brief warm-up for webcam auto-exposure before sampling faces
      await wait(350)
      if (cancelled || scanSessionRef.current !== mySession) return

      setScanPhase('scanning')
      let hits = 0
      let serverFailures = 0

      while (!cancelled && scanSessionRef.current === mySession) {
        const videoEl = videoRef.current
        if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) {
          await wait(150)
          continue
        }

        const analyzed = await analyzeFaceFromVideo(videoEl)
        if (cancelled || scanSessionRef.current !== mySession) return

        if (!analyzed.faceDetected) {
          hits = 0
          setSteadyHits(0)
          setScanPhase(analyzed.issue === 'dark' ? 'dark' : 'no_face')
          await wait(260)
          continue
        }

        hits += 1
        const requiredHits = enrolledRef.current
          ? REQUIRED_STEADY_VERIFY_HITS
          : REQUIRED_STEADY_ENROLL_HITS
        setSteadyHits(hits)

        if (hits < requiredHits) {
          setScanPhase('locking')
          await wait(220)
          continue
        }

        setScanPhase('verifying')
        setStatusError(null)
        setPreviewSnap(analyzed.snapshot)

        try {
          const vRes = await attendanceApi.verifyFace({
            sessionId: sessionIdRef.current,
            descriptor: analyzed.descriptor,
            livenessPassed: analyzed.livenessPassed,
            snapshot: analyzed.snapshot,
          })
          if (cancelled || scanSessionRef.current !== mySession) return

          if (vRes.success && vRes.data?.verified) {
            const enrolledAtNow = new Date().toISOString()
            const currentUid = uidRef.current
            if (vRes.data.autoEnrolled || !enrolledRef.current) {
              writeLocalFaceSync(currentUid, {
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
            onVerifiedRef.current({
              facePassToken: vRes.data.facePassToken,
              confidenceScore: vRes.data.confidenceScore,
              autoEnrolled: vRes.data.autoEnrolled,
            })
            stopCamera()
            return
          }
        } catch (err: any) {
          if (cancelled || scanSessionRef.current !== mySession) return
          serverFailures += 1
          hits = 0
          setSteadyHits(0)
          const msg =
            err.response?.data?.message || 'Face verification failed. Adjust lighting and hold steady.'
          setStatusError(msg)

          if (serverFailures >= MAX_AUTO_VERIFY_FAILURES) {
            setScanPhase('paused')
            return
          }
          setScanPhase('scanning')
          await wait(2000)
          continue
        }

        hits = 0
        setSteadyHits(0)
        setScanPhase('scanning')
        await wait(600)
      }
    }

    runAutoScan()
    return () => {
      cancelled = true
    }
  }, [cameraActive, scanEpoch, stopCamera])

  const retryAutoScan = () => {
    setStatusError(null)
    setSteadyHits(0)
    setScanPhase('scanning')
    scanSessionRef.current += 1
    setScanEpoch((e) => e + 1)
  }

  const requiredHits = enrolledInfo.enrolled
    ? REQUIRED_STEADY_VERIFY_HITS
    : REQUIRED_STEADY_ENROLL_HITS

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
              <div
                className={`w-40 h-52 rounded-full border-2 transition-all duration-200 shadow-[0_0_0_9999px_rgba(2,6,23,0.38)] ${
                  scanPhase === 'locking' || scanPhase === 'verifying'
                    ? 'border-emerald-400 scale-[1.03]'
                    : scanPhase === 'dark' || scanPhase === 'paused'
                    ? 'border-amber-400 border-dashed'
                    : 'border-sky-300/90 border-dashed'
                }`}
              />
            </div>
            <div className="pointer-events-none absolute bottom-2.5 inset-x-0 flex justify-center">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/85 text-[10px] font-semibold border ${
                  scanPhase === 'locking' || scanPhase === 'verifying'
                    ? 'text-emerald-200 border-emerald-400/40'
                    : scanPhase === 'dark' || scanPhase === 'paused'
                    ? 'text-amber-200 border-amber-400/40'
                    : 'text-sky-100 border-sky-400/30'
                }`}
              >
                {scanPhase === 'verifying' && <Loader2 className="w-3 h-3 animate-spin" />}
                {scanPhase === 'warming'
                  ? 'Starting auto face scan...'
                  : scanPhase === 'dark'
                  ? 'Low light — brighten view'
                  : scanPhase === 'locking'
                  ? `Face detected — hold steady (${steadyHits}/${requiredHits})`
                  : scanPhase === 'verifying'
                  ? 'Verifying Face ID...'
                  : scanPhase === 'paused'
                  ? 'Auto-scan paused'
                  : 'Scanning for face...'}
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
                ? 'Verify Live Face'
                : 'Start Face Camera'}
            </PrimaryButton>
          ) : (
            <>
              {scanPhase === 'paused' && (
                <PrimaryButton
                  type="button"
                  size="sm"
                  onClick={retryAutoScan}
                  icon={<RefreshCw className="w-4 h-4" />}
                >
                  Retry Auto-Scan
                </PrimaryButton>
              )}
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
