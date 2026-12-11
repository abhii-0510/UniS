import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Users,
  Clock,
  MapPin,
  Play,
  CheckCircle2,
  ArrowRight,
  Radio,
  Plus,
} from 'lucide-react'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { useAuth } from '../auth/AuthContext'
import { attendanceApi, subjectsApi, timetableApi } from '../../services/api'
import { getAttendanceSocket } from '../../services/socket'
import { SessionCard } from '../../shared/attendance'

export function FacultyDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [sessions, setSessions] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [timetable, setTimetable] = useState<any[]>([])

  useEffect(() => {
    let activeFlag = true

    async function load() {
      try {
        const [sessRes, subRes, ttRes] = await Promise.all([
          attendanceApi.listSessions(),
          subjectsApi.getMy(),
          timetableApi.getMy(),
        ])
        if (!activeFlag) return
        if (sessRes.success) setSessions(sessRes.data || [])
        if (subRes.success) setSubjects(subRes.data || [])
        if (ttRes.success) setTimetable(ttRes.data || [])
      } catch (_e) {}
    }

    async function syncSessions() {
      try {
        const sessRes = await attendanceApi.listSessions()
        if (activeFlag && sessRes.success) setSessions(sessRes.data || [])
      } catch (_e) {}
    }

    load()

    const syncIfVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      syncSessions()
    }

    window.addEventListener('focus', syncIfVisible)
    document.addEventListener('visibilitychange', syncIfVisible)
    const pollTimer = window.setInterval(syncIfVisible, 10000)

    const sock = getAttendanceSocket()
    if (sock) {
      sock.on('session:started', syncSessions)
      sock.on('session:created', syncSessions)
      sock.on('session:paused', syncSessions)
      sock.on('session:resumed', syncSessions)
      sock.on('session:closed', syncSessions)
      sock.on('attendance:marked', syncSessions)
      sock.on('connect', syncSessions)
    }

    return () => {
      activeFlag = false
      window.removeEventListener('focus', syncIfVisible)
      document.removeEventListener('visibilitychange', syncIfVisible)
      window.clearInterval(pollTimer)
      if (sock) {
        sock.off('session:started', syncSessions)
        sock.off('session:created', syncSessions)
        sock.off('session:paused', syncSessions)
        sock.off('session:resumed', syncSessions)
        sock.off('session:closed', syncSessions)
        sock.off('attendance:marked', syncSessions)
        sock.off('connect', syncSessions)
      }
    }
  }, [])

  const activeSession = sessions.find((s) => s.status === 'active' || s.status === 'paused')
  const scheduledSession = sessions.find((s) => s.status === 'scheduled')
  const focusSession = activeSession || scheduledSession || sessions[0]

  const totalPresent = sessions.reduce((sum, s) => sum + (s.stats?.present || 0), 0)
  const totalLate = sessions.reduce((sum, s) => sum + (s.stats?.late || 0), 0)
  const totalAbsent = sessions.reduce((sum, s) => sum + (s.stats?.absent || 0), 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172033] tracking-tight">
            Good Morning, {user?.name || 'Faculty'}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            {user?.department || 'Faculty Portal'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SecondaryButton size="sm" onClick={() => navigate('/faculty/history')}>
            Session History
          </SecondaryButton>
          <PrimaryButton
            size="sm"
            variant="violet"
            onClick={() => navigate('/faculty/live-session')}
            icon={<Plus className="w-4 h-4" />}
          >
            Open Live Console
          </PrimaryButton>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Live / Scheduled Sessions"
          value={sessions.filter((s) => s.status === 'active' || s.status === 'scheduled').length}
          icon={Radio}
          color="violet"
          subtitle={`${sessions.length} total sessions`}
        />
        <StatCard title="Verified Present" value={totalPresent} icon={CheckCircle2} color="emerald" />
        <StatCard title="Late Check-Ins" value={totalLate} icon={Clock} color="amber" />
        <StatCard title="Marked Absent" value={totalAbsent} icon={Users} color="rose" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6">
          {focusSession ? (
            <div className="space-y-3">
              <GlassCard className="p-6 border-violet-200/70 bg-gradient-to-br from-white/95 via-violet-50/20 to-emerald-50/20 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-[#172033]">Smart Attendance Control</h3>
                    <p className="text-xs text-[#64748B]">
                      {focusSession.subjectId?.code} • Section {focusSession.section} • Room {focusSession.classroomId?.roomNumber}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-violet-100 text-violet-700 capitalize">
                    {focusSession.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                  <div className="p-3 rounded-2xl bg-blue-50/80 border border-blue-200 text-blue-700 font-bold">
                    Geofence: {focusSession.geofenceRadius}m
                  </div>
                  <div className="p-3 rounded-2xl bg-violet-50/80 border border-violet-200 text-violet-700 font-bold">
                    QR: {focusSession.qrRotationInterval}s Rotate
                  </div>
                  <div className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-emerald-700 font-bold">
                    Present: {(focusSession.stats?.present || 0) + (focusSession.stats?.late || 0)}
                  </div>
                </div>

                <PrimaryButton
                  variant="violet"
                  onClick={() => navigate(`/faculty/sessions/${focusSession._id || focusSession.id}`)}
                  icon={<Play className="w-4 h-4" />}
                  className="w-full"
                >
                  {focusSession.status === 'active' ? 'Monitor Live QR & Roster' : 'Open & Start Attendance Session'}
                </PrimaryButton>
              </GlassCard>
            </div>
          ) : (
            <GlassCard className="p-6 text-center space-y-3">
              <h3 className="text-base font-bold text-[#172033]">Launch Smart Attendance</h3>
              <p className="text-xs text-[#64748B]">Start a GPS-geofenced and rotating-QR session for your class.</p>
              <PrimaryButton variant="violet" onClick={() => navigate('/faculty/live-session')}>
                Go to Attendance Console
              </PrimaryButton>
            </GlassCard>
          )}
        </div>

        <div className="lg:col-span-6">
          <GlassCard className="p-5 h-full">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#172033]">Assigned Subjects ({subjects.length})</h3>
              <button
                onClick={() => navigate('/faculty/academic')}
                className="text-xs font-bold text-violet-700 hover:underline flex items-center gap-1"
              >
                All Subjects <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-2.5">
              {subjects.map((sub) => (
                <div
                  key={sub._id || sub.id}
                  onClick={() => navigate(`/faculty/subjects/${sub._id || sub.id}`)}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs cursor-pointer hover:border-violet-300"
                >
                  <div>
                    <span className="font-mono font-bold text-emerald-700 mr-2">{sub.code}</span>
                    <span className="font-bold text-[#172033]">{sub.name}</span>
                  </div>
                  <span className="text-[#64748B]">{sub.credits} Credits</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Recent / Today Timetable */}
      <GlassCard className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-[#172033]">Weekly Teaching Schedule Preview</h3>
          <button
            onClick={() => navigate('/faculty/teaching-timetable')}
            className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
          >
            Full Calendar <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {timetable.slice(0, 3).map((slot) => (
            <div key={slot._id || slot.id} className="p-4 rounded-2xl border bg-white/75 border-slate-200/80 text-xs space-y-1.5">
              <div className="flex justify-between font-bold">
                <span className="font-mono text-emerald-700">{slot.subject?.code} ({slot.section})</span>
                <span className="text-violet-700">{slot.weekday}</span>
              </div>
              <div className="text-sm font-bold text-[#172033]">{slot.subject?.name}</div>
              <div className="text-[#64748B] flex items-center gap-3">
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {slot.startTime}–{slot.endTime}</span>
                <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {slot.classroom?.roomNumber}</span>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {sessions.length > 0 && (
        <div>
          <h3 className="text-base font-bold text-[#172033] mb-3">Recent Attendance Sessions</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {sessions.slice(0, 3).map((s) => (
              <SessionCard
                key={s._id || s.id}
                session={s}
                actionLabel="Open Monitor"
                onClick={() => navigate(`/faculty/sessions/${s._id || s.id}`)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
