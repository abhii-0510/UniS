import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Compass,
  ArrowRight,
} from 'lucide-react'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { useAuth } from '../auth/AuthContext'
import { useSystemConfig } from '../system/SystemConfigContext'
import { attendanceApi, timetableApi } from '../../services/api'
import { getAttendanceSocket } from '../../services/socket'
import { AttendanceStatusBadge } from '../../shared/attendance'

export function StudentDashboard() {
  const { user } = useAuth()
  const { config } = useSystemConfig()
  const navigate = useNavigate()

  const [summary, setSummary] = useState<any>(null)
  const [liveSession, setLiveSession] = useState<any | null>(null)
  const [todayClasses, setTodayClasses] = useState<any[]>([])

  useEffect(() => {
    let activeFlag = true

    async function loadInitial() {
      try {
        const [sumRes, sessRes, ttRes] = await Promise.all([
          attendanceApi.getMySummary(),
          attendanceApi.listSessions({ status: 'active' }),
          timetableApi.getMy(),
        ])
        if (!activeFlag) return
        if (sumRes.success) setSummary(sumRes.data)
        if (sessRes.success) {
          const active = (sessRes.data || []).find((s: any) => s.status === 'active') || null
          setLiveSession(active)
        }
        if (ttRes.success) {
          const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
          const today = dayNames[new Date().getDay()]
          const todaySlots = (ttRes.data || []).filter((t: any) => t.weekday === today)
          setTodayClasses(todaySlots.length > 0 ? todaySlots : (ttRes.data || []).slice(0, 3))
        }
      } catch (_e) {}
    }

    async function syncLive(includeSummary = false) {
      try {
        if (includeSummary) {
          const [sessRes, sumRes] = await Promise.all([
            attendanceApi.listSessions({ status: 'active' }),
            attendanceApi.getMySummary(),
          ])
          if (!activeFlag) return
          if (sessRes.success) {
            const active = (sessRes.data || []).find((s: any) => s.status === 'active') || null
            setLiveSession(active)
          }
          if (sumRes.success) setSummary(sumRes.data)
        } else {
          const sessRes = await attendanceApi.listSessions({ status: 'active' })
          if (!activeFlag) return
          if (sessRes.success) {
            const active = (sessRes.data || []).find((s: any) => s.status === 'active') || null
            setLiveSession(active)
          }
        }
      } catch (_e) {}
    }

    loadInitial()

    const syncIfVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      syncLive(false)
    }

    window.addEventListener('focus', syncIfVisible)
    document.addEventListener('visibilitychange', syncIfVisible)
    const pollTimer = window.setInterval(syncIfVisible, 8000)

    const sock = getAttendanceSocket()
    const onSessionOnly = () => syncLive(false)
    const onWithSummary = () => syncLive(true)

    if (sock) {
      sock.on('session:started', onSessionOnly)
      sock.on('session:resumed', onSessionOnly)
      sock.on('session:paused', onSessionOnly)
      sock.on('session:closed', onWithSummary)
      sock.on('attendance:marked', onWithSummary)
      sock.on('connect', onWithSummary)
    }

    return () => {
      activeFlag = false
      window.removeEventListener('focus', syncIfVisible)
      document.removeEventListener('visibilitychange', syncIfVisible)
      window.clearInterval(pollTimer)
      if (sock) {
        sock.off('session:started', onSessionOnly)
        sock.off('session:resumed', onSessionOnly)
        sock.off('session:paused', onSessionOnly)
        sock.off('session:closed', onWithSummary)
        sock.off('attendance:marked', onWithSummary)
        sock.off('connect', onWithSummary)
      }
    }
  }, [])

  const studentName = user?.name || 'Student'
  const department = user?.department || 'B.Tech CSE'
  const semester = user?.semester || 3
  const overallPct = summary?.overallPercentage ?? 100
  const atRiskSubjects = (summary?.subjects || []).filter((s: any) => s.atRisk)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172033] tracking-tight">
              Hi, {studentName}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
              {department} • Sem {semester}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            {config.universityName} • Smart Attendance Portal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            onClick={() => navigate('/student/report-card')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
          >
            <span>Report Card</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => navigate('/student/history')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-white border border-slate-200 text-[#172033] hover:border-emerald-300 shadow-xs"
          >
            <span>View Attendance History</span>
            <ArrowRight className="w-3.5 h-3.5 text-emerald-600" />
          </button>
        </div>
      </div>

      {/* Prominent Live Class & Mark Attendance Banner */}
      {liveSession ? (
        <div className="rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-600 to-[#047857] p-6 text-white shadow-xl shadow-emerald-600/20 relative overflow-hidden">
          <div className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-bold text-white mb-3">
                <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                Live Attendance Session ({liveSession.sessionCode})
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                {liveSession.subjectId?.name} ({liveSession.section})
              </h2>
              <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-emerald-100 mt-2 font-medium">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-300" />
                  {new Date(liveSession.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                  {new Date(liveSession.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-300" /> Room {liveSession.classroomId?.roomNumber} ({liveSession.geofenceRadius}m GPS)
                </span>
                <span>{liveSession.facultyId?.name}</span>
              </div>
            </div>

            <div>
              {liveSession.myRecord ? (
                <div className="px-6 py-3.5 rounded-full bg-white text-emerald-700 font-extrabold text-sm flex items-center gap-2 shadow-lg">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Marked ({liveSession.myRecord.status})</span>
                </div>
              ) : (
                <button
                  onClick={() => navigate('/student/mark-attendance')}
                  className="px-8 py-3.5 rounded-full bg-white text-emerald-800 hover:bg-emerald-50 font-extrabold text-sm flex items-center gap-2 shadow-lg transition-all hover:scale-105"
                >
                  <Compass className="w-5 h-5 text-emerald-600" />
                  <span>Mark Attendance Now</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <GlassCard className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-slate-200">
          <div>
            <h3 className="text-base font-bold text-[#172033]">No Active Attendance Session</h3>
          </div>
          <button
            onClick={() => navigate('/student/mark-attendance')}
            className="px-5 py-2.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs border border-emerald-200 hover:bg-emerald-100"
          >
            Open Mark Attendance
          </button>
        </GlassCard>
      )}

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Overall Attendance"
          value={`${overallPct}%`}
          icon={CheckCircle2}
          color={overallPct >= 75 ? 'emerald' : 'rose'}
          subtitle={overallPct >= 75 ? 'Above 75% minimum' : 'Below 75% threshold'}
        />
        <StatCard
          title="Classes Attended"
          value={`${summary?.attended ?? 0} / ${summary?.total ?? 0}`}
          icon={Calendar}
          color="blue"
          subtitle={`${summary?.late ?? 0} late check-in(s)`}
        />
        <StatCard
          title="Attendance Alerts"
          value={`${atRiskSubjects.length} Subject(s)`}
          icon={AlertTriangle}
          color={atRiskSubjects.length > 0 ? 'rose' : 'emerald'}
          subtitle={atRiskSubjects[0] ? `${atRiskSubjects[0].code} (${atRiskSubjects[0].percentage}%)` : 'All courses safe'}
        />
        <StatCard
          title="Upcoming / Today Slots"
          value={`${todayClasses.length} Classes`}
          icon={Clock}
          color="violet"
          subtitle="From Section Timetable"
        />
      </div>

      {atRiskSubjects.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/90 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <strong>Attention Required:</strong> Attendance in{' '}
            <strong>{atRiskSubjects.map((s: any) => `${s.name} (${s.percentage}%)`).join(', ')}</strong>{' '}
            is below the mandatory <strong>75%</strong> regulation threshold.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <GlassCard className="p-5 h-full">
            <h3 className="text-base font-bold text-[#172033] mb-3">Subject-wise Standing</h3>
            <div className="space-y-3">
              {(summary?.subjects || []).map((sub: any) => (
                <div
                  key={sub.subjectId}
                  className={`p-3 rounded-2xl border ${sub.atRisk ? 'bg-rose-50/40 border-rose-200' : 'bg-white/80 border-slate-200/70'}`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <div>
                      <span className="font-mono font-bold text-emerald-800 mr-2">{sub.code}</span>
                      <span className="font-bold text-[#172033]">{sub.name}</span>
                    </div>
                    <span className={`font-extrabold font-mono ${sub.atRisk ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {sub.attended}/{sub.total} ({sub.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${sub.atRisk ? 'bg-rose-500' : 'bg-emerald-500'}`}
                      style={{ width: `${sub.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>

        <div className="lg:col-span-5">
          <GlassCard className="p-5 h-full">
            <h3 className="text-base font-bold text-[#172033] mb-3">Recent Attendance Records</h3>
            <div className="space-y-2.5">
              {(summary?.recentRecords || []).length === 0 ? (
                <p className="text-xs text-[#64748B]">No recent check-ins recorded.</p>
              ) : (
                summary.recentRecords.slice(0, 5).map((r: any) => (
                  <div key={r._id || r.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-[#172033]">{r.subjectId?.code} • {r.subjectId?.name}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {new Date(r.markedAt).toLocaleDateString()} • {r.distanceFromClassroom !== null && r.distanceFromClassroom !== undefined ? `${r.distanceFromClassroom}m` : 'Manual'}
                      </div>
                    </div>
                    <AttendanceStatusBadge status={r.status} />
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
