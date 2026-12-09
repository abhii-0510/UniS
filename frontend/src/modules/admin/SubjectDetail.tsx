import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { BookOpen, User, Clock, Calendar, ArrowLeft, MapPin } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton, ErrorState } from '../../shared/ui/States'
import { subjectsApi } from '../../services/api'

export function SubjectDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [subject, setSubject] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      if (!id) return
      setIsLoading(true)
      try {
        const res = await subjectsApi.getOne(id)
        if (res.success) setSubject(res.data)
      } catch (err: any) {
        setError(err.response?.data?.message || 'Subject not found')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [id])

  if (isLoading) return <LoadingSkeleton rows={5} />
  if (error || !subject) return <ErrorState message={error || 'Subject not found'} onRetry={() => navigate('/admin/subjects')} />

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${subject.code} — ${subject.name}`}
        subtitle={`${subject.department?.name || ''} • ${subject.program?.name || ''} • ${subject.semester?.name || ''}`}
        badge={subject.subjectType}
        breadcrumbs={[
          { label: 'Subjects', href: '/admin/subjects' },
          { label: subject.code },
        ]}
        actions={
          <SecondaryButton size="sm" onClick={() => navigate('/admin/subjects')} icon={<ArrowLeft className="w-3.5 h-3.5" />}>
            All Subjects
          </SecondaryButton>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Credits" value={subject.credits} icon={BookOpen} color="emerald" />
        <StatCard title="Lecture Hours / Wk" value={`${subject.weeklyLectureHours} hrs`} icon={Clock} color="blue" />
        <StatCard title="Practical Hours / Wk" value={`${subject.practicalHours} hrs`} icon={Clock} color="violet" />
        <StatCard title="Scheduled Classes" value={subject.timetableEntries?.length || 0} icon={Calendar} color="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <GlassCard className="p-5 space-y-4">
            <h3 className="text-base font-bold text-[#172033] flex items-center gap-2">
              <User className="w-4 h-4 text-emerald-600" /> Assigned Lead Faculty
            </h3>
            {subject.assignedFaculty ? (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
                <div className="text-sm font-extrabold text-[#172033]">{subject.assignedFaculty.name}</div>
                <div className="font-mono font-bold text-emerald-700">{subject.assignedFaculty.erpId}</div>
                <div className="text-[#64748B]">{subject.assignedFaculty.email}</div>
              </div>
            ) : (
              <p className="text-xs text-amber-600 font-semibold">No faculty assigned yet.</p>
            )}
          </GlassCard>
        </div>

        <div className="lg:col-span-7">
          <GlassCard className="p-5">
            <h3 className="text-base font-bold text-[#172033] mb-3">Scheduled Weekly Lectures</h3>
            {(subject.timetableEntries || []).length === 0 ? (
              <p className="text-xs text-[#64748B]">No timetable slots currently scheduled for this subject.</p>
            ) : (
              <div className="space-y-2.5">
                {subject.timetableEntries.map((slot: any) => (
                  <div key={slot._id || slot.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-[#172033]">
                        {slot.weekday} • {slot.startTime} – {slot.endTime}
                      </div>
                      <div className="text-[#64748B] flex items-center gap-2 mt-0.5">
                        <span>Section {slot.section}</span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> Room {slot.classroom?.roomNumber}
                        </span>
                      </div>
                    </div>
                    <StatusBadge status={slot.status} variant="active" />
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
