import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { GraduationCap, Building2, Calendar, Layers, History } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { enrollmentsApi } from '../../services/api'
import { useAuth } from '../auth/AuthContext'

export function AcademicProfilePage() {
  const { user } = useAuth()
  const [enrollments, setEnrollments] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const res = await enrollmentsApi.getMy()
        if (res.success) setEnrollments(res.data)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load academic profile')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={5} />

  const active = enrollments.find((e) => e.status === 'active') || enrollments[0]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Profile & Enrollment"
        subtitle="Official university program registration, section allocation, and academic progression history."
        badge={user?.erpId}
      />

      {!active ? (
        <EmptyState
          icon={<GraduationCap className="w-8 h-8 text-slate-400" />}
          title="No active program enrollment"
          description="Contact Academic Administration to assign your program, semester, and section."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Program" value={active.program?.code || 'N/A'} icon={GraduationCap} color="emerald" subtitle={active.program?.name} />
            <StatCard title="Department" value={active.program?.department?.code || 'CSE'} icon={Building2} color="blue" subtitle={active.program?.department?.name} />
            <StatCard title="Academic Year" value={active.academicYear?.name || '2026-27'} icon={Calendar} color="violet" subtitle={active.semester?.name} />
            <StatCard title="Assigned Section" value={active.section} icon={Layers} color="amber" subtitle={`Enrolled ${new Date(active.enrollmentDate).toLocaleDateString()}`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6">
              <GlassCard className="p-5 space-y-3 text-xs">
                <h3 className="text-base font-bold text-[#172033]">Current Enrollment Record</h3>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2.5">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Student Name:</span>
                    <span className="font-bold text-[#172033]">{active.student?.name || user?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">University ERP ID:</span>
                    <span className="font-mono font-bold text-emerald-700">{active.student?.erpId || user?.erpId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Program Track:</span>
                    <span className="font-bold text-[#172033]">{active.program?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Current Semester:</span>
                    <span className="font-bold text-[#172033]">{active.semester?.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Status:</span>
                    <StatusBadge status={active.status} variant="active" />
                  </div>
                </div>
              </GlassCard>
            </div>

            <div className="lg:col-span-6">
              <GlassCard className="p-5 text-xs">
                <h3 className="text-base font-bold text-[#172033] mb-3 flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600" /> Section Transfer History
                </h3>
                {(active.transferHistory || []).length === 0 ? (
                  <p className="text-[#64748B] py-4">No section transfers recorded for this academic term.</p>
                ) : (
                  <div className="space-y-2">
                    {active.transferHistory.map((item: any, idx: number) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-[#172033]">{item.fromSection} &rarr; {item.toSection}</div>
                          <div className="text-[#64748B]">{item.reason || 'Administrative section update'}</div>
                        </div>
                        <span className="text-slate-400">{new Date(item.transferredAt).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
