import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Compass,
  MapPin,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  History,
  RefreshCw,
} from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { EmptyState, LoadingSkeleton } from '../../shared/ui/States'
import {
  AttendanceStatusBadge,
  QRScanner,
  GeofenceStatus,
  LocationVerificationCard,
  FaceVerificationCard,
  VerificationTimeline,
  StudentAttendanceCard,
  SessionTimer,
  type FaceVerifyResult,
  type TimelineStep,
} from '../../shared/attendance'
import { attendanceApi } from '../../services/api'
import { getAttendanceSocket } from '../../services/socket'
import { requestDeviceLocation } from '../../shared/utils/geolocation'

type MarkFlowState =
  | 'no_active_session'
  | 'location_required'
  | 'locating'
  | 'location_verified'
  | 'outside_geofence'
  | 'qr_scanner_active'
  | 'qr_verified'
  | 'verifying'
  | 'success'
  | 'rejected'
  | 'duplicate'
  | 'expired'

export function StudentMarkAttendancePage() {
  const navigate = useNavigate()
  const [sessions, setSessions] = useState<any[]>([])
  const [selectedSession, setSelectedSession] = useState<any | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const [flowState, setFlowState] = useState<MarkFlowState>('no_active_session')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  // GPS state
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number; timestamp: number } | null>(null)
  const [geoVerification, setGeoVerification] = useState<{ distanceMeters: number; allowedRadius: number } | null>(null)

  // QR state
  const [qrPassToken, setQrPassToken] = useState<string | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)
  const [isVerifyingQr, setIsVerifyingQr] = useState(false)

  // Face Verification state
  const [faceVerification, setFaceVerification] = useState<FaceVerifyResult | null>(null)

  // Final confirmed record
  const [confirmedRecord, setConfirmedRecord] = useState<any | null>(null)

  const coordsRef = useRef(coords)
  coordsRef.current = coords
  const geoVerificationRef = useRef(geoVerification)
  geoVerificationRef.current = geoVerification
  const qrPassTokenRef = useRef(qrPassToken)
  qrPassTokenRef.current = qrPassToken
  const faceVerificationRef = useRef(faceVerification)
  faceVerificationRef.current = faceVerification

  const selectedSessionRef = useRef<any>(null)
  selectedSessionRef.current = selectedSession
  const flowStateRef = useRef(flowState)
  flowStateRef.current = flowState

  const resolveInitialFlow = (session: any) => {
    if (!session) return 'no_active_session' as const
    if (session.myRecord) return 'duplicate' as const
    if (session.status !== 'active' || Date.now() > new Date(session.lateWindowEnd).getTime()) {
      return 'expired' as const
    }
    return session.geofenceEnabled
      ? ('location_required' as const)
      : session.qrEnabled
      ? ('qr_scanner_active' as const)
      : ('qr_verified' as const)
  }

  const loadSessions = useCallback(async (isSilent?: unknown) => {
    const silent = isSilent === true
    if (!silent) {
      setIsLoading(true)
      setLoadError(null)
    }
    try {
      const res = await attendanceApi.listSessions({ status: 'active,paused' })
      if (res.success) {
        const activeSessions = (res.data || []).filter(
          (s: any) => s.status === 'active' || s.status === 'paused'
        )
        setSessions(activeSessions)

        if (!silent) {
          const active = activeSessions.find((s: any) => s.status === 'active') || activeSessions[0] || null
          setSelectedSession(active)
          if (active?.myRecord) setConfirmedRecord(active.myRecord)
          setFlowState(resolveInitialFlow(active))
          return
        }

        const prevSelected = selectedSessionRef.current
        const prevId = prevSelected?._id || prevSelected?.id || null
        const prevFlow = flowStateRef.current

        const matchingCurrent = prevId
          ? activeSessions.find((s: any) => (s._id || s.id) === prevId) || null
          : null
        const fallbackActive =
          activeSessions.find((s: any) => s.status === 'active') || activeSessions[0] || null

        if (prevId && (prevFlow === 'success' || prevFlow === 'duplicate')) {
          if (matchingCurrent) {
            setSelectedSession(matchingCurrent)
          } else if (fallbackActive && fallbackActive.status === 'active' && !fallbackActive.myRecord) {
            setSelectedSession(fallbackActive)
            setFlowState(resolveInitialFlow(fallbackActive))
          }
          return
        }

        if (!matchingCurrent && fallbackActive) {
          setSelectedSession(fallbackActive)
          if (fallbackActive.myRecord) setConfirmedRecord(fallbackActive.myRecord)
          setFlowState(resolveInitialFlow(fallbackActive))
          return
        }

        if (prevId && !matchingCurrent && !fallbackActive) {
          if (prevFlow === 'no_active_session') {
            setSelectedSession(null)
            setFlowState('no_active_session')
          } else {
            setSelectedSession({ ...prevSelected, status: 'completed' })
            flowStateRef.current = 'expired'
            setFlowState('expired')
          }
          return
        }

        if (matchingCurrent) {
          setSelectedSession(matchingCurrent)
          if (matchingCurrent.myRecord) {
            setConfirmedRecord(matchingCurrent.myRecord)
            setFlowState('duplicate')
          } else if (
            matchingCurrent.status !== 'active' ||
            Date.now() > new Date(matchingCurrent.lateWindowEnd).getTime()
          ) {
            setFlowState('expired')
          } else if (prevFlow === 'no_active_session' || prevFlow === 'expired') {
            setFlowState(resolveInitialFlow(matchingCurrent))
          }
        } else if (!fallbackActive && prevFlow !== 'expired') {
          setSelectedSession(null)
          setFlowState('no_active_session')
        }
      }
    } catch (err: any) {
      if (!silent) {
        const msg = err.response?.data?.message || err.message || 'Failed to check active sessions'
        setLoadError(msg)
        toast.error(msg)
      }
    } finally {
      if (!silent) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  // Real-time session lifecycle subscription (works even when no session is initially active)
  useEffect(() => {
    const sock = getAttendanceSocket()
    const syncNow = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      loadSessions(true)
    }

    window.addEventListener('focus', syncNow)
    document.addEventListener('visibilitychange', syncNow)
    const pollTimer = window.setInterval(syncNow, 5000)

    if (!sock) {
      return () => {
        window.removeEventListener('focus', syncNow)
        document.removeEventListener('visibilitychange', syncNow)
        window.clearInterval(pollTimer)
      }
    }

    const sid = selectedSession?._id || selectedSession?.id || null
    if (sid) sock.emit('join-session', sid)

    const onSessionChange = () => {
      loadSessions(true)
    }

    const onClosed = (payload: any) => {
      if (
        sid &&
        payload?.sessionId === sid &&
        flowStateRef.current !== 'success' &&
        flowStateRef.current !== 'duplicate' &&
        flowStateRef.current !== 'expired'
      ) {
        flowStateRef.current = 'expired'
        setFlowState('expired')
        toast.error('Faculty ended this attendance session.')
      }
      loadSessions(true)
    }

    sock.on('session:started', onSessionChange)
    sock.on('session:created', onSessionChange)
    sock.on('session:resumed', onSessionChange)
    sock.on('session:paused', onSessionChange)
    sock.on('session:closed', onClosed)
    sock.on('connect', onSessionChange)

    return () => {
      window.removeEventListener('focus', syncNow)
      document.removeEventListener('visibilitychange', syncNow)
      window.clearInterval(pollTimer)
      sock.off('session:started', onSessionChange)
      sock.off('session:created', onSessionChange)
      sock.off('session:resumed', onSessionChange)
      sock.off('session:paused', onSessionChange)
      sock.off('session:closed', onClosed)
      sock.off('connect', onSessionChange)
      if (sid) sock.emit('leave-session', sid)
    }
  }, [selectedSession?._id, selectedSession?.id, loadSessions])

  const selectSession = (sess: any) => {
    setSelectedSession(sess)
    setCoords(null)
    setGeoVerification(null)
    setQrPassToken(null)
    setFaceVerification(null)
    setErrorMsg(null)
    setQrError(null)
    if (sess.myRecord) {
      setConfirmedRecord(sess.myRecord)
      setFlowState('duplicate')
    } else if (sess.status !== 'active' || Date.now() > new Date(sess.lateWindowEnd).getTime()) {
      setFlowState('expired')
    } else {
      setConfirmedRecord(null)
      setFlowState(sess.geofenceEnabled ? 'location_required' : sess.qrEnabled ? 'qr_scanner_active' : 'qr_verified')
    }
  }

  const submitFinalAttendance = async (
    targetSession: any,
    passToken: string | null,
    locCoords: { lat: number; lng: number; accuracy: number; timestamp: number } | null,
    faceToken?: string | null
  ) => {
    const sid = targetSession?._id || targetSession?.id
    if (!sid) return
    setFlowState('verifying')
    setErrorMsg(null)
    try {
      const effectiveFaceToken = faceToken ?? faceVerificationRef.current?.facePassToken
      const res = await attendanceApi.markAttendance({
        sessionId: sid,
        qrPassToken: passToken || undefined,
        facePassToken: effectiveFaceToken || undefined,
        latitude: locCoords?.lat,
        longitude: locCoords?.lng,
        accuracy: locCoords?.accuracy,
        locationTimestamp: locCoords?.timestamp,
      })
      if (res.success && res.data?.record) {
        setConfirmedRecord(res.data.record)
        setFlowState('success')
        toast.success(res.data.message || 'Attendance marked successfully!')
      }
    } catch (err: any) {
      const data = err.response?.data
      const msg = data?.message || 'Attendance verification rejected'
      setErrorMsg(msg)
      if (data?.code === 'DUPLICATE_ATTENDANCE') setFlowState('duplicate')
      else if (data?.code === 'SESSION_EXPIRED') setFlowState('expired')
      else setFlowState('rejected')
      toast.error(msg)
    }
  }

  const handleRequestLocation = () => {
    if (!selectedSession) return
    if (!navigator.geolocation) {
      setFlowState('rejected')
      setErrorMsg(
        typeof window !== 'undefined' && !window.isSecureContext
          ? 'GPS requires HTTPS when accessed over Wi-Fi. Launch UniS via start-mobile.bat (https://<laptop-ip>:5173) or USB adb reverse (http://localhost:5173).'
          : 'Browser Geolocation API is not supported on this device.'
      )
      return
    }

    setFlowState('locating')
    setErrorMsg(null)

    requestDeviceLocation(
      async (pos) => {
        const payload = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp || Date.now(),
        }
        setCoords(payload)

        if (payload.accuracy > 500) {
          toast(`📡 Location accuracy is ±${Math.round(payload.accuracy)}m (Wi-Fi/desktop signal). Verifying…`, { icon: '⚠️' })
        }

        try {
          const res = await attendanceApi.verifyLocation({
            sessionId: selectedSession._id || selectedSession.id,
            latitude: payload.lat,
            longitude: payload.lng,
            accuracy: payload.accuracy,
            locationTimestamp: payload.timestamp,
          })

          if (res.success && res.data?.insideGeofence) {
            const geoInfo = {
              distanceMeters: res.data.distanceMeters,
              allowedRadius: res.data.allowedRadius,
            }
            setGeoVerification(geoInfo)
            toast.success(`Location verified (${res.data.distanceMeters}m from Room ${selectedSession.classroomId?.roomNumber})`)

            // If student already satisfied QR & required Face ID, complete attendance immediately!
            const faceReady = !selectedSession.faceVerificationEnabled || Boolean(faceVerificationRef.current?.facePassToken)
            if ((!selectedSession.qrEnabled || qrPassTokenRef.current) && faceReady) {
              await submitFinalAttendance(selectedSession, qrPassTokenRef.current, payload)
            } else if (!selectedSession.qrEnabled && !faceReady) {
              toast.success('Location verified! Complete Live Face Verification to submit.')
            } else {
              setFlowState('qr_scanner_active')
            }
          }
        } catch (err: any) {
          const data = err.response?.data
          const msg = data?.message || 'Location verification rejected by server'
          setErrorMsg(msg)
          if (data?.code === 'OUTSIDE_GEOFENCE') {
            setGeoVerification({
              distanceMeters: data.distanceMeters,
              allowedRadius: data.allowedRadius,
            })
            setFlowState('outside_geofence')
          } else {
            setFlowState('rejected')
          }
          toast.error(msg)
        }
      },
      (geoErr) => {
        const insecureOrigin = typeof window !== 'undefined' && !window.isSecureContext
        const msg =
          insecureOrigin
            ? 'Mobile browsers block GPS on plain http:// LAN URLs. Open UniS via HTTPS (start-mobile.bat -> https://<laptop-ip>:5173) or Android USB adb reverse (http://localhost:5173).'
            : geoErr.code === 1
            ? 'Location permission denied. Please enable GPS access for UniS to verify campus presence.'
            : geoErr.code === 3
            ? 'GPS request timed out. On a laptop, Wi-Fi location can be slow — move near a window and retry, or use the QR code instead.'
            : 'Unable to obtain GPS fix. Try on mobile with GPS enabled, or use the QR code.'
        setErrorMsg(msg)
        setFlowState('location_required')
        toast.error(msg)
      }
    )
  }

  const handleScanQR = async (decoded: string) => {
    setIsVerifyingQr(true)
    setQrError(null)
    try {
      const res = await attendanceApi.verifyQR({
        sessionId: selectedSession ? (selectedSession._id || selectedSession.id) : undefined,
        qrPayload: decoded,
      })
      if (res.success && res.data?.verified) {
        const verifiedPass = res.data.qrPassToken
        setQrPassToken(verifiedPass)
        qrPassTokenRef.current = verifiedPass

        const targetSession = res.data.session || selectedSession
        if (targetSession) {
          setSelectedSession(targetSession)
          setSessions((prev) => {
            const tid = targetSession._id || targetSession.id
            if (prev.some((s) => (s._id || s.id) === tid)) return prev
            return [targetSession, ...prev]
          })
        }

        const needsGeofence = Boolean(targetSession?.geofenceEnabled)
        const geoAlreadyVerified = Boolean(geoVerificationRef.current && coordsRef.current)
        const needsFace = Boolean(targetSession?.faceVerificationEnabled)
        const faceReady = Boolean(faceVerificationRef.current?.facePassToken)

        if (targetSession && (!needsGeofence || geoAlreadyVerified) && (!needsFace || faceReady)) {
          toast.success('Dynamic QR verified! Marking attendance...')
          await submitFinalAttendance(targetSession, verifiedPass, geoAlreadyVerified ? coordsRef.current : null)
        } else {
          setFlowState('qr_verified')
          toast.success(
            needsFace && !faceReady
              ? 'Dynamic QR verified! Complete Live Face Verification to submit.'
              : 'Dynamic QR verified! Now verify classroom GPS below to confirm check-in.'
          )
        }
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'QR verification failed'
      setQrError(msg)
      toast.error(msg)
    } finally {
      setIsVerifyingQr(false)
    }
  }

  const handleConfirmAttendance = async () => {
    if (!selectedSession) return
    await submitFinalAttendance(selectedSession, qrPassToken, coords)
  }

  const handleFaceVerified = async (res: FaceVerifyResult) => {
    setFaceVerification(res)
    faceVerificationRef.current = res
    toast.success(
      res.autoEnrolled
        ? `Face ID enrolled & verified (${res.confidenceScore}% match)`
        : `Live Face verified (${res.confidenceScore}% match)`
    )
    const geoDone = !selectedSession?.geofenceEnabled || Boolean(geoVerificationRef.current && coordsRef.current)
    const qrDone = !selectedSession?.qrEnabled || Boolean(qrPassTokenRef.current)
    if (selectedSession && selectedSession.status === 'active' && geoDone && qrDone) {
      await submitFinalAttendance(selectedSession, qrPassTokenRef.current, coordsRef.current, res.facePassToken)
    }
  }

  const handleFaceReset = () => {
    setFaceVerification(null)
    faceVerificationRef.current = null
  }

  if (isLoading) return <LoadingSkeleton rows={6} />

  const room = selectedSession?.classroomId
  const steps: TimelineStep[] = selectedSession
    ? [
        {
          label: '1. Active Session',
          status: flowState === 'expired' ? 'failed' : 'done',
          detail: selectedSession.sessionCode,
        },
        {
          label: '2. GPS Geofence',
          status: !selectedSession.geofenceEnabled
            ? 'done'
            : flowState === 'outside_geofence' || (flowState === 'rejected' && !geoVerification)
            ? 'failed'
            : geoVerification
            ? 'done'
            : flowState === 'locating' || flowState === 'location_required'
            ? 'active'
            : 'pending',
          detail: geoVerification
            ? `${geoVerification.distanceMeters}m inside`
            : selectedSession.geofenceEnabled
            ? `${selectedSession.geofenceRadius}m radius`
            : 'Not required',
        },
        {
          label: '3. Dynamic QR',
          status: !selectedSession.qrEnabled
            ? 'done'
            : qrPassToken || flowState === 'success' || flowState === 'duplicate'
            ? 'done'
            : flowState === 'qr_scanner_active' || selectedSession.qrEnabled
            ? 'active'
            : 'pending',
          detail: qrPassToken ? 'Verified' : selectedSession.qrEnabled ? 'Ready to Scan' : 'Disabled',
        },
        ...(selectedSession.faceVerificationEnabled
          ? [
              {
                label: 'Face ID Check',
                status:
                  faceVerification || flowState === 'success' || flowState === 'duplicate'
                    ? ('done' as const)
                    : ('active' as const),
                detail: faceVerification
                  ? `${faceVerification.confidenceScore}% Match`
                  : 'Camera check required',
              },
            ]
          : []),
        {
          label: selectedSession.faceVerificationEnabled ? '5. Confirmation' : '4. Confirmation',
          status:
            flowState === 'success' || flowState === 'duplicate'
              ? 'done'
              : flowState === 'rejected' || flowState === 'expired'
              ? 'failed'
              : flowState === 'verifying'
              ? 'active'
              : 'pending',
          detail: confirmedRecord ? confirmedRecord.status : 'Server finalized',
        },
      ]
    : []

  const canConfirm =
    selectedSession?.status === 'active' &&
    (!selectedSession?.geofenceEnabled || Boolean(geoVerification)) &&
    (!selectedSession?.qrEnabled || Boolean(qrPassToken)) &&
    (!selectedSession?.faceVerificationEnabled || Boolean(faceVerification)) &&
    flowState !== 'success' &&
    flowState !== 'duplicate'

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader
        title="Mark Attendance"
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton size="sm" onClick={loadSessions} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh Sessions
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => navigate('/student/history')} icon={<History className="w-3.5 h-3.5" />}>
              History
            </SecondaryButton>
          </div>
        }
      />

      {/* Session Selector if multiple sessions exist */}
      {sessions.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {sessions.map((s) => {
            const id = s._id || s.id
            const active = (selectedSession?._id || selectedSession?.id) === id
            return (
              <button
                key={id}
                onClick={() => selectSession(s)}
                className={`px-4 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-white/80 text-[#172033] border-slate-200'
                }`}
              >
                {s.subjectId?.code} ({s.section}) • {s.status}
              </button>
            )
          })}
        </div>
      )}

      {loadError && (
        <GlassCard className="p-4 border-rose-200 bg-rose-50/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-rose-900 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Unable to load live attendance sessions</p>
              <p className="text-rose-700 mt-0.5">{loadError}</p>
            </div>
          </div>
          <SecondaryButton size="sm" onClick={loadSessions} icon={<RefreshCw className="w-3.5 h-3.5" />}>
            Retry
          </SecondaryButton>
        </GlassCard>
      )}

      {!selectedSession || flowState === 'no_active_session' ? (
        <div className="space-y-5">
          <GlassCard className="p-5 space-y-4 border-violet-200/80">
            <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
              <QrCode className="w-4 h-4 text-violet-600" />
              Scan Classroom QR
            </h3>
            <QRScanner
              onScan={handleScanQR}
              isVerifying={isVerifyingQr}
              error={qrError}
              verified={Boolean(qrPassToken)}
            />
          </GlassCard>

          <GlassCard className="p-5 border-sky-200/80">
            <FaceVerificationCard
              verifiedResult={faceVerification}
              onVerified={handleFaceVerified}
              onReset={handleFaceReset}
            />
          </GlassCard>

          <EmptyState
            icon={<Clock className="w-8 h-8 text-slate-400" />}
            title="No Active Session"
            action={{ label: 'View Weekly Timetable', onClick: () => navigate('/student/weekly-timetable') }}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Selected Class Header Card */}
          <GlassCard className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="font-mono text-xs font-extrabold text-emerald-700">
                  {selectedSession.subjectId?.code} • {selectedSession.section}
                </span>
                <AttendanceStatusBadge status={selectedSession.status} />
              </div>
              <h2 className="text-lg font-extrabold text-[#172033]">
                {selectedSession.subjectId?.name}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5 flex items-center gap-2">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-blue-500" />
                  Room {room?.roomNumber} ({room?.building})
                </span>
                <span>• {selectedSession.facultyId?.name}</span>
              </p>
            </div>
            <SessionTimer
              endTime={selectedSession.endTime}
              lateWindowEnd={selectedSession.lateWindowEnd}
              status={selectedSession.status}
            />
          </GlassCard>

          <VerificationTimeline steps={steps} />

          {/* Dedicated UI States */}
          {flowState === 'expired' && (
            <GlassCard className="p-6 text-center space-y-2 border-rose-200 bg-rose-50/40">
              <Clock className="w-10 h-10 text-rose-500 mx-auto" />
              <h3 className="text-base font-bold text-rose-900">Session Expired or Closed</h3>
              <p className="text-xs text-rose-700">
                This session is no longer accepting attendance submissions. Contact your faculty for excused/manual review.
              </p>
            </GlassCard>
          )}

          {(flowState === 'success' || flowState === 'duplicate') && confirmedRecord && (
            <div className="space-y-4">
              {flowState === 'duplicate' && (
                <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  Attendance already recorded for this session (duplicate submission prevented).
                </div>
              )}
              <StudentAttendanceCard record={confirmedRecord} />
            </div>
          )}

          {flowState === 'rejected' && (
            <GlassCard className="p-5 border-rose-200 bg-rose-50/40 space-y-3">
              <div className="flex items-start gap-2.5 text-rose-900">
                <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold">Attendance Verification Rejected</h4>
                  <p className="text-xs text-rose-700 mt-0.5">{errorMsg}</p>
                </div>
              </div>
              <SecondaryButton
                size="sm"
                onClick={() => selectSession(selectedSession)}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Retry Verification
              </SecondaryButton>
            </GlassCard>
          )}

          {/* Dual Verification: GPS Geofence + Dynamic QR (always accessible when QR enabled!) */}
          {selectedSession.geofenceEnabled &&
            flowState !== 'success' &&
            flowState !== 'duplicate' &&
            flowState !== 'expired' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 space-y-4">
                  <GlassCard className="p-5 space-y-4">
                    <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
                      <Compass className="w-4 h-4 text-blue-600" />
                      Step 1: Verify Classroom Proximity
                    </h3>

                    <GeofenceStatus
                      state={
                        flowState === 'locating'
                          ? 'locating'
                          : flowState === 'outside_geofence'
                          ? 'outside'
                          : geoVerification
                          ? 'verified'
                          : errorMsg && !geoVerification
                          ? 'error'
                          : 'idle'
                      }
                      distanceMeters={geoVerification?.distanceMeters}
                      allowedRadius={geoVerification?.allowedRadius || selectedSession.geofenceRadius}
                      accuracy={coords?.accuracy}
                      error={errorMsg}
                    />

                    <PrimaryButton
                      type="button"
                      variant="blue"
                      isLoading={flowState === 'locating'}
                      onClick={handleRequestLocation}
                      icon={<MapPin className="w-4 h-4" />}
                      className="w-full"
                    >
                      {geoVerification ? 'Re-verify GPS Location' : 'Request GPS & Verify Location'}
                    </PrimaryButton>
                  </GlassCard>

                  {/* Dynamic QR Scanner ALWAYS accessible whenever QR is enabled */}
                  {selectedSession.qrEnabled && (
                    <GlassCard className="p-5 space-y-3 border-violet-200/70">
                      <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-violet-600" />
                        Step 2: Scan Dynamic Classroom QR
                      </h3>
                      <QRScanner
                        onScan={handleScanQR}
                        isVerifying={isVerifyingQr}
                        error={qrError}
                        verified={Boolean(qrPassToken)}
                      />
                    </GlassCard>
                  )}

                  {/* Live Face Verification Card */}
                  <GlassCard className="p-5 border-sky-200/80">
                    <FaceVerificationCard
                      sessionId={selectedSession._id || selectedSession.id}
                      required={Boolean(selectedSession.faceVerificationEnabled)}
                      verifiedResult={faceVerification}
                      onVerified={handleFaceVerified}
                      onReset={handleFaceReset}
                    />
                  </GlassCard>

                  {canConfirm && (
                    <PrimaryButton
                      type="button"
                      size="lg"
                      isLoading={flowState === 'verifying'}
                      onClick={handleConfirmAttendance}
                      icon={<CheckCircle2 className="w-5 h-5" />}
                      className="w-full"
                    >
                      Confirm &amp; Submit Attendance
                    </PrimaryButton>
                  )}
                </div>

                <div className="lg:col-span-6">
                  {(selectedSession.sessionLatitude || room?.latitude) && (selectedSession.sessionLongitude || room?.longitude) && (
                    <LocationVerificationCard
                      classroomName={room?.roomNumber || 'Session'}
                      classroomLat={Number(selectedSession.sessionLatitude ?? room.latitude)}
                      classroomLng={Number(selectedSession.sessionLongitude ?? room.longitude)}
                      radiusMeters={Math.min(40, Number(selectedSession.geofenceRadius || room?.geofenceRadius || 40))}
                      studentLat={coords?.lat ?? null}
                      studentLng={coords?.lng ?? null}
                      distanceMeters={geoVerification?.distanceMeters ?? null}
                      heightClass="h-72"
                    />
                  )}
                </div>
              </div>
            )}

          {/* QR-Only Flow (no GPS required — auto-marks immediately on scan!) */}
          {!selectedSession.geofenceEnabled &&
            selectedSession.qrEnabled &&
            flowState !== 'success' &&
            flowState !== 'duplicate' &&
            flowState !== 'expired' && (
              <GlassCard className="p-5 space-y-4 border-violet-200/80">
                <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-violet-600" />
                  Dynamic QR Verification (Auto Check-In)
                </h3>
                <QRScanner
                  onScan={handleScanQR}
                  isVerifying={isVerifyingQr || flowState === 'verifying'}
                  error={qrError}
                  verified={Boolean(qrPassToken)}
                />
                <div className="pt-2 border-t border-slate-100">
                  <FaceVerificationCard
                    sessionId={selectedSession._id || selectedSession.id}
                    required={Boolean(selectedSession.faceVerificationEnabled)}
                    verifiedResult={faceVerification}
                    onVerified={handleFaceVerified}
                    onReset={handleFaceReset}
                  />
                </div>
                {canConfirm && (
                  <PrimaryButton
                    type="button"
                    size="lg"
                    isLoading={flowState === 'verifying'}
                    onClick={handleConfirmAttendance}
                    icon={<CheckCircle2 className="w-5 h-5" />}
                    className="w-full"
                  >
                    Confirm &amp; Submit Attendance
                  </PrimaryButton>
                )}
              </GlassCard>
            )}

          {/* Face-Only Flow (no GPS or QR required) */}
          {!selectedSession.geofenceEnabled &&
            !selectedSession.qrEnabled &&
            flowState !== 'success' &&
            flowState !== 'duplicate' &&
            flowState !== 'expired' && (
              <GlassCard className="p-5 space-y-4 border-sky-200/80">
                <FaceVerificationCard
                  sessionId={selectedSession._id || selectedSession.id}
                  required={Boolean(selectedSession.faceVerificationEnabled)}
                  verifiedResult={faceVerification}
                  onVerified={handleFaceVerified}
                  onReset={handleFaceReset}
                />
                {canConfirm && (
                  <PrimaryButton
                    type="button"
                    size="lg"
                    isLoading={flowState === 'verifying'}
                    onClick={handleConfirmAttendance}
                    icon={<CheckCircle2 className="w-5 h-5" />}
                    className="w-full"
                  >
                    Confirm &amp; Submit Attendance
                  </PrimaryButton>
                )}
              </GlassCard>
            )}
        </div>
      )}
    </div>
  )
}
