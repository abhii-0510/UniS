import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BookOpen, Plus, GraduationCap } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton } from '../../shared/ui/States'
import { subjectsApi, departmentsApi } from '../../services/api'

export function AcademicsManagement() {
  const navigate = useNavigate()
  const [subjects, setSubjects] = useState<any[]>([])
  const [departmentsCount, setDepartmentsCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const [subRes, deptRes] = await Promise.all([
          subjectsApi.list({}),
          departmentsApi.list({}),
        ])
        if (subRes.success) setSubjects(subRes.data || [])
        if (deptRes.success) setDepartmentsCount((deptRes.data || []).length)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load curriculum catalog')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={5} />

  const totalCredits = subjects.reduce((sum, s) => sum + (Number(s.credits) || 0), 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academics & Course Catalog"
        subtitle="Verified subject offerings, faculty mappings, and credit distribution across your institution."
        actions={
          <PrimaryButton
            size="sm"
            onClick={() => navigate('/admin/subjects')}
            icon={<Plus className="w-4 h-4 mr-1" />}
          >
            Manage Subjects
          </PrimaryButton>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <GlassCard className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-extrabold text-[#172033]">{subjects.length} Subjects</div>
            <div className="text-xs text-[#64748B]">Active database records</div>
          </div>
        </GlassCard>

        <GlassCard className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-extrabold text-[#172033]">{departmentsCount} Departments</div>
            <div className="text-xs text-[#64748B]">Configured schools</div>
          </div>
        </GlassCard>

        <GlassCard className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xl font-extrabold text-[#172033]">{totalCredits} Credits</div>
            <div className="text-xs text-[#64748B]">Total active course credits</div>
          </div>
        </GlassCard>
      </div>

      <GlassCard className="p-5">
        <h3 className="text-base font-bold text-[#172033] mb-4">Current Subject Offerings</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-[#64748B] uppercase">
              <tr>
                <th className="px-4 py-3">Course Code</th>
                <th className="px-4 py-3">Course Title</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Lead Faculty</th>
                <th className="px-4 py-3">Credits</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((c) => (
                <tr
                  key={c._id || c.id || c.code}
                  onClick={() => navigate(`/admin/subjects/${c._id || c.id}`)}
                  className="hover:bg-slate-50/50 cursor-pointer"
                >
                  <td className="px-4 py-3 font-mono font-bold text-emerald-700">{c.code}</td>
                  <td className="px-4 py-3 font-semibold text-[#172033]">{c.name}</td>
                  <td className="px-4 py-3 text-slate-600">{c.department?.code || c.department?.name || 'Academic Dept'}</td>
                  <td className="px-4 py-3 text-slate-700">{c.assignedFaculty?.name || 'Unassigned'}</td>
                  <td className="px-4 py-3 font-semibold">{c.credits}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={c.status || 'active'} variant="active" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  )
}
