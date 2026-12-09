import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Users,
  GraduationCap,
  Layers,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  UserPlus,
  PlusCircle,
  FileText,
  Clock,
  Radio,
  CheckCircle2,
  Database,
} from 'lucide-react'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton } from '../../shared/ui/States'
import {
  universityApi,
  analyticsApi,
  attendanceApi,
  aiApi,
  usersApi,
} from '../../services/api'
import { AddUserModal } from './components/AddUserModal'
import { useSystemConfig } from '../system/SystemConfigContext'

export function AdminDashboard() {
  const { config } = useSystemConfig()
  const navigate = useNavigate()
  const [univ, setUniv] = useState<any>(null)
  const [analytics, setAnalytics] = useState<any>(null)
  const [attOverview, setAttOverview] = useState<any>(null)
  const [activeSessions, setActiveSessions] = useState<any[]>([])
  const [riskSummary, setRiskSummary] = useState<any>(null)
  const [recentUsers, setRecentUsers] = useState<any[]>([])
  const [isAddUserOpen, setIsAddUserOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function loadData() {
      try {
        const [uRes, anRes, attOvRes, sessRes, riskRes, usersRes] = await Promise.all([
          universityApi.getOverview().catch(() => null),
          analyticsApi.getOverview().catch(() => null),
          attendanceApi.getAdminOverview().catch(() => null),
          attendanceApi.listSessions({ status: 'active' }).catch(() => null),
          aiApi.getRiskStudents().catch(() => null),
          usersApi.listUsers({ page: 1, limit: 5 }).catch(() => null),
        ])
        if (uRes?.success) setUniv(uRes.data)
        if (anRes?.success) setAnalytics(anRes.data)
        if (attOvRes?.success) setAttOverview(attOvRes.data)
        if (sessRes?.success) setActiveSessions(sessRes.data || [])
        if (riskRes?.success) setRiskSummary(riskRes.data)
        if (usersRes?.success) setRecentUsers(usersRes.users || [])
      } catch (err) {
        console.error('Error fetching admin dashboard data:', err)
      } finally {
        setIsLoading(false)
      }
    }
    loadData()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={6} />

  const weeklySeries = (analytics?.weeklyPatterns || [])
    .filter((w: any) => w.attendanceRate !== null)
    .map((w: any) => ({ day: w.shortDay, attendance: w.attendanceRate }))

  const overallRate = analytics?.kpis?.averageUniversityAttendance ?? attOverview?.overallAttendanceRate ?? 0
  const absentRate = Number(Math.max(0, 100 - overallRate).toFixed(1))
  const donutData = [
    { name: 'Present / Attended', value: overallRate > 0 ? overallRate : 1, color: '#10B981' },
    { name: 'Missed / Absent', value: overallRate > 0 ? absentRate : 0, color: '#E2E8F0' },
  ]

  const counts = univ?.counts || {
    totalStudents: univ?.totalStudents,
    totalFaculty: univ?.totalFaculty,
    departments: univ?.totalDepartments,
    programs: univ?.totalPrograms,
    subjects: univ?.totalSubjects,
    classrooms: univ?.totalClassrooms,
  }
  const atRiskTotal =
    (riskSummary?.distribution?.HIGH || 0) + (riskSummary?.distribution?.CRITICAL || 0)
  const peakDayRate =
    weeklySeries.length > 0 ? Math.max(...weeklySeries.map((d: any) => d.attendance)) : null

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172033] tracking-tight">
              Welcome Back, Admin
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" />{' '}
              {config.universityShortName === 'CAMPUS' || config.universityShortName === 'UNIS'
                ? 'System Online'
                : `${config.universityShortName} Online`}
            </span>
            {analytics?.includesSeedData && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                <Database className="w-3 h-3" /> Includes Campus Seed Data ({analytics?.dataSource})
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            University Attendance Intelligence • {config.universityName}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 border border-slate-200 shadow-xs text-xs font-semibold text-slate-700">
            <Radio className={`w-3.5 h-3.5 ${activeSessions.length > 0 ? 'text-emerald-600 animate-pulse' : 'text-slate-400'}`} />
            <span>{activeSessions.length} Active Attendance Session{activeSessions.length === 1 ? '' : 's'}</span>
          </div>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          title="Enrolled Students"
          value={counts.totalStudents ?? analytics?.kpis?.totalStudentsAnalyzed ?? 0}
          icon={Users}
          color="blue"
          subtitle={`Across ${counts.departments ?? 0} departments`}
        />

        <StatCard
          title="Registered Faculty"
          value={counts.totalFaculty ?? 0}
          icon={GraduationCap}
          color="violet"
          subtitle={`${counts.subjects ?? 0} active subjects`}
        />

        <StatCard
          title="Classrooms & Labs"
          value={counts.classrooms ?? 0}
          icon={Layers}
          color="emerald"
          subtitle="Geofenced & Monitored"
        />

        <StatCard
          title="High / Critical Risk"
          value={atRiskTotal}
          icon={AlertTriangle}
          color={atRiskTotal > 0 ? 'rose' : 'emerald'}
          subtitle="Rule-based threshold < 75%"
        />
      </div>

      {/* Analytics Section: Attendance Overview + Overall Donut + AI Insight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6">
          <GlassCard className="p-5 h-full flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-[#172033] tracking-tight">
                  Weekday Attendance Overview
                </h3>
                <p className="text-xs text-[#64748B]">Verified turnout across completed sessions</p>
              </div>
              {peakDayRate !== null && (
                <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  Peak: {peakDayRate}%
                </span>
              )}
            </div>

            {weeklySeries.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">
                No completed attendance sessions recorded yet.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklySeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="emeraldGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="day" stroke="#94A3B8" fontSize={11} tickLine={false} />
                    <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} tickLine={false} unit="%" />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="p-2.5 rounded-xl bg-white/95 border border-slate-200 shadow-xl text-xs">
                              <span className="font-bold text-slate-700">{payload[0].payload.day}: </span>
                              <span className="font-extrabold text-emerald-600">{payload[0].value}%</span>
                            </div>
                          )
                        }
                        return null
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="attendance"
                      stroke="#10B981"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#emeraldGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </GlassCard>
        </div>

        {/* Overall Attendance Donut Gauge */}
        <div className="lg:col-span-3">
          <GlassCard className="p-5 h-full flex flex-col items-center justify-between text-center">
            <div className="w-full text-left">
              <h3 className="text-base font-bold text-[#172033] tracking-tight">Overall Attendance</h3>
              <p className="text-xs text-[#64748B]">Verified average across students</p>
            </div>

            <div className="relative w-40 h-40 flex items-center justify-center my-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    innerRadius={52}
                    outerRadius={68}
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {donutData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold text-[#172033]">{overallRate}%</span>
                <span className="text-[10px] font-bold text-emerald-600">
                  {analytics?.kpis?.totalConductedSessions ?? 0} sessions
                </span>
              </div>
            </div>

            <div className="w-full flex items-center justify-around text-xs text-[#64748B] pt-2 border-t border-slate-100">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Attended {overallRate}%
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-slate-300" /> Missed {absentRate}%
              </span>
            </div>
          </GlassCard>
        </div>

        {/* AI Insight Card */}
        <div className="lg:col-span-3">
          <div className="relative rounded-2xl bg-gradient-to-br from-[#7655E8]/10 via-white/80 to-[#4F46E5]/10 backdrop-blur-xl border border-violet-200/80 shadow-[0_8px_30px_rgba(118,85,232,0.12)] p-5 h-full flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-100 text-violet-700 text-xs font-bold mb-3">
                <Sparkles className="w-3.5 h-3.5" /> AI Risk Summary
              </div>
              <h4 className="text-base font-bold text-[#172033] mb-2">Attendance Shortage Watch</h4>
              <p className="text-xs text-[#64748B] leading-relaxed">
                <strong className="text-violet-700 font-bold">{atRiskTotal} student{atRiskTotal === 1 ? '' : 's'}</strong>{' '}
                classified High or Critical risk under the explainable baseline model (`baseline-rule-v1.0`), with{' '}
                <strong>{riskSummary?.distribution?.MODERATE || 0}</strong> in Moderate watch zone.
              </p>
            </div>

            <div className="pt-4">
              <button
                onClick={() => navigate('/admin/analytics')}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#7655E8] to-[#4F46E5] hover:shadow-md hover:shadow-violet-500/25 transition-all"
              >
                <span>Open AI Intelligence</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions & Active Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <GlassCard className="p-5">
            <h3 className="text-base font-bold text-[#172033] tracking-tight mb-3">
              Administrative Quick Actions
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                onClick={() => setIsAddUserOpen(true)}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white/70 border border-slate-200/80 hover:bg-white hover:border-emerald-300 hover:shadow-sm transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <UserPlus className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-[#172033]">Add User</span>
                <span className="text-[10px] text-[#64748B]">Student or Faculty</span>
              </button>

              <button
                onClick={() => navigate('/admin/classrooms')}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white/70 border border-slate-200/80 hover:bg-white hover:border-blue-300 hover:shadow-sm transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <PlusCircle className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-[#172033]">Classrooms</span>
                <span className="text-[10px] text-[#64748B]">Geofence &amp; Rooms</span>
              </button>

              <button
                onClick={() => navigate('/admin/attendance')}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white/70 border border-slate-200/80 hover:bg-white hover:border-violet-300 hover:shadow-sm transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <Clock className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-[#172033]">Live Sessions</span>
                <span className="text-[10px] text-[#64748B]">Monitor attendance</span>
              </button>

              <button
                onClick={() => navigate('/admin/reports')}
                className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white/70 border border-slate-200/80 hover:bg-white hover:border-amber-300 hover:shadow-sm transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-[#172033]">Generate Report</span>
                <span className="text-[10px] text-[#64748B]">PDF / XLSX / CSV</span>
              </button>
            </div>
          </GlassCard>
        </div>

        {/* Real Active Classrooms widget */}
        <div className="lg:col-span-5">
          <GlassCard className="p-5 flex flex-col justify-between h-full">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#172033] tracking-tight">Active Attendance Sessions</h3>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-600 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> {activeSessions.length} Live
              </span>
            </div>

            {activeSessions.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-[#64748B] flex items-center justify-between">
                <span>No live classroom sessions currently active.</span>
                <button
                  onClick={() => navigate('/admin/attendance')}
                  className="font-bold text-emerald-700 hover:underline"
                >
                  Inspect All
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeSessions.slice(0, 3).map((sess: any) => (
                  <div
                    key={sess._id || sess.id}
                    className="p-3 rounded-2xl bg-emerald-50/40 border border-emerald-200/60 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
                        {sess.subjectId?.code?.slice(0, 2) || 'CL'}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-[#172033]">
                          {sess.subjectId?.name || sess.sessionCode} ({sess.section})
                        </h4>
                        <p className="text-[11px] text-[#64748B]">
                          Room {sess.classroomId?.roomNumber || 'Campus'} • {sess.facultyId?.name || 'Faculty'}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status="Live" variant="live" />
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      </div>

      {/* Recent Users preview */}
      <GlassCard className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-[#172033] tracking-tight">Recently Enrolled Users</h3>
            <p className="text-xs text-[#64748B]">Live directory synchronized from user records</p>
          </div>
          <button
            onClick={() => navigate('/admin/users')}
            className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
          >
            <span>View All Users</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[11px] text-[#64748B] uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="pb-2.5">Name</th>
                <th className="pb-2.5">ERP ID</th>
                <th className="pb-2.5">Role</th>
                <th className="pb-2.5">Department</th>
                <th className="pb-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {recentUsers.map((u) => (
                <tr key={u.id || u._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-2.5 font-bold text-[#172033]">{u.name}</td>
                  <td className="py-2.5 text-slate-500 font-mono">{u.erpId}</td>
                  <td className="py-2.5">
                    <StatusBadge status={u.role} variant={u.role as any} />
                  </td>
                  <td className="py-2.5 text-[#64748B]">{u.department}</td>
                  <td className="py-2.5">
                    <StatusBadge status={u.status} variant={u.status as any} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      <AddUserModal
        isOpen={isAddUserOpen}
        onClose={() => setIsAddUserOpen(false)}
        onUserCreated={(newUser) => {
          setRecentUsers((prev) => [newUser, ...prev.slice(0, 4)])
        }}
      />
    </div>
  )
}
