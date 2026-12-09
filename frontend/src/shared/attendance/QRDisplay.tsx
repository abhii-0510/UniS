import { useState, useEffect, useCallback, useRef } from 'react'
import QRCode from 'qrcode'
import toast from 'react-hot-toast'
import { QrCode, RotateCw, Clock, ShieldCheck, Maximize2, Download, Copy, Check } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'
import { SecondaryButton } from '../ui/Buttons'
import { Modal } from '../ui/Modal'
import { attendanceApi } from '../../services/api'

export interface QRDisplayProps {
  sessionId: string
  sessionCode?: string
  status: string
  qrEnabled: boolean
  rotationInterval?: number
  attendanceCount?: number
}

export function QRDisplay({
  sessionId,
  sessionCode,
  status,
  qrEnabled,
  rotationInterval = 45,
  attendanceCount = 0,
}: QRDisplayProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('')
  const [qrLargeDataUrl, setQrLargeDataUrl] = useState<string>('')
  const [qrPayload, setQrPayload] = useState<string>('')
  const [sequence, setSequence] = useState<number>(1)
  const [expiresAt, setExpiresAt] = useState<number>(Date.now() + rotationInterval * 1000)
  const [secondsLeft, setSecondsLeft] = useState<number>(rotationInterval)
  const [effectiveInterval, setEffectiveInterval] = useState<number>(rotationInterval)
  const [isRotating, setIsRotating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [projectorOpen, setProjectorOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(true)
  const rotatingRef = useRef(false)
  const lastAttemptRef = useRef(0)

  const fetchAndRenderQR = useCallback(async () => {
    if (!sessionId || status !== 'active' || !qrEnabled || rotatingRef.current) return
    rotatingRef.current = true
    lastAttemptRef.current = Date.now()
    setIsRotating(true)
    setError(null)
    try {
      const res = await attendanceApi.getQR(sessionId)
      if (!mountedRef.current) return
      if (res.success && res.data) {
        const { qrPayload: payload, expiresAt: exp, sequence: seq, rotationIntervalSeconds } = res.data
        const [url, largeUrl] = await Promise.all([
          QRCode.toDataURL(payload, {
            width: 280,
            margin: 3,
            errorCorrectionLevel: 'M',
            color: { dark: '#172033', light: '#FFFFFF' },
          }),
          QRCode.toDataURL(payload, {
            width: 440,
            margin: 3,
            errorCorrectionLevel: 'M',
            color: { dark: '#172033', light: '#FFFFFF' },
          }),
        ])
        if (!mountedRef.current) return
        setQrDataUrl(url)
        setQrLargeDataUrl(largeUrl)
        setQrPayload(payload)
        setSequence(seq || 1)
        const interval = Number(rotationIntervalSeconds) || rotationInterval
        setEffectiveInterval(interval)
        const expMs = new Date(exp).getTime()
        setExpiresAt(expMs)
        setSecondsLeft(Math.max(1, Math.ceil((expMs - Date.now()) / 1000) || interval))
      }
    } catch (err: any) {
      if (mountedRef.current) setError(err.response?.data?.message || 'Failed to rotate QR')
    } finally {
      rotatingRef.current = false
      if (mountedRef.current) setIsRotating(false)
    }
  }, [sessionId, status, qrEnabled, rotationInterval])

  useEffect(() => {
    mountedRef.current = true
    if (status === 'active' && qrEnabled) {
      fetchAndRenderQR()
    }
    return () => {
      mountedRef.current = false
    }
  }, [status, qrEnabled, fetchAndRenderQR])

  useEffect(() => {
    if (status !== 'active' || !qrEnabled) return
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000))
      setSecondsLeft(left)
      if (left <= 0 && !rotatingRef.current && Date.now() - lastAttemptRef.current > 3000) {
        fetchAndRenderQR()
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [status, qrEnabled, expiresAt, fetchAndRenderQR])

  const handleCopyPayload = async () => {
    if (!qrPayload) return
    try {
      await navigator.clipboard?.writeText(qrPayload)
      setCopied(true)
      toast.success('QR payload copied! Paste into Student QR scanner.')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Clipboard access denied')
    }
  }

  const handleDownloadQr = () => {
    if (!qrLargeDataUrl && !qrDataUrl) return
    const link = document.createElement('a')
    link.href = qrLargeDataUrl || qrDataUrl
    link.download = `unis-qr-${sessionCode || sessionId}-seq${sequence}.png`
    link.click()
    toast.success('QR image downloaded — students can scan it with their camera.')
  }

  if (!qrEnabled) {
    return (
      <GlassCard className="p-6 text-center">
        <QrCode className="w-10 h-10 text-slate-300 mx-auto mb-2" />
        <h4 className="text-sm font-bold text-[#172033]">Dynamic QR Disabled</h4>
        <p className="text-xs text-[#64748B] mt-1">Only GPS geofence verification is active for this session.</p>
      </GlassCard>
    )
  }

  if (status !== 'active') {
    return (
      <GlassCard className="p-6 text-center">
        <QrCode className="w-10 h-10 text-slate-300 mx-auto mb-2" />
        <h4 className="text-sm font-bold text-[#172033]">QR Rotation Inactive</h4>
        <p className="text-xs text-[#64748B] mt-1">
          Session is currently <strong className="capitalize">{status}</strong>. Start or resume session to display live QR.
        </p>
      </GlassCard>
    )
  }

  const pct = Math.min(100, Math.round((secondsLeft / (effectiveInterval || rotationInterval)) * 100))

  return (
    <>
      <GlassCard className="p-5 text-center space-y-4 border-violet-200/80 bg-gradient-to-br from-white/95 via-violet-50/20 to-white">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-violet-700">
            <QrCode className="w-4 h-4" /> Dynamic Rotating QR #{sequence}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
              {attendanceCount} Verified
            </span>
            {qrDataUrl && (
              <button
                type="button"
                onClick={() => setProjectorOpen(true)}
                className="p-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 transition-colors cursor-pointer"
                title="Enlarge QR for classroom projector"
                aria-label="Open Projector QR View"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {sessionCode && (
          <div className="text-[11px] font-mono text-[#64748B]">Session: {sessionCode}</div>
        )}

        {error ? (
          <div className="p-4 rounded-xl bg-rose-50 text-xs text-rose-700">{error}</div>
        ) : qrDataUrl ? (
          <div
            onClick={() => setProjectorOpen(true)}
            className="inline-block p-3 bg-white rounded-2xl border-2 border-violet-200/80 shadow-md cursor-pointer hover:border-violet-400 transition-colors"
            title="Click to enlarge for projector scanning"
          >
            <img src={qrDataUrl} alt="Dynamic Attendance QR Code" className="w-56 h-56 mx-auto select-none" />
          </div>
        ) : (
          <div className="w-56 h-56 mx-auto rounded-2xl bg-slate-100 animate-pulse flex items-center justify-center text-xs text-slate-400">
            Minting cryptographic token...
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1 text-[#64748B]">
              <Clock className="w-3.5 h-3.5 text-violet-600" /> Auto-rotates in {secondsLeft}s
            </span>
            <span className="text-[11px] text-emerald-700 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Server Opaque Token
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7655E8] to-[#10B981] transition-all duration-1000"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <SecondaryButton
            size="sm"
            onClick={fetchAndRenderQR}
            isLoading={isRotating}
            icon={<RotateCw className="w-3.5 h-3.5" />}
            className="flex-1 min-w-[120px]"
          >
            Rotate Now
          </SecondaryButton>
          {qrDataUrl && (
            <button
              type="button"
              onClick={handleDownloadQr}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200/70 transition-colors cursor-pointer"
              title="Download PNG of live QR code"
            >
              <Download className="w-3 h-3" /> Save QR
            </button>
          )}
          {qrPayload && (
            <button
              type="button"
              onClick={handleCopyPayload}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
              title="Copy opaque QR payload for accessibility / desktop verification"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied!' : 'Copy Token'}
            </button>
          )}
        </div>
      </GlassCard>

      <Modal
        isOpen={projectorOpen}
        onClose={() => setProjectorOpen(false)}
        title={`Classroom Projector QR • ${sessionCode || 'Live Session'}`}
        description={`Dynamic Rotating QR #${sequence} — auto-refreshes every ${effectiveInterval}s`}
        maxWidth="md"
      >
        <div className="text-center space-y-4 py-2">
          <div className="inline-block p-4 bg-white rounded-3xl border-2 border-violet-200 shadow-lg">
            {qrLargeDataUrl && (
              <img src={qrLargeDataUrl} alt="Enlarged Attendance QR Code" className="w-80 h-80 mx-auto select-none" />
            )}
          </div>
          <div className="flex items-center justify-center gap-4 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-violet-100 text-violet-800">
              Expires in {secondsLeft}s
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
              {attendanceCount} Students Checked In
            </span>
          </div>
        </div>
      </Modal>
    </>
  )
}
