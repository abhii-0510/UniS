import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { BookOpen, User, Clock } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { enrollmentsApi, subjectsApi } from '../../services/api'

export function EnrolledSubjectsPage() {
  const [subjects, setSubjects] = useState<any[]>([])
  const [enrollment, setEnrollment] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const enrRes = await enrollmentsApi.getMy()
        const active = enrRes.data?.find((e: any) => e.status === 'active') || enrRes.data?.[0]
        setEnrollment(active || null)

        const progId = active?.program?._id || active?.program
        const semId = active?.semester?._id || active?.semester
        const subRes = await subjectsApi.list(progId && semId ? { program: progId, semester: semId } : {})
        if (subRes.success) setSubjects(subRes.data)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load enrolled subjects')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={4} />

  const totalCredits = subjects.reduce((sum, s) => sum + (s.credits || 0), 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Enrolled Subjects"
        subtitle={
          enrollment
            ? `${enrollment.program?.name} • ${enrollment.semester?.name} • Section ${enrollment.section}`
            : 'Registered curriculum courses & assigned instructors'
        }
        badge={`${subjects.length} Subjects • ${totalCredits} Credits`}
      />

      {subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-8 h-8 text-slate-400" />}
          title="No enrolled subjects found"
          description="Subjects linked to your active program semester will appear here automatically."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((sub) => (
            <GlassCard key={sub._id || sub.id} className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono font-extrabold text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {sub.code}
                  </span>
                  <StatusBadge
                    status={sub.subjectType}
                    variant={sub.subjectType === 'Laboratory' || sub.subjectType === 'Practical' ? 'faculty' : 'active'}
                  />
                </div>

                <h3 className="text-base font-bold text-[#172033] mb-1">{sub.name}</h3>
                <p className="text-xs text-[#64748B] mb-4">{sub.credits} Academic Credits</p>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" /> Instructor
                    </span>
                    <span className="font-bold text-[#172033]">
                      {sub.assignedFaculty?.name || 'TBA'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" /> Weekly Contact
                    </span>
                    <span className="font-semibold text-[#172033]">
                      {sub.weeklyLectureHours}L / {sub.practicalHours}P hrs
                    </span>
                  </div>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}
