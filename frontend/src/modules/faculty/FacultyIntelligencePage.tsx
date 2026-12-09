import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  BookOpen,
  Users,
  AlertTriangle,
  Activity,
  MessageSquare,
  FileText,
  TrendingUp,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { RiskCategoryBadge, ScenarioCalculatorCard } from '../../shared/ai'
import { analyticsApi, aiApi } from '../../services/api'

const RISK_COLORS: Record<string, string> = {
  LOW: '#10B981',
  MODERATE: '#E9A23B',
  HIGH: '#F97316',
  CRITICAL: '#E65362',
}

export function FacultyIntelligencePage() {
  const navigate = useNavigate()
  const [overview, setOverview] = useState<any>(null)
  const [riskStudents, setRiskStudents] = useState<any[]>([])
  const [patterns, setPatterns] = useState<any[]>([])
  const [selectedStudent, setSelectedStudent] = useState<any>(null)
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('')
  const [loading, setLoading] = useState(true)

  const loadFacultyAnalytics = async () => {
    setLoading(true)
    try {
      const filters = selectedSubjectFilter ? { subjectId: selectedSubjectFilter } : {}
      const [ovRes, riskRes, patRes] = await Promise.all([
        analyticsApi.getOverview(filters),
        aiApi.getRiskStudents(filters),
        analyticsApi.getAbsenteeismPatterns(filters),
      ])
      if (ovRes.success) setOverview(ovRes.data)
      if (riskRes.success) {
        const list = riskRes.data || []
        setRiskStudents(list)
        if (list.length > 0) setSelectedStudent(list[0])
        else setSelectedStudent(null)
      }
      if (patRes.success) setPatterns(patRes.data || [])
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load faculty attendance intelligence')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFacultyAnalytics()
  }, [selectedSubjectFilter])

  const subjects = overview?.subjects || []
  const riskDist = overview?.riskDistribution || { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 }
  const pieData = [
    { name: 'Low Risk', value: riskDist.LOW, color: RISK_COLORS.LOW },
    { name: 'Moderate Risk', value: riskDist.MODERATE, color: RISK_COLORS.MODERATE },
    { name: 'High Risk', value: riskDist.HIGH, color: RISK_COLORS.HIGH },
    { name: 'Critical Risk', value: riskDist.CRITICAL, color: RISK_COLORS.CRITICAL },
  ].filter((x) => x.value > 0)

  const consecAbsences = patterns.filter((p) => p.patternType === 'CONSECUTIVE_ABSENCES')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Attendance Intelligence"
        subtitle="Analytics, student risk stratification, absenteeism patterns, and semester forecasts strictly scoped to your assigned courses."
        badge="Faculty Scope Only"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              className="py-1.5 px-3 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#172033]"
            >
              <option value="">All My Assigned Subjects</option>
              {subjects.map((s: any) => (
                <option key={s.subjectId} value={s.subjectId}>
                  {s.code} – {s.name}
                </option>
              ))}
            </select>
            <SecondaryButton size="sm" onClick={() => navigate('/faculty/reports')} icon={<FileText className="w-3.5 h-3.5" />}>
              Class Reports
            </SecondaryButton>
            <PrimaryButton size="sm" variant="violet" onClick={() => navigate('/faculty/copilot')} icon={<MessageSquare className="w-3.5 h-3.5" />}>
              Ask AI Copilot
            </PrimaryButton>
          </div>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : !overview ? (
        <GlassCard className="p-6 text-xs text-[#64748B]">No assigned course data available.</GlassCard>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Assigned Subject Turnout"
              value={`${overview.kpis.averageUniversityAttendance}%`}
              icon={TrendingUp}
              color="emerald"
              subtitle={`${overview.kpis.totalConductedSessions} completed classes`}
            />
            <StatCard
              title="Assigned Students Evaluated"
              value={overview.kpis.totalStudentsAnalyzed}
              icon={Users}
              color="blue"
            />
            <StatCard
              title="Students Below Threshold / Risk"
              value={overview.kpis.studentsAtRisk}
              icon={AlertTriangle}
              color="rose"
              subtitle="High + Critical priority"
            />
            <StatCard
              title="Consecutive Absence Streaks"
              value={consecAbsences.length}
              icon={Activity}
              color="amber"
              subtitle="Statistical observations"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Subject Turnout Comparison */}
            <GlassCard className="lg:col-span-5 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#7655E8]" /> Assigned Subject Performance
              </h3>
              {subjects.filter((s: any) => s.conductedInstances > 0).length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subjects.filter((s: any) => s.conductedInstances > 0)} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="averageAttendance" name="Actual Avg %" fill="#7655E8" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">
                  No completed sessions yet for your assigned subjects.
                </div>
              )}
            </GlassCard>

            {/* Class Attendance Trends */}
            <GlassCard className="lg:col-span-4 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033]">Attendance Trajectory</h3>
              {overview.dailyTrends?.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={overview.dailyTrends} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="attendanceRate" name="Turnout %" stroke="#10B981" strokeWidth={2.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">No historical dates available.</div>
              )}
            </GlassCard>

            {/* Class Risk Distribution */}
            <GlassCard className="lg:col-span-3 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033]">Class Risk Mix</h3>
              {pieData.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3}>
                        {pieData.map((e, i) => (
                          <Cell key={i} fill={e.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">No student records yet.</div>
              )}
            </GlassCard>
          </div>

          {/* Students Requiring Attention + Scenario Inspector */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <GlassCard className="lg:col-span-5 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033]">Assigned Students &amp; Consecutive Absenteeism</h3>
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {riskStudents.map((stu) => (
                  <button
                    key={stu.studentId}
                    onClick={() => setSelectedStudent(stu)}
                    className={`w-full text-left p-3 rounded-xl flex items-center justify-between gap-2 ${
                      selectedStudent?.studentId === stu.studentId ? 'bg-violet-50 border border-violet-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs">
                      <div className="font-bold text-[#172033]">
                        {stu.studentName} ({stu.erpId})
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {stu.section} • Actual {stu.currentAttendance ?? 'N/A'}% • Proj {stu.predictedAttendance ?? 'N/A'}%
                      </div>
                    </div>
                    <RiskCategoryBadge category={stu.riskCategory} size="xs" />
                  </button>
                ))}
              </div>

              {consecAbsences.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                  <div className="font-bold text-amber-800">Consecutive Absence Observations:</div>
                  {consecAbsences.map((c) => (
                    <div key={c.id} className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                      <span className="font-bold">{c.studentName}:</span> {c.detectedPattern} ({c.frequency})
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>

            <div className="lg:col-span-7">
              {selectedStudent ? (
                <ScenarioCalculatorCard
                  studentId={selectedStudent.studentId}
                  studentName={selectedStudent.studentName}
                  subjects={selectedStudent.subjectBreakdown || []}
                />
              ) : (
                <GlassCard className="p-6 text-xs text-[#64748B]">Select a student to inspect projections &amp; recovery classes.</GlassCard>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
