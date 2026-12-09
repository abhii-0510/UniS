import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Sparkles,
  Users,
  AlertTriangle,
  TrendingDown,
  TrendingUp,
  Cpu,
  ShieldAlert,
  ArrowRight,
  Filter,
  Building2,
  BookOpen,
  Calendar,
  Info,
  MessageSquare,
  FileText,
} from 'lucide-react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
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
import { RiskCategoryBadge } from '../../shared/ai'
import {
  analyticsApi,
  academicYearsApi,
  departmentsApi,
  programsApi,
  semestersApi,
  subjectsApi,
} from '../../services/api'

const RISK_COLORS: Record<string, string> = {
  LOW: '#10B981',
  MODERATE: '#E9A23B',
  HIGH: '#F97316',
  CRITICAL: '#E65362',
}

export function AIAnalyticsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  // Filters metadata
  const [years, setYears] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [programs, setPrograms] = useState<any[]>([])
  const [semesters, setSemesters] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])

  // Active filter values
  const [academicYearId, setAcademicYearId] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [departmentId, setDepartmentId] = useState('')
  const [programId, setProgramId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [section, setSection] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  useEffect(() => {
    Promise.all([
      academicYearsApi.list().catch(() => ({ data: [] })),
      departmentsApi.list({}).catch(() => ({ data: [] })),
      programsApi.list({}).catch(() => ({ data: [] })),
      semestersApi.list({}).catch(() => ({ data: [] })),
      subjectsApi.list({}).catch(() => ({ data: [] })),
    ]).then(([y, d, p, sm, sb]) => {
      setYears(y.data || [])
      setDepartments(d.data || [])
      setPrograms(p.data || [])
      setSemesters(sm.data || [])
      setSubjects(sb.data || [])
    })
  }, [])

  const loadAnalytics = async () => {
    setLoading(true)
    try {
      const res = await analyticsApi.getOverview({
        academicYearId: academicYearId || undefined,
        semesterId: semesterId || undefined,
        departmentId: departmentId || undefined,
        programId: programId || undefined,
        subjectId: subjectId || undefined,
        section: section || undefined,
        from: from || undefined,
        to: to || undefined,
      })
      if (res.success) setData(res.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load AI analytics')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAnalytics()
  }, [academicYearId, semesterId, departmentId, programId, subjectId, section, from, to])

  const resetFilters = () => {
    setAcademicYearId('')
    setSemesterId('')
    setDepartmentId('')
    setProgramId('')
    setSubjectId('')
    setSection('')
    setFrom('')
    setTo('')
  }

  const kpis = data?.kpis
  const riskPieData = data
    ? [
        { name: 'Low Risk', value: data.riskDistribution.LOW, color: RISK_COLORS.LOW },
        { name: 'Moderate Risk', value: data.riskDistribution.MODERATE, color: RISK_COLORS.MODERATE },
        { name: 'High Risk', value: data.riskDistribution.HIGH, color: RISK_COLORS.HIGH },
        { name: 'Critical Risk', value: data.riskDistribution.CRITICAL, color: RISK_COLORS.CRITICAL },
      ].filter((x) => x.value > 0)
    : []

  const deptChartData = (data?.departments || []).filter((d: any) => d.conductedInstances > 0)
  const progChartData = (data?.programs || []).filter((p: any) => p.conductedInstances > 0)
  const subjectChartData = (data?.subjects || []).filter((s: any) => s.conductedInstances > 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Analytics & University Intelligence"
        subtitle="Real-data institutional attendance analytics, risk stratification, forecasting, and absenteeism pattern observation."
        badge={kpis?.modelName || 'baseline-rule-v1.0'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SecondaryButton size="sm" onClick={() => navigate('/admin/ai-risk')}>
              Risk &amp; Predictions
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => navigate('/admin/ai-patterns')}>
              Patterns &amp; Advice
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => navigate('/admin/ai-models')}>
              Model Eval
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => navigate('/admin/reports')} icon={<FileText className="w-3.5 h-3.5" />}>
              AI Reports
            </SecondaryButton>
            <PrimaryButton size="sm" variant="violet" onClick={() => navigate('/admin/copilot')} icon={<MessageSquare className="w-3.5 h-3.5" />}>
              UniS Copilot
            </PrimaryButton>
          </div>
        }
      />

      {/* Transparent Data Provenance Notice */}
      {data && (
        <div className="p-3.5 rounded-2xl bg-violet-50/70 border border-violet-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#172033]">
          <div className="flex items-start sm:items-center gap-2">
            <Info className="w-4 h-4 text-[#7655E8] flex-shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Data Source:</strong> {data.dataSource} ({data.kpis?.totalConductedSessions || 0} completed sessions).{' '}
              {data.includesSeedData && (
                <span className="text-amber-800 font-semibold">
                  Includes initial campus seed records (prefixed ATT-SEED-*) clearly marked separately from live production telemetry.
                </span>
              )}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[#7655E8] whitespace-nowrap">
            Rule + Statistical Projection
          </span>
        </div>
      )}

      {/* Multi-Dimensional Filter Bar */}
      <GlassCard className="p-4 space-y-3" hoverEffect={false}>
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-[#172033] flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-[#7655E8]" /> Institutional Analytics Filters
          </div>
          <button onClick={resetFilters} className="text-[11px] font-semibold text-[#7655E8] hover:underline">
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
          <select value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)} className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200">
            <option value="">All Academic Years</option>
            {years.map((y) => (
              <option key={y._id || y.id} value={y._id || y.id}>{y.name}</option>
            ))}
          </select>

          <select value={semesterId} onChange={(e) => setSemesterId(e.target.value)} className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200">
            <option value="">All Semesters</option>
            {semesters.map((s) => (
              <option key={s._id || s.id} value={s._id || s.id}>{s.name}</option>
            ))}
          </select>

          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200">
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d._id || d.id} value={d._id || d.id}>{d.code} – {d.name}</option>
            ))}
          </select>

          <select value={programId} onChange={(e) => setProgramId(e.target.value)} className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200">
            <option value="">All Programs</option>
            {programs.map((p) => (
              <option key={p._id || p.id} value={p._id || p.id}>{p.code}</option>
            ))}
          </select>

          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200">
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s._id || s.id} value={s._id || s.id}>{s.code}</option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Section (e.g. CS-3A)"
            value={section}
            onChange={(e) => setSection(e.target.value)}
            className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200"
          />

          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200"
          />

          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="py-1.5 px-2.5 rounded-xl bg-white border border-slate-200"
          />
        </div>
      </GlassCard>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : !data ? (
        <GlassCard className="p-8 text-center text-sm text-[#64748B]">
          Unable to retrieve analytics data.
        </GlassCard>
      ) : (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <StatCard
              title="Students Analyzed"
              value={kpis.totalStudentsAnalyzed}
              icon={Users}
              color="blue"
              subtitle={`${kpis.studentsWithDataCount} with conducted records`}
            />
            <StatCard
              title="Students at Risk"
              value={kpis.studentsAtRisk}
              icon={AlertTriangle}
              color="rose"
              subtitle="High + Critical classifications"
            />
            <StatCard
              title="Average Attendance"
              value={`${kpis.averageUniversityAttendance}%`}
              icon={TrendingUp}
              color="emerald"
              subtitle={`${kpis.totalConductedSessions} completed classes`}
            />
            <StatCard
              title="Predicted Change"
              value={`${kpis.predictedAttendanceDecline >= 0 ? '+' : ''}${kpis.predictedAttendanceDecline}%`}
              icon={TrendingDown}
              color={kpis.predictedAttendanceDecline < 0 ? 'amber' : 'emerald'}
              subtitle={`Projected end: ${kpis.predictedEndAttendance}%`}
            />
            <StatCard
              title="Need Intervention"
              value={kpis.studentsRequiringIntervention}
              icon={ShieldAlert}
              color="amber"
              subtitle="Moderate / High / Critical"
            />
            <StatCard
              title="Active Models"
              value={kpis.activePredictionModels}
              icon={Cpu}
              color="violet"
              subtitle={kpis.modelName}
            />
          </div>

          {/* Row 1: Historical vs Predicted + Risk Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <GlassCard className="lg:col-span-7 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#172033]">Historical vs Predicted Attendance</h3>
                  <p className="text-xs text-[#64748B]">
                    Solid emerald reflects verified recorded sessions; dashed violet marks statistical forward projection
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-100 text-[#7655E8]">
                  Statistical Trajectory
                </span>
              </div>

              {data.historicalVsPredicted?.length > 0 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.historicalVsPredicted} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Legend />
                      <Area type="monotone" dataKey="actual" name="Actual Turnout %" stroke="#10B981" fill="#10B981" fillOpacity={0.18} strokeWidth={2.5} connectNulls={false} />
                      <Area type="monotone" dataKey="predicted" name="Baseline Projection %" stroke="#7655E8" fill="#7655E8" fillOpacity={0.08} strokeDasharray="5 5" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-xs text-[#64748B]">
                  No completed session dates available for selected filters.
                </div>
              )}
            </GlassCard>

            <GlassCard className="lg:col-span-5 p-5 space-y-3">
              <div>
                <h3 className="text-base font-bold text-[#172033]">Attendance Risk Distribution</h3>
                <p className="text-xs text-[#64748B]">
                  Threshold baseline: {data.thresholds?.requiredPercentage || 75}% institutional mandate
                </p>
              </div>
              {riskPieData.length > 0 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={riskPieData} dataKey="value" nameKey="name" innerRadius={56} outerRadius={84} paddingAngle={3}>
                        {riskPieData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-xs text-[#64748B]">
                  No analyzed student risk entries match current filter criteria.
                </div>
              )}
            </GlassCard>
          </div>

          {/* Row 2: Department Comparison + Subject Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <GlassCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-600" /> Department-Wise Attendance Comparison
                </h3>
              </div>
              {deptChartData.length > 0 ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={deptChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="averageAttendance" name="Actual Avg %" fill="#10B981" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-60 flex items-center justify-center text-xs text-[#64748B]">
                  No department session records in current filter scope.
                </div>
              )}
            </GlassCard>

            <GlassCard className="p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#4F46E5]" /> Subject-Wise Attendance Analysis
              </h3>
              {subjectChartData.length > 0 ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={subjectChartData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="code" tick={{ fontSize: 11 }} width={70} />
                      <Tooltip />
                      <Bar dataKey="averageAttendance" name="Subject Avg %" fill="#7655E8" radius={[0, 8, 8, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-60 flex items-center justify-center text-xs text-[#64748B]">
                  No subject records match current filter scope.
                </div>
              )}
            </GlassCard>
          </div>

          {/* Row 3: Weekly Heatmap, Monthly Trend, Program Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Weekly Heatmap */}
            <GlassCard className="lg:col-span-4 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" /> Weekly Attendance Heatmap
              </h3>
              <p className="text-xs text-[#64748B]">Turnout concentration by teaching weekday (Mon–Sat)</p>
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                {(data.weeklyPatterns || []).map((w: any) => {
                  const pct = w.attendanceRate
                  const tone =
                    pct === null
                      ? 'bg-slate-50 border-slate-200 text-slate-500'
                      : pct >= 85
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : pct >= 75
                      ? 'bg-blue-50 border-blue-200 text-blue-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  return (
                    <div key={w.weekday} className={`p-3 rounded-xl border ${tone}`}>
                      <div className="text-xs font-bold">{w.weekday}</div>
                      <div className="text-lg font-extrabold mt-0.5">{pct !== null ? `${pct}%` : 'No data'}</div>
                      <div className="text-[10px] opacity-80">{w.conductedInstances} class checks</div>
                    </div>
                  )
                })}
              </div>
            </GlassCard>

            {/* Monthly Trends */}
            <GlassCard className="lg:col-span-4 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033]">Monthly Attendance Trends</h3>
              {data.monthlyTrends?.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.monthlyTrends} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="attendanceRate" name="Monthly Rate %" stroke="#3B82F6" strokeWidth={2.5} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">No monthly records yet.</div>
              )}
            </GlassCard>

            {/* Program Distribution */}
            <GlassCard className="lg:col-span-4 p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172033]">Program Distribution</h3>
              {progChartData.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={progChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="averageAttendance" name="Program Avg %" fill="#3B82F6" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">No program turnout data in filter scope.</div>
              )}
            </GlassCard>
          </div>

          {/* Row 4: Additional Panels — Insights, Students Requiring Attention, Most Improved Depts, Declining Subjects */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <GlassCard className="lg:col-span-6 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#7655E8]" /> AI-Generated Insights &amp; Interventions
                </h3>
                <button onClick={() => navigate('/admin/ai-patterns')} className="text-xs font-bold text-[#7655E8] inline-flex items-center gap-1 hover:underline">
                  View All <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-2.5">
                {(data.insights || []).slice(0, 4).map((ins: any) => (
                  <div key={ins.id} className="p-3 rounded-xl bg-white/80 border border-slate-200/80 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#172033]">{ins.title}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-violet-100 text-[#7655E8]">
                        {ins.severity}
                      </span>
                    </div>
                    <p className="text-[#64748B]">{ins.description}</p>
                    <p className="text-emerald-800 font-semibold">Action: {ins.recommendation}</p>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="lg:col-span-6 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#172033]">Students Requiring Attention</h3>
                <button onClick={() => navigate('/admin/ai-risk')} className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1 hover:underline">
                  Open Risk Dashboard <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {data.studentsRequiringAttention?.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {data.studentsRequiringAttention.map((s: any) => (
                    <div key={s.studentId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-[#172033]">
                          {s.studentName} <span className="font-mono text-[#64748B]">({s.erpId})</span>
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {s.departmentName} • {s.section} • Current {s.currentAttendance}% → Proj {s.predictedAttendance}%
                        </div>
                      </div>
                      <RiskCategoryBadge category={s.riskCategory} size="xs" />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">No student records to evaluate yet.</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <div className="font-bold text-emerald-700 mb-1">Most Improved Departments</div>
                  {(data.mostImprovedDepartments || []).map((d: any) => (
                    <div key={d.departmentId} className="flex justify-between py-0.5 text-[#172033]">
                      <span>{d.code}</span>
                      <span className="font-bold text-emerald-600">{d.avgImprovementDelta >= 0 ? `+${d.avgImprovementDelta}%` : `${d.avgImprovementDelta}%`} ({d.averageAttendance}%)</span>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="font-bold text-rose-700 mb-1">Declining / Watch Subjects</div>
                  {data.decliningSubjects?.length > 0 ? (
                    data.decliningSubjects.map((s: any) => (
                      <div key={s.subjectId} className="flex justify-between py-0.5 text-[#172033]">
                        <span>{s.code}</span>
                        <span className="font-bold text-rose-600">{s.averageAttendance}% ({s.trendDelta >= 0 ? `+${s.trendDelta}` : s.trendDelta}%)</span>
                      </div>
                    ))
                  ) : (
                    <div className="text-[#64748B]">No declining subjects detected.</div>
                  )}
                </div>
              </div>
            </GlassCard>
          </div>
        </>
      )}
    </div>
  )
}
