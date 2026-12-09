import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  GraduationCap,
  Users,
  Layers,
  Calendar,
  BookOpen,
  CalendarClock,
  AlertTriangle,
  ArrowRight,
  Clock,
  Activity,
} from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton, ErrorState } from '../../shared/ui/States'
import { universityApi } from '../../services/api'

export function UniversityOverview() {
  const navigate = useNavigate()
  const [overview, setOverview] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadOverview = async () => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await universityApi.getOverview()
      if (res.success) setOverview(res.data)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load university overview')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadOverview()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={6} />
  if (error) return <ErrorState message={error} onRetry={loadOverview} />

  const quickModules = [
    { label: 'Departments', desc: 'Manage academic schools & HODs', icon: Building2, to: '/admin/departments', color: 'bg-emerald-50 text-emerald-700 border-emerald-200/60' },
    { label: 'Programs', desc: 'Degree tracks & structures', icon: GraduationCap, to: '/admin/programs', color: 'bg-blue-50 text-blue-700 border-blue-200/60' },
    { label: 'Academic Years', desc: 'Sessions & active calendar', icon: Calendar, to: '/admin/academic-years', color: 'bg-violet-50 text-violet-700 border-violet-200/60' },
    { label: 'Semesters', desc: 'Odd / Even terms & periods', icon: Clock, to: '/admin/semesters', color: 'bg-indigo-50 text-indigo-700 border-indigo-200/60' },
    { label: 'Subjects', desc: 'Curriculum & faculty allocation', icon: BookOpen, to: '/admin/subjects', color: 'bg-emerald-50 text-emerald-700 border-emerald-200/60' },
    { label: 'Student Enrollment', desc: 'Program batches & transfers', icon: Users, to: '/admin/students/enrollment', color: 'bg-blue-50 text-blue-700 border-blue-200/60' },
    { label: 'Classrooms', desc: 'Lecture halls, labs & capacity', icon: Layers, to: '/admin/classrooms', color: 'bg-amber-50 text-amber-700 border-amber-200/60' },
    { label: 'Timetable & Conflicts', desc: 'Weekly schedule & clash audit', icon: CalendarClock, to: '/admin/timetable', color: 'bg-violet-50 text-violet-700 border-violet-200/60' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="University Governance Hub"
        subtitle="Centralized academic structure, institutional operations, and scheduling oversight."
        badge={overview?.activeAcademicYear?.name ? `Active Year: ${overview.activeAcademicYear.name}` : 'University Campus'}
        actions={
          <button
            onClick={() => navigate('/admin/conflicts')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-[#172033] hover:border-amber-300 shadow-xs transition-all"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            Conflict Auditor
          </button>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          title="Departments"
          value={overview?.totalDepartments ?? 0}
          icon={Building2}
          color="emerald"
          subtitle={`${overview?.activeDepartments ?? 0} active`}
        />
        <StatCard
          title="Programs"
          value={overview?.totalPrograms ?? 0}
          icon={GraduationCap}
          color="blue"
          subtitle="Degree offerings"
        />
        <StatCard
          title="Students"
          value={overview?.totalStudents ?? 0}
          icon={Users}
          color="violet"
          subtitle={`${overview?.enrolledRecords ?? 0} active enrollments`}
        />
        <StatCard
          title="Faculty"
          value={overview?.totalFaculty ?? 0}
          icon={Users}
          color="emerald"
          subtitle="Teaching staff"
        />
        <StatCard
          title="Classrooms"
          value={overview?.totalClassrooms ?? 0}
          icon={Layers}
          color="amber"
          subtitle="Halls & labs"
        />
        <StatCard
          title="Active Year"
          value={overview?.activeAcademicYear?.name || '—'}
          icon={Calendar}
          color="blue"
          subtitle={overview?.activeSemester?.name || 'Academic calendar'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Academic Module Navigation Cards */}
        <div className="lg:col-span-8">
          <GlassCard className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-[#172033]">Academic Operations Modules</h3>
                <p className="text-xs text-[#64748B]">Direct access to all Phase 2 university management workflows</p>
              </div>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                {overview?.totalSubjects ?? 0} Subjects • {overview?.totalTimetableEntries ?? 0} Classes/wk
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {quickModules.map((mod) => {
                const Icon = mod.icon
                return (
                  <button
                    key={mod.to}
                    onClick={() => navigate(mod.to)}
                    className="p-3.5 rounded-2xl bg-white/75 border border-slate-200/80 hover:bg-white hover:border-emerald-300 hover:shadow-sm transition-all text-left flex items-center gap-3.5 group"
                  >
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${mod.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[#172033] group-hover:text-emerald-700 transition-colors">
                        {mod.label}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">{mod.desc}</div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition-colors flex-shrink-0" />
                  </button>
                )
              })}
            </div>
          </GlassCard>
        </div>

        {/* Recent Academic Activity Feed */}
        <div className="lg:col-span-4">
          <GlassCard className="p-5 h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <h3 className="text-base font-bold text-[#172033]">Recent Academic Activity</h3>
              </div>
              <StatusBadge status="Live" variant="live" />
            </div>

            <div className="space-y-3 flex-1">
              {(overview?.recentActivities || []).map((act: any) => (
                <div
                  key={act.id}
                  className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 text-xs"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-emerald-700">{act.action} • {act.entity}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-[#64748B] leading-snug">{act.detail}</p>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
