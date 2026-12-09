import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Radio, Users, CheckCircle2, ShieldAlert, Eye, RefreshCw, ScrollText } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { Modal } from '../../shared/ui/Modal'
import { LoadingSkeleton } from '../../shared/ui/States'
import { AttendanceStatusBadge, LiveAttendanceTable } from '../../shared/attendance'
import { attendanceApi } from '../../services/api'

export function AttendanceOversight() {
  const navigate = useNavigate()
  const [overview, setOverview] = useState<any>(null)
  const [sessions, setSessions] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [inspectSession, setInspectSession] = useState<any | null>(null)
  const [sessionRecords, setSessionRecords] = useState<any[]>([])
  const [sessionRoster, setSessionRoster] = useState<any[]>([])

  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      const [ovRes, sessRes] = await Promise.all([
        attendanceApi.getAdminOverview(),
        attendanceApi.listSessions(),
      ])
      if (ovRes.success) setOverview(ovRes.data)
      if (sessRes.success) setSessions(sessRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load oversight metrics')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openInspector = async (sess: any) => {
    setInspectSession(sess)
    try {
      const res = await attendanceApi.getSessionRecords(sess._id || sess.id)
      if (res.success) {
        setSessionRecords(res.data.records || [])
        setSessionRoster(res.data.enrolledRoster || [])
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load session records')
    }
  }

  if (isLoading && !overview) return <LoadingSkeleton rows={6} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Attendance Oversight"
        subtitle="Real-time monitoring across departments, geofenced rooms, verification risk flags, and audit trails."
        badge={`${overview?.activeSessionsCount ?? 0} Live Now`}
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton size="sm" onClick={loadData} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => navigate('/admin/audit-logs')} icon={<ScrollText className="w-3.5 h-3.5" />}>
              View Audit Logs
            </SecondaryButton>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Live Active Sessions"
          value={overview?.activeSessionsCount ?? 0}
          icon={Radio}
          color="emerald"
          subtitle={`${overview?.totalSessions ?? 0} total sessions`}
        />
        <StatCard
          title="Overall Turnout Rate"
          value={`${overview?.overallAttendanceRate ?? 0}%`}
          icon={CheckCircle2}
          color="blue"
          subtitle={`${overview?.totalAttendanceRecords ?? 0} verified records`}
        />
        <StatCard
          title="Completed Sessions"
          value={overview?.completedSessionsCount ?? 0}
          icon={Users}
          color="violet"
        />
        <StatCard
          title="Flagged / Needs Review"
          value={overview?.flaggedAttemptsCount ?? 0}
          icon={ShieldAlert}
          color={overview?.flaggedAttemptsCount ? 'amber' : 'emerald'}
          subtitle="Rule-based risk signals"
        />
      </div>

      <GlassCard className="p-5">
        <h3 className="text-base font-bold text-[#172033] mb-4">University Attendance Sessions</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-[#64748B] uppercase border-b border-slate-100">
              <tr>
                <th className="px-4 py-3">Session / Subject</th>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Classroom</th>
                <th className="px-4 py-3">Turnout</th>
                <th className="px-4 py-3">Security Mode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.map((s) => {
                const st = s.stats || {}
                return (
                  <tr key={s._id || s.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#172033]">
                        {s.subjectId?.code} • {s.subjectId?.name}
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {s.sessionCode} • Section {s.section}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{s.facultyId?.name}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-emerald-700">
                      Room {s.classroomId?.roomNumber} ({s.geofenceRadius}m)
                    </td>
                    <td className="px-4 py-3 text-xs font-bold">
                      <span className="text-emerald-700">{st.present || 0}P</span> /{' '}
                      <span className="text-amber-700">{st.late || 0}L</span> /{' '}
                      <span className="text-rose-700">{st.absent || 0}A</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                        {[s.geofenceEnabled && 'GPS', s.qrEnabled && 'Dynamic QR'].filter(Boolean).join(' + ')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <AttendanceStatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openInspector(s)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800"
                      >
                        <Eye className="w-3.5 h-3.5" /> Inspect
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <Modal
        isOpen={!!inspectSession}
        onClose={() => setInspectSession(null)}
        title={`Session Inspector • ${inspectSession?.sessionCode}`}
        description={`${inspectSession?.subjectId?.name} • Section ${inspectSession?.section}`}
        maxWidth="2xl"
      >
        <LiveAttendanceTable records={sessionRecords} roster={sessionRoster} />
      </Modal>
    </div>
  )
}
