import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { BookOpen, Clock, Users, MapPin, Calendar, ArrowLeft } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatCard } from '../../shared/ui/StatCard'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton, ErrorState } from '../../shared/ui/States'
import { subjectsApi } from '../../services/api'

export function SubjectDetailPage() {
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
  if (error || !subject) return <ErrorState message={error || 'Subject not found'} onRetry={() => navigate('/faculty/academic')} />

  const enrolled = subject.enrolledStudents || []
  const slots = subject.timetableEntries || []

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${subject.code} — ${subject.name}`}
        subtitle={`${subject.program?.name || ''} • ${subject.semester?.name || ''} • ${subject.department?.name || ''}`}
        badge={subject.subjectType}
        actions={
          <SecondaryButton size="sm" onClick={() => navigate('/faculty/academic')} icon={<ArrowLeft className="w-3.5 h-3.5" />}>
            My Subjects
          </SecondaryButton>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Course Credits" value={subject.credits} icon={BookOpen} color="emerald" />
        <StatCard title="Lecture / Lab Hrs" value={`${subject.weeklyLectureHours}L + ${subject.practicalHours}P`} icon={Clock} color="violet" />
        <StatCard title="Scheduled Slots" value={slots.length} icon={Calendar} color="blue" />
        <StatCard title="Enrolled Students" value={enrolled.length} icon={Users} color="amber" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <GlassCard className="p-5">
            <h3 className="text-base font-bold text-[#172033] mb-3">Weekly Schedule Slots</h3>
            {slots.length === 0 ? (
              <p className="text-xs text-[#64748B]">No classes scheduled yet for this subject.</p>
            ) : (
              <div className="space-y-2.5">
                {slots.map((s: any) => (
                  <div key={s._id || s.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex justify-between items-center">
                    <div>
                      <div className="font-bold text-[#172033]">{s.weekday} • {s.startTime} – {s.endTime}</div>
                      <div className="text-[#64748B] flex items-center gap-2 mt-0.5">
                        <span>Section {s.section}</span>
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> Room {s.classroom?.roomNumber}</span>
                      </div>
                    </div>
                    <StatusBadge status={s.status} variant="active" />
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        </div>

        <div className="lg:col-span-7">
          <GlassCard className="p-5">
            <h3 className="text-base font-bold text-[#172033] mb-3">Enrolled Program Students</h3>
            {enrolled.length === 0 ? (
              <p className="text-xs text-[#64748B]">No students currently enrolled for this program/semester.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                    <tr>
                      <th className="px-3 py-2.5">Student Name</th>
                      <th className="px-3 py-2.5">ERP ID</th>
                      <th className="px-3 py-2.5">Section</th>
                      <th className="px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {enrolled.map((e: any) => (
                      <tr key={e._id || e.id}>
                        <td className="px-3 py-2.5 font-bold text-[#172033]">{e.student?.name}</td>
                        <td className="px-3 py-2.5 font-mono text-emerald-700 font-semibold">{e.student?.erpId}</td>
                        <td className="px-3 py-2.5 font-bold">{e.section}</td>
                        <td className="px-3 py-2.5">
                          <StatusBadge status={e.status} variant="active" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
