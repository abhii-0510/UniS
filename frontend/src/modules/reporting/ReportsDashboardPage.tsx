import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  FileText,
  Download,
  Filter,
  RotateCcw,
  Save,
  Trash2,
  Eye,
  Printer,
  BarChart3,
  Building2,
  GraduationCap,
  Award,
  Sparkles,
  AlertTriangle,
  Users,
  Calendar,
  DoorOpen,
  History,
  X,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { reportsApi, Phase6ReportFilters } from '../../services/api'
import { useAuth } from '../auth/AuthContext'
import { ReportGeneratorPanel } from '../../shared/ai'

export type ReportsTabKey = 'overview' | 'faculty' | 'department' | 'university' | 'exports'

const EMPTY_FILTERS: Phase6ReportFilters = {
  academicYearId: '',
  semesterId: '',
  departmentId: '',
  programId: '',
  section: '',
  subjectId: '',
  facultyId: '',
  status: '',
  from: '',
  to: '',
  search: '',
  sortBy: 'percentage',
  sortOrder: 'desc',
  page: 1,
  limit: 12,
}

const PIE_COLORS = ['#10B981', '#E9A23B', '#E65362', '#3B82F6']

export function ReportsDashboardPage({ initialTab = 'overview' }: { initialTab?: ReportsTabKey }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const role = user?.role === 'employee' ? 'faculty' : user?.role || 'student'
  const basePortal = role === 'admin' ? '/admin' : role === 'faculty' ? '/faculty' : '/student'

  const [activeTab, setActiveTab] = useState<ReportsTabKey>(initialTab)
  const [filters, setFilters] = useState<Phase6ReportFilters>({ ...EMPTY_FILTERS })
  const [appliedFilters, setAppliedFilters] = useState<Phase6ReportFilters>({ ...EMPTY_FILTERS })
  const [data, setData] = useState<any>(null)
  const [history, setHistory] = useState<any[]>([])
  const [configs, setConfigs] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [exportingFmt, setExportingFmt] = useState<string | null>(null)
  const [previewReport, setPreviewReport] = useState<any | null>(null)
  const [presetName, setPresetName] = useState('')
  const [presetFreq, setPresetFreq] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none')
  const [showSavePreset, setShowSavePreset] = useState(false)

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const loadReportData = useCallback(async () => {
    setIsLoading(true)
    try {
      const cleanParams: any = {}
      Object.entries(appliedFilters).forEach(([k, v]) => {
        if (v !== '' && v !== undefined && v !== null) cleanParams[k] = v
      })
      const [repRes, histRes, cfgRes] = await Promise.all([
        reportsApi.getAttendance(cleanParams),
        reportsApi.listHistory().catch(() => ({ success: false, data: [] })),
        reportsApi.listConfigs().catch(() => ({ success: false, data: [] })),
      ])
      if (repRes.success) setData(repRes.data)
      if (histRes.success) setHistory(histRes.data || [])
      if (cfgRes.success) setConfigs(cfgRes.data || [])
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load reporting analytics')
    } finally {
      setIsLoading(false)
    }
  }, [appliedFilters])

  useEffect(() => {
    loadReportData()
  }, [loadReportData])

  const handleResetFilters = () => {
    setFilters({ ...EMPTY_FILTERS })
    setAppliedFilters({ ...EMPTY_FILTERS })
  }

  const handleExport = async (format: 'pdf' | 'xlsx' | 'csv' | 'html', openPreview = false) => {
    setExportingFmt(format)
    try {
      const scope =
        role === 'student'
          ? 'student'
          : activeTab === 'department' && filters.departmentId
          ? 'department'
          : activeTab === 'faculty' || role === 'faculty'
          ? 'faculty'
          : 'university'

      const cleanFilters: any = {}
      Object.entries(appliedFilters).forEach(([k, v]) => {
        if (v !== '' && v !== undefined && v !== null) cleanFilters[k] = v
      })

      const genRes = await reportsApi.exportReport({
        scope,
        format,
        filters: cleanFilters,
      })

      if (genRes.success && genRes.data) {
        const repId = genRes.data.reportCode || genRes.data._id || genRes.data.id
        if (openPreview) {
          const fullRes = await reportsApi.getReport(repId)
          if (fullRes.success) setPreviewReport(fullRes.data)
        } else {
          const blob = await reportsApi.downloadReportBlob(repId, format)
          const url = URL.createObjectURL(blob)
          if (format === 'html') {
            window.open(url, '_blank', 'noopener')
          } else {
            const a = document.createElement('a')
            a.href = url
            a.download = `unis_${scope}_report_${repId}.${format}`
            a.click()
          }
          setTimeout(() => URL.revokeObjectURL(url), 5000)
          toast.success(`${format.toUpperCase()} report ready`)
        }
        const histRes = await reportsApi.listHistory().catch(() => ({ success: false }))
        if (histRes.success) setHistory(histRes.data || [])
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Export failed')
    } finally {
      setExportingFmt(null)
    }
  }

  const handleDownloadSaved = async (repId: string, fmt: 'pdf' | 'xlsx' | 'csv' | 'html') => {
    try {
      const blob = await reportsApi.downloadReportBlob(repId, fmt)
      const url = URL.createObjectURL(blob)
      if (fmt === 'html') {
        window.open(url, '_blank', 'noopener')
      } else {
        const a = document.createElement('a')
        a.href = url
        a.download = `unis_report_${repId}.${fmt}`
        a.click()
      }
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to download report')
    }
  }

  const handleSavePreset = async () => {
    if (!presetName.trim()) {
      toast.error('Enter a preset name')
      return
    }
    try {
      const res = await reportsApi.createConfig({
        name: presetName.trim(),
        reportScope: role === 'student' ? 'student' : role === 'faculty' ? 'faculty' : activeTab === 'department' ? 'department' : 'university',
        filters: appliedFilters,
        defaultFormat: 'pdf',
        isShared: role === 'admin',
        scheduleFrequency: role === 'admin' ? presetFreq : 'none',
      })
      if (res.success) {
        toast.success('Filter preset saved')
        setPresetName('')
        setShowSavePreset(false)
        const cfgRes = await reportsApi.listConfigs()
        if (cfgRes.success) setConfigs(cfgRes.data || [])
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not save filter configuration')
    }
  }

  const tabs: Array<{ key: ReportsTabKey; label: string; icon: any; show: boolean }> = [
    {
      key: 'overview',
      label: role === 'student' ? 'My Attendance Report' : 'Overview & Records',
      icon: BarChart3,
      show: true,
    },
    { key: 'faculty', label: 'Faculty Performance', icon: Users, show: role === 'admin' || role === 'faculty' },
    { key: 'department', label: 'Department Analytics', icon: Building2, show: role === 'admin' },
    { key: 'university', label: 'University Analytics', icon: GraduationCap, show: role === 'admin' },
    { key: 'exports', label: 'Export Center', icon: Download, show: true },
  ]

  const sum = data?.summary || {}
  const opts = data?.filterOptions || {}
  const statusPieData = [
    { name: 'Present', value: sum.statusDistribution?.present || 0 },
    { name: 'Late', value: sum.statusDistribution?.late || 0 },
    { name: 'Absent', value: sum.statusDistribution?.absent || 0 },
    { name: 'Excused', value: sum.statusDistribution?.excused || 0 },
  ].filter((x) => x.value > 0)

  const riskPieData = [
    { name: 'Safe >=75%', value: sum.shortageDistribution?.safe || 0 },
    { name: 'Borderline', value: sum.shortageDistribution?.borderline || 0 },
    { name: 'Critical', value: sum.shortageDistribution?.critical || 0 },
  ].filter((x) => x.value > 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          role === 'student'
            ? 'Student Attendance Report & Insights'
            : role === 'faculty'
            ? 'Faculty Reporting & Class Analytics'
            : 'Advanced Institutional Reporting & Analytics'
        }
        subtitle="Verified database attendance metrics, multi-dimensional comparisons, and formatted PDF, Excel, CSV & HTML exports."
        badge="Phase 6 Reporting"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {role === 'student' && (
              <SecondaryButton
                size="sm"
                onClick={() => navigate('/student/report-card')}
                icon={<Award className="w-3.5 h-3.5 text-emerald-600" />}
              >
                Report Card
              </SecondaryButton>
            )}
            <SecondaryButton
              size="sm"
              onClick={() => handleExport('pdf', true)}
              isLoading={exportingFmt === 'pdf'}
              icon={<Eye className="w-3.5 h-3.5" />}
            >
              Preview
            </SecondaryButton>
            <PrimaryButton
              size="sm"
              onClick={() => handleExport('pdf')}
              isLoading={exportingFmt === 'pdf'}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              Export PDF
            </PrimaryButton>
          </div>
        }
      />

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white/70 backdrop-blur-md p-1.5 rounded-2xl border border-slate-200/80">
        {tabs
          .filter((t) => t.show)
          .map((t) => {
            const Icon = t.icon
            const active = activeTab === t.key
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#172033] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            )
          })}
      </div>

      {/* Advanced Filter Bar */}
      <GlassCard className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#172033]">
            <Filter className="w-4 h-4 text-emerald-600" />
            <span>Dynamic Report Filters</span>
            {configs.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 ml-2">
                {configs.slice(0, 4).map((cfg: any) => (
                  <button
                    key={cfg._id || cfg.id}
                    onClick={() => {
                      const next = { ...EMPTY_FILTERS, ...(cfg.filters || {}) }
                      setFilters(next)
                      setAppliedFilters(next)
                      toast.success(`Loaded preset "${cfg.name}"`)
                    }}
                    className="px-2.5 py-0.5 rounded-full text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                  >
                    {cfg.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSavePreset((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-800"
            >
              <Save className="w-3.5 h-3.5" /> Save Preset
            </button>
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#172033]"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        {showSavePreset && (
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-violet-50/70 border border-violet-200">
            <input
              type="text"
              placeholder="Preset title (e.g. CSE Sem 3 Low Attendance)"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
            />
            {role === 'admin' && (
              <select
                value={presetFreq}
                onChange={(e) => setPresetFreq(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
              >
                <option value="none">Manual Only</option>
                <option value="daily">Schedule Daily</option>
                <option value="weekly">Schedule Weekly</option>
                <option value="monthly">Schedule Monthly</option>
              </select>
            )}
            <PrimaryButton size="sm" onClick={handleSavePreset}>
              Save Config
            </PrimaryButton>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={filters.academicYearId}
            onChange={(e) => setFilters((p) => ({ ...p, academicYearId: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          >
            <option value="">All Academic Years</option>
            {(opts.academicYears || []).map((y: any) => (
              <option key={y.id} value={y.id}>{y.name}</option>
            ))}
          </select>

          <select
            value={filters.semesterId}
            onChange={(e) => setFilters((p) => ({ ...p, semesterId: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          >
            <option value="">All Semesters</option>
            {(opts.semesters || []).map((s: any) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          {role === 'admin' && (
            <select
              value={filters.departmentId}
              onChange={(e) => setFilters((p) => ({ ...p, departmentId: e.target.value }))}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <option value="">All Departments</option>
              {(opts.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
              ))}
            </select>
          )}

          {role === 'admin' && (
            <select
              value={filters.programId}
              onChange={(e) => setFilters((p) => ({ ...p, programId: e.target.value }))}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <option value="">All Programs</option>
              {(opts.programs || []).map((p: any) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
          )}

          <select
            value={filters.subjectId}
            onChange={(e) => setFilters((p) => ({ ...p, subjectId: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          >
            <option value="">All Subjects</option>
            {(opts.subjects || []).map((s: any) => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </select>

          <select
            value={filters.status}
            onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value as any }))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          >
            <option value="">All Statuses</option>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
            <option value="excused">Excused</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center">
          <input
            type="text"
            placeholder="Search student / ERP / section..."
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
            className="lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <input
            type="text"
            placeholder="Section (e.g. CS-3A)"
            value={filters.section}
            onChange={(e) => setFilters((p) => ({ ...p, section: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((p) => ({ ...p, from: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((p) => ({ ...p, to: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <PrimaryButton
            size="sm"
            onClick={() => setAppliedFilters({ ...filters, page: 1 })}
          >
            Apply Filters
          </PrimaryButton>
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          {/* Historical Comparison Strip */}
          {activeTab !== 'exports' && data?.comparisons && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { title: 'Month-over-Month Comparison', info: data.comparisons.currentMonthVsPrevious },
                { title: 'Semester-over-Semester Comparison', info: data.comparisons.currentSemesterVsPrevious },
              ].map((cmp) => (
                <GlassCard key={cmp.title} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                      {cmp.title}
                    </p>
                    <p className="text-xs text-[#172033] mt-1 font-medium">{cmp.info?.note}</p>
                  </div>
                  {cmp.info?.insufficientData ? (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                      Insufficient Data
                    </span>
                  ) : (
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap ${
                        (cmp.info?.delta ?? 0) >= 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {(cmp.info?.delta ?? 0) >= 0 ? '+' : ''}
                      {cmp.info?.delta}%
                    </span>
                  )}
                </GlassCard>
              ))}
            </div>
          )}

          {/* TAB 1: Overview & Records */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  title="Verified Attendance"
                  value={sum.overallAttendancePercentage !== null && sum.overallAttendancePercentage !== undefined ? `${sum.overallAttendancePercentage}%` : 'No Data'}
                  icon={BarChart3}
                  color="emerald"
                  subtitle={`${sum.attendedInstances || 0} / ${sum.totalInstances || 0} class instances`}
                />
                <StatCard
                  title="Conducted Sessions"
                  value={sum.completedSessions || 0}
                  icon={Calendar}
                  color="blue"
                  subtitle={`${sum.totalSessions || 0} total matching sessions`}
                />
                <StatCard
                  title="Eligibility Status"
                  value={sum.eligibilitySummary?.status || 'Verified'}
                  icon={Award}
                  color={sum.eligibilitySummary?.eligible ? 'emerald' : 'amber'}
                  subtitle={`Minimum threshold: ${data?.requiredThreshold || 75}%`}
                />
                <StatCard
                  title="Pending Corrections"
                  value={sum.pendingCorrectionRequests || 0}
                  icon={AlertTriangle}
                  color="violet"
                  subtitle={`Source: ${data?.dataSource || 'mongodb'}`}
                />
              </div>

              {/* Trend & Status Distribution Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <GlassCard className="p-5 lg:col-span-2">
                  <h3 className="text-sm font-bold text-[#172033] mb-3">Monthly Attendance Trend</h3>
                  {(data?.monthlyTrends || []).length === 0 ? (
                    <p className="text-xs text-[#64748B] py-12 text-center">No monthly attendance history recorded for selected filters.</p>
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data.monthlyTrends}>
                          <defs>
                            <linearGradient id="p6TrendFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                          <Tooltip />
                          <Area type="monotone" dataKey="attendanceRate" stroke="#10B981" strokeWidth={2.5} fill="url(#p6TrendFill)" name="Attendance %" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </GlassCard>

                <GlassCard className="p-5">
                  <h3 className="text-sm font-bold text-[#172033] mb-3">Attendance Status Distribution</h3>
                  {statusPieData.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-12 text-center">No recorded marks in range.</p>
                  ) : (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={statusPieData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                            {statusPieData.map((_, idx) => (
                              <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] mt-2">
                    <span className="text-emerald-700 font-semibold">Present: {sum.statusDistribution?.present || 0}</span>
                    <span className="text-amber-700 font-semibold">Late: {sum.statusDistribution?.late || 0}</span>
                    <span className="text-rose-700 font-semibold">Absent: {sum.statusDistribution?.absent || 0}</span>
                    <span className="text-blue-700 font-semibold">Excused: {sum.statusDistribution?.excused || 0}</span>
                  </div>
                </GlassCard>
              </div>

              {/* Subject-wise Bar Chart */}
              <GlassCard className="p-5">
                <h3 className="text-sm font-bold text-[#172033] mb-3">Subject-Wise Attendance Performance</h3>
                {(data?.subjects || []).length === 0 ? (
                  <p className="text-xs text-[#64748B] py-8 text-center">No subject attendance data matches the filter selection.</p>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.subjects}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="averageAttendance" fill="#10B981" radius={[8, 8, 0, 0]} name="Average Attendance %" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </GlassCard>

              {/* Student Comparison & Drilldown Table */}
              <GlassCard className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#172033]">
                    {role === 'student' ? 'Academic Attendance Summary' : 'Student Attendance Comparison'}
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={filters.sortBy}
                      onChange={(e) => {
                        const sb = e.target.value as any
                        setFilters((p) => ({ ...p, sortBy: sb }))
                        setAppliedFilters((p) => ({ ...p, sortBy: sb, page: 1 }))
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="percentage">Sort by Attendance %</option>
                      <option value="name">Sort by Name</option>
                      <option value="absent">Sort by Absences</option>
                      <option value="riskScore">Sort by AI Risk Score</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2.5">Student</th>
                        <th className="px-3 py-2.5">ERP ID</th>
                        <th className="px-3 py-2.5">Program / Sec</th>
                        <th className="px-3 py-2.5">Attended / Cond</th>
                        <th className="px-3 py-2.5">Absent / Late</th>
                        <th className="px-3 py-2.5">Rate</th>
                        <th className="px-3 py-2.5">AI Risk</th>
                        <th className="px-3 py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.studentComparison?.items || []).map((st: any) => (
                        <tr key={st.studentId} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 font-bold text-[#172033]">{st.name}</td>
                          <td className="px-3 py-2.5 font-mono text-[#64748B]">{st.erpId}</td>
                          <td className="px-3 py-2.5 text-[#64748B]">{st.programCode} • {st.section}</td>
                          <td className="px-3 py-2.5 font-semibold">{st.attended} / {st.conducted}</td>
                          <td className="px-3 py-2.5">{st.absent}A • {st.late}L</td>
                          <td className="px-3 py-2.5 font-bold text-emerald-700">
                            {st.attendancePercentage !== null ? `${st.attendancePercentage}%` : 'No Data'}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 text-violet-700">
                              {st.riskCategory}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              onClick={() =>
                                navigate(
                                  role === 'student'
                                    ? '/student/report-card'
                                    : `${basePortal}/student-report-card/${st.studentId}`
                                )
                              }
                              className="text-emerald-700 font-bold hover:underline"
                            >
                              Report Card
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {data?.studentComparison?.pagination?.pages > 1 && (
                  <div className="flex items-center justify-between pt-2 text-xs text-[#64748B]">
                    <span>
                      Page {data.studentComparison.pagination.page} of {data.studentComparison.pagination.pages} ({data.studentComparison.pagination.total} students)
                    </span>
                    <div className="flex gap-2">
                      <SecondaryButton
                        size="sm"
                        disabled={data.studentComparison.pagination.page <= 1}
                        onClick={() =>
                          setAppliedFilters((p) => ({ ...p, page: Math.max(1, (p.page || 1) - 1) }))
                        }
                      >
                        Prev
                      </SecondaryButton>
                      <SecondaryButton
                        size="sm"
                        disabled={data.studentComparison.pagination.page >= data.studentComparison.pagination.pages}
                        onClick={() => setAppliedFilters((p) => ({ ...p, page: (p.page || 1) + 1 }))}
                      >
                        Next
                      </SecondaryButton>
                    </div>
                  </div>
                )}
              </GlassCard>
            </div>
          )}

          {/* TAB 2: Faculty Performance Report */}
          {activeTab === 'faculty' && (
            <div className="space-y-6">
              <GlassCard className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172033]">Faculty Attendance Activity & Turnout</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                      <tr>
                        <th className="px-3 py-2.5">Faculty</th>
                        <th className="px-3 py-2.5">ERP ID</th>
                        <th className="px-3 py-2.5">Department</th>
                        <th className="px-3 py-2.5">Subjects Assigned</th>
                        <th className="px-3 py-2.5">Completed / Total Sessions</th>
                        <th className="px-3 py-2.5">Average Turnout</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.facultyActivity || []).map((f: any) => (
                        <tr key={f.facultyId}>
                          <td className="px-3 py-2.5 font-bold text-[#172033]">{f.name}</td>
                          <td className="px-3 py-2.5 font-mono text-[#64748B]">{f.erpId}</td>
                          <td className="px-3 py-2.5">{f.department}</td>
                          <td className="px-3 py-2.5">{f.assignedSubjectsCount}</td>
                          <td className="px-3 py-2.5">{f.completedSessions} / {f.totalSessions}</td>
                          <td className="px-3 py-2.5 font-bold text-emerald-700">
                            {f.averageTurnoutPercentage !== null ? `${f.averageTurnoutPercentage}%` : 'Insufficient Data'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassCard>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <GlassCard className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#172033]">Class-Wise Turnout Summaries</h3>
                  <div className="space-y-2">
                    {(data?.classes || []).map((c: any) => (
                      <div key={c.key} className="p-3 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold text-[#172033]">{c.programCode} — Section {c.section}</span>
                          <p className="text-[#64748B]">{c.students} enrolled • {c.attended}/{c.conducted} instances</p>
                        </div>
                        <span className="font-extrabold text-emerald-700">{c.averageAttendance ?? 'N/A'}%</span>
                      </div>
                    ))}
                  </div>
                </GlassCard>

                <GlassCard className="p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#172033]">Recent Sessions & Absenteeism Patterns</h3>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {(data?.absenteeismPatterns || []).map((pt: any, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-violet-50/70 border border-violet-100 text-xs">
                        <span className="font-bold text-[#7655E8]">{pt.patternType}</span>
                        <p className="text-[#172033] mt-0.5">{pt.summary}</p>
                      </div>
                    ))}
                    {(data?.sessionHistory || []).slice(0, 6).map((sh: any) => (
                      <div key={sh.sessionId} className="p-2.5 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                        <span><strong>{sh.subjectCode}</strong> ({sh.section}) • {sh.sessionCode}</span>
                        <span className="uppercase text-[10px] font-bold text-slate-600">{sh.status}</span>
                      </div>
                    ))}
                  </div>
                </GlassCard>
              </div>
            </div>
          )}

          {/* TAB 3: Department Analytics (Admin) */}
          {activeTab === 'department' && role === 'admin' && (
            <div className="space-y-6">
              <GlassCard className="p-5">
                <h3 className="text-sm font-bold text-[#172033] mb-3">Department-Wise Attendance Comparison</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.departments || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Bar dataKey="averageAttendance" fill="#047857" radius={[8, 8, 0, 0]} name="Average Attendance %" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>

              <GlassCard className="p-5 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                    <tr>
                      <th className="px-3 py-2.5">Code</th>
                      <th className="px-3 py-2.5">Department</th>
                      <th className="px-3 py-2.5">Students</th>
                      <th className="px-3 py-2.5">Instances Conducted</th>
                      <th className="px-3 py-2.5">Avg Attendance</th>
                      <th className="px-3 py-2.5">Below Threshold</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.departments || []).map((d: any) => (
                      <tr key={d.departmentId}>
                        <td className="px-3 py-2.5 font-mono font-bold text-emerald-700">{d.code}</td>
                        <td className="px-3 py-2.5 font-bold text-[#172033]">{d.name}</td>
                        <td className="px-3 py-2.5">{d.totalStudents}</td>
                        <td className="px-3 py-2.5">{d.conductedInstances}</td>
                        <td className="px-3 py-2.5 font-bold">{d.averageAttendance !== null ? `${d.averageAttendance}%` : 'No Sessions'}</td>
                        <td className="px-3 py-2.5 text-rose-700 font-semibold">{d.belowThresholdCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </GlassCard>
            </div>
          )}

          {/* TAB 4: University Analytics (Admin) */}
          {activeTab === 'university' && role === 'admin' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <GlassCard className="p-5">
                  <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2 mb-3">
                    <DoorOpen className="w-4 h-4 text-blue-600" /> Classroom Utilization Rates
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data?.classroomUtilization || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                        <Tooltip />
                        <Bar dataKey="utilizationPercentage" fill="#3B82F6" radius={[8, 8, 0, 0]} name="Utilization %" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                <GlassCard className="p-5">
                  <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2 mb-3">
                    <Sparkles className="w-4 h-4 text-[#7655E8]" /> Shortage & Risk Distribution
                  </h3>
                  {riskPieData.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-12 text-center">No student attendance profiles in scope.</p>
                  ) : (
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={riskPieData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                            {riskPieData.map((_, i) => (
                              <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <div className="text-xs text-[#64748B] flex flex-wrap gap-3 mt-2">
                    <span>Low Risk: {sum.riskDistribution?.LOW || 0}</span>
                    <span>Moderate: {sum.riskDistribution?.MODERATE || 0}</span>
                    <span>High: {sum.riskDistribution?.HIGH || 0}</span>
                    <span>Critical: {sum.riskDistribution?.CRITICAL || 0}</span>
                  </div>
                </GlassCard>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <GlassCard className="p-5">
                  <h3 className="text-sm font-bold text-[#172033] mb-3">Program-Wise Attendance</h3>
                  <div className="space-y-2">
                    {(data?.programs || []).map((p: any) => (
                      <div key={p.programId} className="p-3 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold text-[#172033]">{p.code} — {p.name}</span>
                          <p className="text-[#64748B]">{p.totalStudents} students • {p.conductedInstances} instances</p>
                        </div>
                        <span className="font-extrabold text-emerald-700">{p.averageAttendance !== null ? `${p.averageAttendance}%` : 'No Data'}</span>
                      </div>
                    ))}
                  </div>
                </GlassCard>

                <GlassCard className="p-5">
                  <h3 className="text-sm font-bold text-[#172033] mb-3">Semester-Wise Turnout</h3>
                  <div className="space-y-2">
                    {(data?.semesters || []).map((s: any) => (
                      <div key={s.semesterId} className="p-3 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold text-[#172033]">{s.name}</span>
                          <p className="text-[#64748B]">{s.attended}/{s.total} attended instances</p>
                        </div>
                        <span className="font-extrabold text-blue-700">{s.averageAttendance !== null ? `${s.averageAttendance}%` : 'No Data'}</span>
                      </div>
                    ))}
                  </div>
                </GlassCard>
              </div>
            </div>
          )}

          {/* TAB 5: Export Center */}
          {activeTab === 'exports' && (
            <div className="space-y-6">
              <GlassCard className="p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-600" /> Generate Official Phase 6 Exports
                </h3>
                <p className="text-xs text-[#64748B]">
                  Generates verified institutional reports using the active filter criteria in PDF (with vector chart &amp; page numbers), formatted multi-sheet Excel (`.xlsx`), CSV, or printable HTML.
                </p>
                <div className="flex flex-wrap gap-3">
                  <PrimaryButton size="sm" isLoading={exportingFmt === 'pdf'} onClick={() => handleExport('pdf')} icon={<FileText className="w-4 h-4" />}>
                    Download Branded PDF
                  </PrimaryButton>
                  <SecondaryButton size="sm" isLoading={exportingFmt === 'xlsx'} onClick={() => handleExport('xlsx')}>
                    Export Excel (.xlsx)
                  </SecondaryButton>
                  <SecondaryButton size="sm" isLoading={exportingFmt === 'csv'} onClick={() => handleExport('csv')}>
                    Export CSV
                  </SecondaryButton>
                  <SecondaryButton size="sm" isLoading={exportingFmt === 'html'} onClick={() => handleExport('html')} icon={<Printer className="w-4 h-4" />}>
                    Open Printable HTML
                  </SecondaryButton>
                  <SecondaryButton size="sm" onClick={() => handleExport('pdf', true)} icon={<Eye className="w-4 h-4" />}>
                    Live Report Preview
                  </SecondaryButton>
                </div>
              </GlassCard>

              {/* Saved Filter Presets & Schedules */}
              <GlassCard className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172033]">Saved Filter Presets &amp; Scheduled Configurations</h3>
                {configs.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No saved report presets yet. Use "Save Preset" in the filter bar above.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {configs.map((cfg: any) => (
                      <div key={cfg._id || cfg.id} className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-[#172033]">{cfg.name}</p>
                          <p className="text-[#64748B]">Scope: {cfg.reportScope} • Schedule: {cfg.scheduleFrequency}</p>
                        </div>
                        <button
                          onClick={async () => {
                            await reportsApi.deleteConfig(cfg._id || cfg.id)
                            setConfigs((prev) => prev.filter((x) => (x._id || x.id) !== (cfg._id || cfg.id)))
                            toast.success('Preset removed')
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>

              {/* Export History Archive */}
              <GlassCard className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
                  <History className="w-4 h-4 text-[#64748B]" /> Generated Reports Archive ({history.length})
                </h3>
                {history.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No generated reports in archive yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                        <tr>
                          <th className="px-3 py-2.5">Code</th>
                          <th className="px-3 py-2.5">Title</th>
                          <th className="px-3 py-2.5">Scope</th>
                          <th className="px-3 py-2.5">Rows</th>
                          <th className="px-3 py-2.5">Generated</th>
                          <th className="px-3 py-2.5">Download</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {history.map((h: any) => {
                          const rid = h.reportCode || h._id || h.id
                          return (
                            <tr key={rid}>
                              <td className="px-3 py-2.5 font-mono font-bold text-emerald-700">{rid}</td>
                              <td className="px-3 py-2.5 font-semibold text-[#172033]">{h.title}</td>
                              <td className="px-3 py-2.5 uppercase text-[10px] font-bold">{h.scope}</td>
                              <td className="px-3 py-2.5">{h.rowCount}</td>
                              <td className="px-3 py-2.5 text-[#64748B]">{new Date(h.generatedAt).toLocaleString()}</td>
                              <td className="px-3 py-2.5 flex flex-wrap gap-1.5">
                                {(['pdf', 'xlsx', 'csv', 'html'] as const).map((fmt) => (
                                  <button
                                    key={fmt}
                                    onClick={() => handleDownloadSaved(rid, fmt)}
                                    className="px-2 py-0.5 rounded bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 font-bold uppercase text-[10px]"
                                  >
                                    {fmt}
                                  </button>
                                ))}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </GlassCard>

              {/* Preserved Phase 4 AI Report Generator */}
              {(role === 'admin' || role === 'faculty') && <ReportGeneratorPanel />}
            </div>
          )}
        </>
      )}

      {/* Report Preview Modal */}
      {previewReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[88vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase text-emerald-700">
                  UniS Live Report Preview • {previewReport.reportCode}
                </span>
                <h2 className="text-lg font-extrabold text-[#172033]">{previewReport.title}</h2>
                <p className="text-xs text-[#64748B]">
                  {previewReport.payload?.universityName} • Generated {new Date(previewReport.generatedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <SecondaryButton size="sm" onClick={() => handleDownloadSaved(previewReport.reportCode, 'html')} icon={<Printer className="w-3.5 h-3.5" />}>
                  Print HTML
                </SecondaryButton>
                <PrimaryButton size="sm" onClick={() => handleDownloadSaved(previewReport.reportCode, 'pdf')} icon={<Download className="w-3.5 h-3.5" />}>
                  Download PDF
                </PrimaryButton>
                <button onClick={() => setPreviewReport(null)} className="p-2 rounded-full hover:bg-slate-100">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                <p className="text-[#64748B]">Overall Attendance</p>
                <p className="text-lg font-extrabold text-emerald-700">
                  {previewReport.payload?.summary?.overallAttendancePercentage ?? 'N/A'}%
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[#64748B]">Students Analyzed</p>
                <p className="text-lg font-extrabold text-[#172033]">
                  {previewReport.payload?.summary?.totalStudents ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-100">
                <p className="text-[#64748B]">Completed Sessions</p>
                <p className="text-lg font-extrabold text-blue-700">
                  {previewReport.payload?.summary?.completedSessions ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-violet-50 border border-violet-100">
                <p className="text-[#64748B]">Pending Corrections</p>
                <p className="text-lg font-extrabold text-[#7655E8]">
                  {previewReport.payload?.summary?.pendingCorrectionRequests ?? 0}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-emerald-700 text-white">
                  <tr>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">ERP ID</th>
                    <th className="px-3 py-2">Department</th>
                    <th className="px-3 py-2">Attended / Cond</th>
                    <th className="px-3 py-2">Rate %</th>
                    <th className="px-3 py-2">Eligibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(previewReport.payload?.studentComparison?.items || []).slice(0, 20).map((s: any) => (
                    <tr key={s.studentId}>
                      <td className="px-3 py-2 font-semibold">{s.name}</td>
                      <td className="px-3 py-2 font-mono">{s.erpId}</td>
                      <td className="px-3 py-2">{s.departmentName}</td>
                      <td className="px-3 py-2">{s.attended} / {s.conducted}</td>
                      <td className="px-3 py-2 font-bold">{s.attendancePercentage ?? 'N/A'}%</td>
                      <td className="px-3 py-2">{s.eligibilityStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
