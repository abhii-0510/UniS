import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Play, Pause, Square, Plus, RefreshCw, History, AlertCircle, MapPin, Compass, QrCode, ShieldCheck } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { Modal } from '../../shared/ui/Modal'
import { FormInput } from '../../shared/ui/FormInput'
import { SelectInput } from '../../shared/ui/SelectInput'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import {
  AttendanceStatusBadge,
  SessionTimer,
  QRDisplay,
  LocationVerificationCard,
  AttendanceProgress,
  LiveAttendanceTable,
  SessionCard,
} from '../../shared/attendance'
import { attendanceApi, subjectsApi, classroomsApi, timetableApi } from '../../services/api'
import { getAttendanceSocket } from '../../services/socket'
import { useSystemConfig } from '../system/SystemConfigContext'
import { requestDeviceLocation } from '../../shared/utils/geolocation'

function toLocalDateTimeInput(epochMs: number): string {
  const d = new Date(epochMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function FacultyLiveSessionPage() {
  const { config } = useSystemConfig()
  const { id: paramSessionId } = useParams()
  const navigate = useNavigate()

  const [sessions, setSessions] = useState<any[]>([])
  const [selectedSession, setSelectedSession] = useState<any | null>(null)
  const [records, setRecords] = useState<any[]>([])
  const [roster, setRoster] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Dropdown sources for New Session modal
  const [subjects, setSubjects] = useState<any[]>([])
  const [classrooms, setClassrooms] = useState<any[]>([])
  const [timetableSlots, setTimetableSlots] = useState<any[]>([])

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [manualTarget, setManualTarget] = useState<any | null>(null)
  const [correctTarget, setCorrectTarget] = useState<any | null>(null)
  const [modalStatus, setModalStatus] = useState('present')
  const [modalReason, setModalReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [lifecycleAction, setLifecycleAction] = useState<'start' | 'pause' | 'resume' | 'end' | null>(null)
  const selectedSessionIdRef = useRef<string | null>(null)
  selectedSessionIdRef.current = selectedSession?._id || selectedSession?.id || null
  const [createError, setCreateError] = useState<string | null>(null)
  const [gpsNotice, setGpsNotice] = useState<string | null>(null)
  const [isDetectingGps, setIsDetectingGps] = useState(false)
  // Tracks whether the faculty's live GPS has been captured for this modal session
  const [liveGpsCaptured, setLiveGpsCaptured] = useState(false)

  const [createForm, setCreateForm] = useState({
    subjectId: '',
    classroomId: '',
    timetableEntryId: '',
    section: '',
    startTime: toLocalDateTimeInput(Date.now() - 60000),
    endTime: toLocalDateTimeInput(Date.now() + 50 * 60000),
    lateWindowMinutes: '10',
    geofenceRadius: '40',
    latitude: String(config.defaultCampusLatitude),
    longitude: String(config.defaultCampusLongitude),
    qrRotationInterval: '45',
    geofenceEnabled: true,
    qrEnabled: true,
    faceVerificationEnabled: false,
    autoStart: true,
  })

  const loadSessionDetail = useCallback(async (sid: string) => {
    try {
      const [sRes, recRes] = await Promise.all([
        attendanceApi.getSession(sid),
        attendanceApi.getSessionRecords(sid),
      ])
      if (sRes.success) setSelectedSession(sRes.data)
      if (recRes.success) {
        setRecords(recRes.data.records || [])
        setRoster(recRes.data.enrolledRoster || [])
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load session records')
    }
  }, [])

  const loadAll = useCallback(async (isSilent?: unknown) => {
    const silent = isSilent === true
    if (!silent) setIsLoading(true)
    try {
      const [sessRes, subRes, roomRes, ttRes] = await Promise.all([
        attendanceApi.listSessions(),
        subjectsApi.getMy(),
        classroomsApi.list(),
        timetableApi.getMy(),
      ])
      if (sessRes.success) {
        const list = sessRes.data || []
        setSessions(list)
        const currentId = selectedSessionIdRef.current
        const target =
          (paramSessionId && list.find((s: any) => (s._id || s.id) === paramSessionId)) ||
          (silent && currentId && list.find((s: any) => (s._id || s.id) === currentId)) ||
          list.find((s: any) => s.status === 'active' || s.status === 'paused' || s.status === 'scheduled') ||
          list[0] ||
          null
        setSelectedSession(target)
        const targetId = target?._id || target?.id || null
        if (targetId && (!silent || targetId !== currentId)) {
          await loadSessionDetail(targetId)
        }
      }
      if (subRes.success) setSubjects(subRes.data || [])
      if (roomRes.success) setClassrooms(roomRes.data || [])
      if (ttRes.success) setTimetableSlots(ttRes.data || [])
    } catch (err: any) {
      if (!silent) toast.error(err.response?.data?.message || 'Failed to load attendance workspace')
    } finally {
      if (!silent) setIsLoading(false)
    }
  }, [paramSessionId, loadSessionDetail])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Real-time Socket.IO subscription & visibility sync for Faculty Monitor
  useEffect(() => {
    const sid = selectedSession?._id || selectedSession?.id || null
    const sock = getAttendanceSocket()

    const syncNow = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      loadAll(true)
      const currentId = selectedSessionIdRef.current
      if (currentId) loadSessionDetail(currentId)
    }

    window.addEventListener('focus', syncNow)
    document.addEventListener('visibilitychange', syncNow)
    const pollTimer = window.setInterval(syncNow, 10000)

    if (!sock) {
      return () => {
        window.removeEventListener('focus', syncNow)
        document.removeEventListener('visibilitychange', syncNow)
        window.clearInterval(pollTimer)
      }
    }

    if (sid) {
      sock.emit('join-session', sid, (ack: any) => {
        if (ack && !ack.ok) {
          toast.error(ack.message || 'Live socket subscription denied')
        }
      })
    }

    const onMarked = (payload: any) => {
      if (!sid || payload.sessionId !== sid) return
      setRecords((prev) => {
        const exists = prev.some((r) => (r._id || r.id) === (payload.record?._id || payload.record?.id))
        return exists ? prev : [payload.record, ...prev]
      })
      if (payload.stats) {
        setSelectedSession((prev: any) => (prev ? { ...prev, stats: payload.stats } : prev))
        setSessions((prev) =>
          prev.map((s) => ((s._id || s.id) === sid ? { ...s, stats: payload.stats } : s))
        )
      }
      toast.success(`${payload.record?.studentId?.name || 'Student'} checked in (${payload.record?.status})`)
    }

    const onCorrected = (payload: any) => {
      if (!sid || payload.sessionId !== sid) return
      loadSessionDetail(sid)
    }

    const onLifecycleSocket = (payload?: any) => {
      loadAll(true)
      const currentId = selectedSessionIdRef.current
      if (currentId && (!payload?.sessionId || payload.sessionId === currentId)) {
        loadSessionDetail(currentId)
      }
    }

    sock.on('attendance:marked', onMarked)
    sock.on('attendance:corrected', onCorrected)
    sock.on('session:started', onLifecycleSocket)
    sock.on('session:created', onLifecycleSocket)
    sock.on('session:paused', onLifecycleSocket)
    sock.on('session:resumed', onLifecycleSocket)
    sock.on('session:closed', onLifecycleSocket)
    sock.on('connect', onLifecycleSocket)

    return () => {
      window.removeEventListener('focus', syncNow)
      document.removeEventListener('visibilitychange', syncNow)
      window.clearInterval(pollTimer)
      sock.off('attendance:marked', onMarked)
      sock.off('attendance:corrected', onCorrected)
      sock.off('session:started', onLifecycleSocket)
      sock.off('session:created', onLifecycleSocket)
      sock.off('session:paused', onLifecycleSocket)
      sock.off('session:resumed', onLifecycleSocket)
      sock.off('session:closed', onLifecycleSocket)
      sock.off('connect', onLifecycleSocket)
      if (sid) sock.emit('leave-session', sid)
    }
  }, [selectedSession?._id, selectedSession?.id, loadSessionDetail, loadAll])

  const openCreateModal = () => {
    setCreateError(null)
    setGpsNotice(null)
    setLiveGpsCaptured(false)
    const now = Date.now()
    const defaultSlot = timetableSlots[0]
    const defaultSubId = defaultSlot?.subject?._id || defaultSlot?.subject || subjects[0]?._id || subjects[0]?.id || ''
    const defaultRoomId = defaultSlot?.classroom?._id || defaultSlot?.classroom || ''
    const defaultRoom = classrooms.find((c) => (c._id || c.id) === defaultRoomId)
    setCreateForm({
      subjectId: defaultSubId,
      classroomId: defaultRoomId,
      timetableEntryId: '',
      section: defaultSlot?.section || 'CS-5A',
      startTime: toLocalDateTimeInput(now - 60000),
      endTime: toLocalDateTimeInput(now + 50 * 60000),
      lateWindowMinutes: '10',
      geofenceRadius: defaultRoom ? String(Math.min(40, Number(defaultRoom.geofenceRadius || 40))) : '40',
      latitude: String(defaultRoom?.latitude ?? config.defaultCampusLatitude),
      longitude: String(defaultRoom?.longitude ?? config.defaultCampusLongitude),
      qrRotationInterval: '45',
      geofenceEnabled: true,
      qrEnabled: true,
      faceVerificationEnabled: false,
      autoStart: true,
    })
    setIsCreateOpen(true)
    // Auto-detect live GPS immediately when modal opens (silent mode — no toast spam)
    // A short delay lets the modal render first so the map is ready when coords arrive
    setTimeout(() => detectFacultyGps(true), 300)
  }

  const getSelectedAnchorCoords = () => {
    const rm = classrooms.find((c) => (c._id || c.id) === createForm.classroomId)
    return {
      lat: Number(rm?.latitude ?? config.defaultCampusLatitude),
      lng: Number(rm?.longitude ?? config.defaultCampusLongitude),
      label: rm ? `Room ${rm.roomNumber}` : config.campusLocation || 'Campus',
    }
  }

  // Shared GPS detector — called on modal open AND when faculty clicks "Detect My GPS".
  // `silent` = true suppresses the toast (used during auto-detection on modal open).
  const detectFacultyGps = (silent = false) => {
    setGpsNotice(null)
    const anchor = getSelectedAnchorCoords()
    if (!navigator.geolocation) {
      setGpsNotice(`Browser Geolocation API unavailable. Using ${anchor.label} anchor; click map to fine-tune.`)
      return
    }
    setIsDetectingGps(true)
    setLiveGpsCaptured(false)
    requestDeviceLocation(
      (pos) => {
        setIsDetectingGps(false)
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        const accuracy = Math.round(pos.coords.accuracy || 0)

        // Guard against very coarse regional IP fallback (>2500m)
        if (accuracy > 2500) {
          setGpsNotice(
            `Browser reported coarse network/IP location (±${accuracy}m accuracy — common desktop ISP fallback). Kept ${anchor.label} anchor (${anchor.lat.toFixed(5)}, ${anchor.lng.toFixed(5)}); click the map to pin your exact classroom or retry from mobile GPS.`
          )
          setCreateForm((p) => ({
            ...p,
            latitude: String(anchor.lat),
            longitude: String(anchor.lng),
          }))
          setLiveGpsCaptured(false)
          return
        }

        setCreateForm((p) => ({
          ...p,
          latitude: String(lat),
          longitude: String(lng),
        }))
        setLiveGpsCaptured(true)
        if (!silent) toast.success(`GPS pinned to your live location (±${accuracy}m)`)
        else setGpsNotice(`📍 Live GPS detected: ±${accuracy}m accuracy. You can adjust by clicking the map below.`)
      },
      (geoErr) => {
        setIsDetectingGps(false)
        setLiveGpsCaptured(false)
        if (typeof window !== 'undefined' && !window.isSecureContext) {
          setGpsNotice(
            `Mobile browsers block GPS on plain http:// LAN links. Keep ${anchor.label} anchor, tap the map to pin your classroom, or use start-mobile.bat (https://<laptop-ip>:5173).`
          )
        } else {
          setGpsNotice(
            `Location permission denied or timed out (${geoErr.message || 'GPS unavailable'}). Using ${anchor.label} anchor; click map to adjust.`
          )
        }
      }
    )
  }

  const handleDetectFacultyGps = () => detectFacultyGps(false)

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateError(null)
    const radiusVal = Number(createForm.geofenceRadius)
    if (Number.isNaN(radiusVal) || radiusVal < 5 || radiusVal > 40) {
      const msg = 'Geofence radius must be between 5m and 40m (maximum 40m).'
      setCreateError(msg)
      toast.error(msg)
      return
    }
    setIsSubmitting(true)
    try {
      const res = await attendanceApi.createSession({
        ...createForm,
        timetableEntryId: createForm.timetableEntryId || undefined,
        lateWindowMinutes: Number(createForm.lateWindowMinutes),
        geofenceRadius: radiusVal,
        latitude: Number(createForm.latitude),
        longitude: Number(createForm.longitude),
        qrRotationInterval: Number(createForm.qrRotationInterval),
        startTime: new Date(createForm.startTime).toISOString(),
        endTime: new Date(createForm.endTime).toISOString(),
      })
      if (res.success && res.data) {
        toast.success(`Session ${res.data.sessionCode} created!`)
        setIsCreateOpen(false)
        navigate(`/faculty/sessions/${res.data._id || res.data.id}`)
        loadAll()
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Failed to create session'
      setCreateError(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleLifecycle = async (action: 'start' | 'pause' | 'resume' | 'end') => {
    if (!selectedSession || lifecycleAction) return
    const sid = selectedSession._id || selectedSession.id
    setLifecycleAction(action)
    try {
      const res =
        action === 'start'
          ? await attendanceApi.startSession(sid)
          : action === 'pause'
          ? await attendanceApi.pauseSession(sid)
          : action === 'resume'
          ? await attendanceApi.resumeSession(sid)
          : await attendanceApi.endSession(sid, true)
      if (res.success) {
        if (res.data) {
          setSelectedSession(res.data)
          setSessions((prev) => prev.map((s) => ((s._id || s.id) === sid ? res.data : s)))
        }
        toast.success(`Session ${action === 'end' ? 'ended' : action + 'ed'}!`)
        await Promise.all([loadSessionDetail(sid), loadAll(true)])
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Status transition failed')
    } finally {
      setLifecycleAction(null)
    }
  }

  const handleManualOrCorrect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modalReason.trim()) {
      toast.error('Please enter a documented reason for the audit log.')
      return
    }
    setIsSubmitting(true)
    try {
      const sid = selectedSession._id || selectedSession.id
      if (manualTarget) {
        await attendanceApi.manualMark({
          sessionId: sid,
          studentId: manualTarget._id || manualTarget.id,
          status: modalStatus,
          reason: modalReason.trim(),
        })
        toast.success('Manual attendance recorded & logged')
        setManualTarget(null)
      } else if (correctTarget) {
        await attendanceApi.correctRecord(correctTarget._id || correctTarget.id, {
          newStatus: modalStatus,
          reason: modalReason.trim(),
        })
        toast.success('Attendance status updated & audited')
        setCorrectTarget(null)
      }
      await loadSessionDetail(sid)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Operation failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) return <LoadingSkeleton rows={6} />

  const room = selectedSession?.classroomId
  const sid = selectedSession?._id || selectedSession?.id

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Attendance Session Console"
        subtitle="Manage GPS geofencing, rotating QR challenge tokens, real-time roster check-ins & audit corrections."
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton size="sm" onClick={() => navigate('/faculty/history')} icon={<History className="w-3.5 h-3.5" />}>
              History
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={loadAll} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </SecondaryButton>
            <PrimaryButton size="sm" onClick={openCreateModal} icon={<Plus className="w-4 h-4" />}>
              New Session
            </PrimaryButton>
          </div>
        }
      />

      {!selectedSession ? (
        <EmptyState
          title="No Live Sessions"
          action={{ label: 'Create Attendance Session', onClick: openCreateModal, icon: <Plus className="w-4 h-4" /> }}
        />
      ) : (
        <>
          {/* Quick Session Switcher */}
          {sessions.length > 1 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {sessions.slice(0, 3).map((s) => (
                <SessionCard
                  key={s._id || s.id}
                  session={s}
                  actionLabel={(s._id || s.id) === sid ? 'Currently Viewing' : 'Monitor Session'}
                  onClick={() => {
                    navigate(`/faculty/sessions/${s._id || s.id}`)
                    setSelectedSession(s)
                    loadSessionDetail(s._id || s.id)
                  }}
                />
              ))}
            </div>
          )}

          {/* Session Control Header */}
          <GlassCard className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-xs font-extrabold text-emerald-700">
                  {selectedSession.sessionCode}
                </span>
                <AttendanceStatusBadge status={selectedSession.status} />
                <span className="text-xs font-semibold text-[#64748B]">
                  Section {selectedSession.section} • Room {room?.roomNumber}
                </span>
              </div>
              <h2 className="text-xl font-extrabold text-[#172033]">
                {selectedSession.subjectId?.code} — {selectedSession.subjectId?.name}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <SessionTimer
                endTime={selectedSession.endTime}
                lateWindowEnd={selectedSession.lateWindowEnd}
                status={selectedSession.status}
              />

              {selectedSession.status === 'scheduled' && (
                <PrimaryButton
                  size="sm"
                  onClick={() => handleLifecycle('start')}
                  isLoading={lifecycleAction === 'start'}
                  disabled={Boolean(lifecycleAction)}
                  icon={<Play className="w-3.5 h-3.5" />}
                >
                  Start Session
                </PrimaryButton>
              )}
              {selectedSession.status === 'active' && (
                <>
                  <SecondaryButton
                    size="sm"
                    onClick={() => handleLifecycle('pause')}
                    isLoading={lifecycleAction === 'pause'}
                    disabled={Boolean(lifecycleAction)}
                    icon={<Pause className="w-3.5 h-3.5" />}
                  >
                    Pause
                  </SecondaryButton>
                  <PrimaryButton
                    variant="danger"
                    size="sm"
                    onClick={() => handleLifecycle('end')}
                    isLoading={lifecycleAction === 'end'}
                    disabled={Boolean(lifecycleAction)}
                    icon={<Square className="w-3.5 h-3.5" />}
                  >
                    End Session
                  </PrimaryButton>
                </>
              )}
              {selectedSession.status === 'paused' && (
                <>
                  <PrimaryButton
                    size="sm"
                    onClick={() => handleLifecycle('resume')}
                    isLoading={lifecycleAction === 'resume'}
                    disabled={Boolean(lifecycleAction)}
                    icon={<Play className="w-3.5 h-3.5" />}
                  >
                    Resume
                  </PrimaryButton>
                  <PrimaryButton
                    variant="danger"
                    size="sm"
                    onClick={() => handleLifecycle('end')}
                    isLoading={lifecycleAction === 'end'}
                    disabled={Boolean(lifecycleAction)}
                    icon={<Square className="w-3.5 h-3.5" />}
                  >
                    End Session
                  </PrimaryButton>
                </>
              )}
            </div>
          </GlassCard>

          <AttendanceProgress stats={selectedSession.stats} totalEnrolled={roster.length} />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-5">
              <QRDisplay
                sessionId={sid}
                sessionCode={selectedSession.sessionCode}
                status={selectedSession.status}
                qrEnabled={selectedSession.qrEnabled}
                rotationInterval={selectedSession.qrRotationInterval}
                attendanceCount={(selectedSession.stats?.present || 0) + (selectedSession.stats?.late || 0)}
              />

              {(selectedSession.sessionLatitude || room?.latitude) && (selectedSession.sessionLongitude || room?.longitude) && (
                <LocationVerificationCard
                  classroomName={room?.roomNumber || 'Session Pin'}
                  classroomLat={Number(selectedSession.sessionLatitude ?? room.latitude)}
                  classroomLng={Number(selectedSession.sessionLongitude ?? room.longitude)}
                  radiusMeters={Math.min(40, Number(selectedSession.geofenceRadius || room?.geofenceRadius || 40))}
                  heightClass="h-48"
                />
              )}
            </div>

            <div className="lg:col-span-7">
              <LiveAttendanceTable
                records={records}
                roster={roster}
                onManualMark={(stu) => {
                  setManualTarget(stu)
                  setCorrectTarget(null)
                  setModalStatus('present')
                  setModalReason('')
                }}
                onCorrect={(rec) => {
                  setCorrectTarget(rec)
                  setManualTarget(null)
                  setModalStatus(rec.status)
                  setModalReason('')
                }}
              />
            </div>
          </div>
        </>
      )}

      {/* New Session Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Launch Attendance Session"
        description="Configure time window, classroom geofence radius & rotating QR interval."
        maxWidth="lg"
      >
        {createError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
            <span>{createError}</span>
          </div>
        )}
        <form onSubmit={handleCreateSession} className="space-y-4">
          {timetableSlots.length > 0 && (
            <SelectInput
              label="Quick-Fill From Teaching Timetable (Optional)"
              value={createForm.timetableEntryId}
              placeholder="Custom / Manual Selection"
              onChange={(e) => {
                const slot = timetableSlots.find((t) => (t._id || t.id) === e.target.value)
                if (slot) {
                  const slotRoom = classrooms.find((c) => (c._id || c.id) === (slot.classroom?._id || slot.classroom))
                  setCreateForm((p) => ({
                    ...p,
                    timetableEntryId: e.target.value,
                    subjectId: slot.subject?._id || p.subjectId,
                    classroomId: slot.classroom?._id || p.classroomId,
                    section: slot.section || p.section,
                    geofenceRadius: String(Math.min(40, Number(slotRoom?.geofenceRadius || p.geofenceRadius || 40))),
                    latitude: String(slotRoom?.latitude ?? p.latitude),
                    longitude: String(slotRoom?.longitude ?? p.longitude),
                  }))
                } else {
                  setCreateForm((p) => ({ ...p, timetableEntryId: '' }))
                }
              }}
              options={timetableSlots.map((t) => ({
                value: t._id || t.id,
                label: `${t.weekday} ${t.startTime}-${t.endTime} • ${t.subject?.code} (${t.section}, Room ${t.classroom?.roomNumber})`,
              }))}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectInput
              label="Assigned Subject"
              placeholder="Select Subject"
              value={createForm.subjectId}
              onChange={(e) => {
                const subId = e.target.value
                const matchSlot = timetableSlots.find((t) => (t.subject?._id || t.subject) === subId)
                const slotRoomId = matchSlot?.classroom?._id || matchSlot?.classroom || ''
                const slotRoom = classrooms.find((c) => (c._id || c.id) === slotRoomId)
                setCreateForm((p) => ({
                  ...p,
                  subjectId: subId,
                  classroomId: slotRoomId || p.classroomId,
                  section: matchSlot?.section || p.section || 'CS-5A',
                  geofenceRadius: slotRoom
                    ? String(Math.min(40, Number(slotRoom.geofenceRadius || 40)))
                    : p.geofenceRadius,
                  latitude: liveGpsCaptured ? p.latitude : (slotRoom?.latitude ? String(slotRoom.latitude) : p.latitude),
                  longitude: liveGpsCaptured ? p.longitude : (slotRoom?.longitude ? String(slotRoom.longitude) : p.longitude),
                }))
              }}
              options={subjects.map((s) => ({ value: s._id || s.id, label: `${s.code} • ${s.name}` }))}
              required
            />
            <SelectInput
              label="Classroom"
              placeholder="Select Classroom"
              value={createForm.classroomId}
              onChange={(e) => {
                const rm = classrooms.find((c) => (c._id || c.id) === e.target.value)
                setCreateForm((p) => ({
                  ...p,
                  classroomId: e.target.value,
                  geofenceRadius: String(Math.min(40, Number(rm?.geofenceRadius || 40))),
                  // Preserve live GPS if already captured; only fall back to classroom coords when not
                  latitude: liveGpsCaptured ? p.latitude : String(rm?.latitude ?? config.defaultCampusLatitude),
                  longitude: liveGpsCaptured ? p.longitude : String(rm?.longitude ?? config.defaultCampusLongitude),
                }))
              }}
              options={classrooms.map((c) => ({ value: c._id || c.id, label: `${c.roomNumber} (${c.building})` }))}
              required
            />
            <FormInput
              label="Section"
              placeholder="Enter Section (e.g. CS-3A)"
              value={createForm.section}
              onChange={(e) => setCreateForm((p) => ({ ...p, section: e.target.value.toUpperCase() }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormInput
              label="Session Start Time"
              type="datetime-local"
              value={createForm.startTime}
              onChange={(e) => setCreateForm((p) => ({ ...p, startTime: e.target.value }))}
              required
            />
            <FormInput
              label="On-Time Closing Time"
              type="datetime-local"
              value={createForm.endTime}
              onChange={(e) => setCreateForm((p) => ({ ...p, endTime: e.target.value }))}
              required
            />
            <FormInput
              label="Late Window (mins after close)"
              type="number"
              min="0"
              max="60"
              value={createForm.lateWindowMinutes}
              onChange={(e) => setCreateForm((p) => ({ ...p, lateWindowMinutes: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormInput
              label="Geofence Radius (meters, max 40m)"
              type="number"
              min="5"
              max="40"
              value={createForm.geofenceRadius}
              onChange={(e) => {
                const raw = e.target.value
                if (raw === '') {
                  setCreateForm((p) => ({ ...p, geofenceRadius: '' }))
                  return
                }
                const clamped = Math.min(40, Math.max(5, Number(raw) || 40))
                setCreateForm((p) => ({ ...p, geofenceRadius: String(clamped) }))
              }}
            />
            <FormInput
              label="QR Rotation Interval (seconds)"
              type="number"
              min="15"
              max="180"
              value={createForm.qrRotationInterval}
              onChange={(e) => setCreateForm((p) => ({ ...p, qrRotationInterval: e.target.value }))}
            />
          </div>

          {createForm.geofenceEnabled && (
            <div className="p-3.5 rounded-2xl bg-white/55 backdrop-blur-md border border-white/85 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#172033] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  Session Location Pin
                  {isDetectingGps && (
                    <span className="ml-1 text-blue-600 font-normal animate-pulse">
                      · Detecting live GPS…
                    </span>
                  )}
                  {liveGpsCaptured && !isDetectingGps && (
                    <span className="ml-1 text-emerald-600 font-normal">· Live GPS ✓</span>
                  )}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setGpsNotice(null)
                      setLiveGpsCaptured(false)
                      const anchor = getSelectedAnchorCoords()
                      setCreateForm((p) => ({ ...p, latitude: String(anchor.lat), longitude: String(anchor.lng) }))
                    }}
                    className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100"
                  >
                    Snap to Room / Campus
                  </button>
                  <button
                    type="button"
                    onClick={handleDetectFacultyGps}
                    disabled={isDetectingGps}
                    className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold hover:bg-blue-100 flex items-center gap-1 disabled:opacity-60"
                  >
                    <Compass className="w-3 h-3" /> {isDetectingGps ? 'Detecting...' : 'Re-detect My GPS'}
                  </button>
                </div>
              </div>

              {/* Auto-detection loading indicator */}
              {isDetectingGps && (
                <div className="p-2.5 rounded-xl bg-blue-50/90 border border-blue-200 text-[11px] text-blue-800 flex items-center gap-2">
                  <Compass className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  Requesting live location from your device… please allow GPS access if prompted.
                </div>
              )}

              {gpsNotice && !isDetectingGps && (
                <div className={`p-2.5 rounded-xl border text-[11px] ${liveGpsCaptured ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900' : 'bg-amber-50/90 border-amber-200 text-amber-900'}`}>
                  {gpsNotice}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <FormInput
                  label="Latitude"
                  type="number"
                  step="0.000001"
                  value={createForm.latitude}
                  onChange={(e) => setCreateForm((p) => ({ ...p, latitude: e.target.value }))}
                />
                <FormInput
                  label="Longitude"
                  type="number"
                  step="0.000001"
                  value={createForm.longitude}
                  onChange={(e) => setCreateForm((p) => ({ ...p, longitude: e.target.value }))}
                />
              </div>

              <LocationVerificationCard
                classroomName={
                  classrooms.find((c) => (c._id || c.id) === createForm.classroomId)?.roomNumber || config.campusLocation || 'Campus'
                }
                classroomLat={Number(createForm.latitude) || config.defaultCampusLatitude}
                classroomLng={Number(createForm.longitude) || config.defaultCampusLongitude}
                radiusMeters={Math.min(40, Number(createForm.geofenceRadius) || 40)}
                heightClass="h-44"
                onPickLocation={(lat, lng) => {
                  setGpsNotice(null)
                  setCreateForm((p) => ({ ...p, latitude: String(lat), longitude: String(lng) }))
                }}
              />
            </div>
          )}

          <div className="space-y-2">
            <span className="block text-xs font-bold text-[#172033]">Attendance Verification Mode</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setCreateForm((p) => ({ ...p, qrEnabled: true, geofenceEnabled: false }))}
                className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                  createForm.qrEnabled && !createForm.geofenceEnabled
                    ? 'bg-violet-50 border-violet-400 text-violet-900 shadow-xs'
                    : 'bg-white/70 border-slate-200 text-[#64748B] hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <QrCode className="w-3.5 h-3.5 text-violet-600" /> Dynamic QR Only
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">Instant classroom scan check-in</div>
              </button>

              <button
                type="button"
                onClick={() => setCreateForm((p) => ({ ...p, qrEnabled: true, geofenceEnabled: true }))}
                className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                  createForm.qrEnabled && createForm.geofenceEnabled
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900 shadow-xs'
                    : 'bg-white/70 border-slate-200 text-[#64748B] hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> QR + GPS (Dual)
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">Dynamic QR + ≤40m geofence</div>
              </button>

              <button
                type="button"
                onClick={() => setCreateForm((p) => ({ ...p, qrEnabled: false, geofenceEnabled: true }))}
                className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                  !createForm.qrEnabled && createForm.geofenceEnabled
                    ? 'bg-blue-50 border-blue-400 text-blue-900 shadow-xs'
                    : 'bg-white/70 border-slate-200 text-[#64748B] hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" /> GPS Only
                </div>
                <div className="text-[10px] opacity-80 mt-0.5">Classroom proximity without QR</div>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-semibold text-[#172033]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={createForm.geofenceEnabled}
                onChange={(e) => setCreateForm((p) => ({ ...p, geofenceEnabled: e.target.checked }))}
              />
              Enable GPS Geofencing
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={createForm.qrEnabled}
                onChange={(e) => setCreateForm((p) => ({ ...p, qrEnabled: e.target.checked }))}
              />
              Enable Dynamic QR
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={createForm.faceVerificationEnabled}
                onChange={(e) => setCreateForm((p) => ({ ...p, faceVerificationEnabled: e.target.checked }))}
              />
              Require Face Verification
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={createForm.autoStart}
                onChange={(e) => setCreateForm((p) => ({ ...p, autoStart: e.target.checked }))}
              />
              Start Immediately
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <SecondaryButton type="button" size="sm" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              Create Session
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Manual Mark / Correction Modal */}
      <Modal
        isOpen={!!manualTarget || !!correctTarget}
        onClose={() => {
          setManualTarget(null)
          setCorrectTarget(null)
        }}
        title={
          manualTarget
            ? `Manual Attendance • ${manualTarget.name}`
            : `Correct Attendance • ${correctTarget?.studentId?.name}`
        }
        description="Every manual change is permanently logged in the University Audit Trail."
        maxWidth="sm"
      >
        <form onSubmit={handleManualOrCorrect} className="space-y-4">
          <SelectInput
            label="Attendance Status"
            value={modalStatus}
            onChange={(e) => setModalStatus(e.target.value)}
            options={[
              { value: 'present', label: 'Present' },
              { value: 'late', label: 'Late' },
              { value: 'absent', label: 'Absent' },
              { value: 'excused', label: 'Excused (Approved Leave)' },
              { value: 'rejected', label: 'Rejected' },
            ]}
          />
          <FormInput
            label="Documented Audit Reason"
            value={modalReason}
            onChange={(e) => setModalReason(e.target.value)}
            placeholder="e.g. Device GPS failure inside room / Medical excuse"
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton
              type="button"
              size="sm"
              onClick={() => {
                setManualTarget(null)
                setCorrectTarget(null)
              }}
            >
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={isSubmitting}>
              Save &amp; Log Audit
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  )
}
