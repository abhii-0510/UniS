import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { GraduationCap, BookOpen, Calendar, Users, ArrowLeft } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton, ErrorState } from '../../shared/ui/States'
import { programsApi } from '../../services/api'

export function ProgramDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [program, setProgram] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      if (!id) return
      setIsLoading(true)
      try {
        const res = await programsApi.getOne(id)
        if (res.success) setProgram(res.data)
      } catch (err: any) {
        setError(err.response?.data?.message || 'Program not found')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [id])

  if (isLoading) return <LoadingSkeleton rows={5} />
  if (error || !program) return <ErrorState message={error || 'Program not found'} onRetry={() => navigate('/admin/programs')} />

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${program.name}`}
        subtitle={`${program.code} • ${program.department?.name || ''} • ${program.degreeType}`}
        badge={program.status?.toUpperCase()}
        breadcrumbs={[
          { label: 'Programs', href: '/admin/programs' },
          { label: program.code },
        ]}
        actions={
          <SecondaryButton size="sm" onClick={() => navigate('/admin/programs')} icon={<ArrowLeft className="w-3.5 h-3.5" />}>
            All Programs
          </SecondaryButton>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Duration" value={`${program.duration} Years`} icon={GraduationCap} color="blue" subtitle={`${program.totalSemesters} Semesters total`} />
        <StatCard title="Active Semesters" value={program.semesters?.length || 0} icon={Calendar} color="violet" />
        <StatCard title="Curriculum Subjects" value={program.subjects?.length || 0} icon={BookOpen} color="emerald" />
        <StatCard title="Enrolled Students" value={program.enrollments?.length || 0} icon={Users} color="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <GlassCard className="p-5">
          <h3 className="text-base font-bold text-[#172033] mb-3">Configured Semesters</h3>
          <div className="space-y-2.5">
            {(program.semesters || []).length === 0 ? (
              <p className="text-xs text-[#64748B]">No semesters defined yet for this program.</p>
            ) : (
              program.semesters.map((sem: any) => (
                <div key={sem._id || sem.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#172033]">{sem.name}</div>
                    <div className="text-[#64748B]">
                      {new Date(sem.startDate).toLocaleDateString()} – {new Date(sem.endDate).toLocaleDateString()}
                    </div>
                  </div>
                  <StatusBadge status={sem.status} variant={sem.status === 'active' ? 'live' : 'active'} />
                </div>
              ))
            )}
          </div>
        </GlassCard>

        <GlassCard className="p-5">
          <h3 className="text-base font-bold text-[#172033] mb-3">Curriculum Subjects</h3>
          <div className="space-y-2.5">
            {(program.subjects || []).length === 0 ? (
              <p className="text-xs text-[#64748B]">No subjects mapped yet.</p>
            ) : (
              program.subjects.map((sub: any) => (
                <div
                  key={sub._id || sub.id}
                  onClick={() => navigate(`/admin/subjects/${sub._id || sub.id}`)}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs cursor-pointer hover:border-emerald-300"
                >
                  <div>
                    <span className="font-mono font-bold text-emerald-700 mr-2">{sub.code}</span>
                    <span className="font-bold text-[#172033]">{sub.name}</span>
                    <div className="text-[#64748B] mt-0.5">
                      {sub.credits} Credits • {sub.assignedFaculty?.name || 'Unassigned'}
                    </div>
                  </div>
                  <StatusBadge status={sub.subjectType} variant="faculty" />
                </div>
              ))
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
