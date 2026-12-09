import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Building2, GraduationCap, Users, BookOpen, Layers, Mail, Phone, ArrowLeft } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton, ErrorState } from '../../shared/ui/States'
import { departmentsApi } from '../../services/api'

type TabKey = 'overview' | 'programs' | 'faculty' | 'subjects' | 'classrooms'

export function DepartmentDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [dept, setDept] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('overview')

  useEffect(() => {
    async function load() {
      if (!id) return
      setIsLoading(true)
      try {
        const res = await departmentsApi.getOne(id)
        if (res.success) setDept(res.data)
      } catch (err: any) {
        setError(err.response?.data?.message || 'Department not found')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [id])

  if (isLoading) return <LoadingSkeleton rows={6} />
  if (error || !dept) return <ErrorState message={error || 'Department not found'} onRetry={() => navigate('/admin/departments')} />

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'programs', label: `Programs (${dept.programs?.length || 0})` },
    { key: 'faculty', label: `Faculty (${dept.facultyMembers?.length || 0})` },
    { key: 'subjects', label: `Subjects (${dept.subjects?.length || 0})` },
    { key: 'classrooms', label: `Classrooms (${dept.classrooms?.length || 0})` },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${dept.name} (${dept.code})`}
        subtitle={dept.description || 'Academic Department Details'}
        badge={dept.status?.toUpperCase()}
        breadcrumbs={[
          { label: 'Departments', href: '/admin/departments' },
          { label: dept.code },
        ]}
        actions={
          <SecondaryButton size="sm" onClick={() => navigate('/admin/departments')} icon={<ArrowLeft className="w-3.5 h-3.5" />}>
            All Departments
          </SecondaryButton>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Programs" value={dept.programs?.length || 0} icon={GraduationCap} color="blue" />
        <StatCard title="Faculty Members" value={dept.facultyMembers?.length || 0} icon={Users} color="violet" />
        <StatCard title="Enrolled Students" value={dept.studentCount ?? 0} icon={Users} color="emerald" />
        <StatCard title="Subjects Offered" value={dept.subjects?.length || 0} icon={BookOpen} color="amber" />
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all ${
              activeTab === tab.key
                ? 'bg-gradient-to-r from-[#10B981] to-[#047857] text-white shadow-sm'
                : 'bg-white/80 border border-slate-200 text-[#64748B] hover:text-[#172033]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <GlassCard className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" /> Department Profile
            </h3>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Code:</span>
                <span className="font-mono font-bold text-emerald-700">{dept.code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Head of Department:</span>
                <span className="font-bold text-[#172033]">{dept.headOfDept?.name || 'Not Assigned'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Status:</span>
                <StatusBadge status={dept.status} variant={dept.status} />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#172033]">Contact Information</h3>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-[#172033]">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>{dept.contactEmail || 'No email listed'}</span>
              </div>
              <div className="flex items-center gap-2 text-[#172033]">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>{dept.contactPhone || 'No phone listed'}</span>
              </div>
            </div>
          </div>
        </GlassCard>
      )}

      {activeTab === 'programs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(dept.programs || []).map((p: any) => (
            <GlassCard
              key={p._id || p.id}
              onClick={() => navigate(`/admin/programs/${p._id || p.id}`)}
              className="p-4 cursor-pointer hover:border-emerald-300"
            >
              <div className="flex justify-between items-center mb-2">
                <span className="font-mono text-xs font-bold text-emerald-700">{p.code}</span>
                <StatusBadge status={p.degreeType} variant="active" />
              </div>
              <h4 className="text-sm font-bold text-[#172033]">{p.name}</h4>
              <p className="text-xs text-[#64748B] mt-1">{p.duration} Years • {p.totalSemesters} Semesters</p>
            </GlassCard>
          ))}
        </div>
      )}

      {activeTab === 'faculty' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(dept.facultyMembers || []).map((f: any) => (
            <GlassCard key={f._id || f.id} className="p-4">
              <div className="text-sm font-bold text-[#172033]">{f.name}</div>
              <div className="text-xs font-mono text-emerald-700 mt-0.5">{f.erpId}</div>
              <div className="text-xs text-[#64748B] mt-1">{f.email}</div>
            </GlassCard>
          ))}
        </div>
      )}

      {activeTab === 'subjects' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(dept.subjects || []).map((s: any) => (
            <GlassCard
              key={s._id || s.id}
              onClick={() => navigate(`/admin/subjects/${s._id || s.id}`)}
              className="p-4 cursor-pointer hover:border-emerald-300"
            >
              <div className="flex justify-between items-center mb-1.5">
                <span className="font-mono text-xs font-bold text-emerald-700">{s.code}</span>
                <StatusBadge status={s.subjectType} variant="faculty" />
              </div>
              <div className="text-sm font-bold text-[#172033]">{s.name}</div>
              <div className="text-xs text-[#64748B] mt-1">
                {s.credits} Credits • Faculty: {s.assignedFaculty?.name || 'Unassigned'}
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {activeTab === 'classrooms' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(dept.classrooms || []).map((c: any) => (
            <GlassCard
              key={c._id || c.id}
              onClick={() => navigate(`/admin/classrooms/${c._id || c.id}`)}
              className="p-4 cursor-pointer hover:border-blue-300"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-sm text-[#172033] flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-blue-600" /> {c.roomNumber}
                </span>
                <StatusBadge status={c.roomType} variant="student" />
              </div>
              <p className="text-xs text-[#64748B]">{c.building} • Capacity {c.capacity}</p>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}
