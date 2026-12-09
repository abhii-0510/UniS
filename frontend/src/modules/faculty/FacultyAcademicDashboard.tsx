import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BookOpen, Clock, Calendar, Users, ArrowRight } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { facultyApi } from '../../services/api'

export function FacultyAcademicDashboard() {
  const navigate = useNavigate()
  const [data, setData] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const res = await facultyApi.getMyWorkload()
        if (res.success) setData(res.data)
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load faculty academic overview')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={5} />

  const subjects = data?.assignedSubjects || []
  const timetable = data?.timetable || []
  const totalCredits = subjects.reduce((s: number, sub: any) => s + (sub.credits || 0), 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Subjects & Academic Hub"
        subtitle={`${data?.department || 'Faculty Portal'} • Track allocated courses, teaching slots, and weekly academic workload.`}
        badge={data?.erpId}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Assigned Subjects" value={subjects.length} icon={BookOpen} color="emerald" />
        <StatCard title="Classes Per Week" value={timetable.length} icon={Calendar} color="blue" />
        <StatCard title="Scheduled Hours / Wk" value={`${data?.weeklyScheduledHours ?? 0} hrs`} icon={Clock} color="violet" />
        <StatCard title="Total Course Credits" value={totalCredits} icon={Users} color="amber" />
      </div>

      <GlassCard className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-[#172033]">Allocated Subjects</h3>
            <p className="text-xs text-[#64748B]">Click any subject to view curriculum details, class slots &amp; enrolled students</p>
          </div>
          <button
            onClick={() => navigate('/faculty/teaching-timetable')}
            className="text-xs font-bold text-violet-700 hover:text-violet-800 flex items-center gap-1"
          >
            <span>Weekly Timetable</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {subjects.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-8 h-8 text-slate-400" />}
            title="No subjects assigned yet"
            description="Your academic coordinator will allocate subjects to your faculty profile."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((sub: any) => {
              const id = sub._id || sub.id
              return (
                <GlassCard
                  key={id}
                  onClick={() => navigate(`/faculty/subjects/${id}`)}
                  className="p-4 cursor-pointer hover:border-violet-300 transition-all"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-bold text-emerald-700">{sub.code}</span>
                    <StatusBadge status={sub.subjectType} variant="faculty" />
                  </div>
                  <h4 className="text-sm font-bold text-[#172033] mb-1">{sub.name}</h4>
                  <p className="text-xs text-[#64748B] mb-3">
                    {sub.program?.code} • Sem {sub.semester?.semesterNumber}
                  </p>
                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
                    <span>{sub.credits} Credits • {sub.weeklyLectureHours}L / {sub.practicalHours}P</span>
                    <span className="font-bold text-violet-700 flex items-center gap-1">
                      Details <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </GlassCard>
              )
            })}
          </div>
        )}
      </GlassCard>
    </div>
  )
}
