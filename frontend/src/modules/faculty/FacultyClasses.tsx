import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { BookOpen, Clock, MapPin } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { subjectsApi, timetableApi, attendanceApi } from '../../services/api'

export function FacultyClasses() {
  const navigate = useNavigate()
  const [subjects, setSubjects] = useState<any[]>([])
  const [timetable, setTimetable] = useState<any[]>([])
  const [sessions, setSessions] = useState<any[]>([])
  const [selectedSubject, setSelectedSubject] = useState<any | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const [subRes, ttRes, histRes] = await Promise.all([
          subjectsApi.getMy(),
          timetableApi.getMy(),
          attendanceApi.getFacultyHistory({}),
        ])
        if (subRes.success) {
          const list = subRes.data || []
          setSubjects(list)
          if (list.length > 0) setSelectedSubject(list[0])
        }
        if (ttRes.success) setTimetable(ttRes.data || [])
        if (histRes.success) setSessions(histRes.data || [])
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load assigned classes')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={5} />

  if (subjects.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Assigned Classes" subtitle="Subjects & class sections assigned to you." />
        <EmptyState
          icon={<BookOpen className="w-8 h-8 text-slate-400" />}
          title="No assigned subjects found"
          description="Ask an administrator to assign subjects or timetable slots to your faculty profile."
        />
      </div>
    )
  }

  const selId = selectedSubject?._id || selectedSubject?.id
  const selSlots = timetable.filter((t) => (t.subject?._id || t.subject?.id || t.subject) === selId)
  const selSessions = sessions.filter((s) => (s.subjectId?._id || s.subjectId?.id || s.subjectId) === selId)

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Assigned Classes"
        subtitle="Manage your assigned courses, timetable rooms, and recent verified sessions."
        actions={
          <PrimaryButton
            size="sm"
            variant="violet"
            onClick={() => navigate('/faculty/live-session')}
            icon={<BookOpen className="w-4 h-4 mr-1" />}
          >
            Start Live Session
          </PrimaryButton>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          {subjects.map((sub) => {
            const sid = sub._id || sub.id
            const countSlots = timetable.filter((t) => (t.subject?._id || t.subject?.id || t.subject) === sid).length
            return (
              <GlassCard
                key={sid}
                onClick={() => setSelectedSubject(sub)}
                className={`p-4 cursor-pointer transition-all border ${
                  selId === sid ? 'border-emerald-400/80 bg-white shadow-md' : 'hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono font-bold text-xs text-emerald-800">{sub.code}</span>
                  <StatusBadge status={`${sub.credits} Credits`} variant="active" />
                </div>
                <h4 className="text-base font-bold text-[#172033] mb-2">{sub.name}</h4>
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" /> {countSlots} weekly slot{countSlots === 1 ? '' : 's'}
                  </span>
                  <span className="capitalize">{sub.subjectType || 'theory'}</span>
                </div>
              </GlassCard>
            )
          })}
        </div>

        <div className="lg:col-span-7">
          {selectedSubject && (
            <GlassCard className="p-6 h-full flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between pb-4 border-b border-slate-100">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 font-mono">
                      {selectedSubject.code}
                    </span>
                    <h3 className="text-xl font-extrabold text-[#172033] mt-2">{selectedSubject.name}</h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {selectedSubject.department?.name || 'University Department'} • {selectedSubject.weeklyHours || 3} hrs/week
                    </p>
                  </div>
                </div>

                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] mt-4 mb-2">
                  Timetable Slots ({selSlots.length})
                </h4>
                <div className="space-y-2">
                  {selSlots.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No active weekly slots mapped.</p>
                  ) : (
                    selSlots.map((slot) => (
                      <div key={slot._id || slot.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                        <span><strong>{slot.weekday}</strong> • {slot.startTime}–{slot.endTime} (Sec {slot.section})</span>
                        <span className="flex items-center gap-1 text-[#64748B]">
                          <MapPin className="w-3 h-3" /> {slot.classroom?.roomNumber || 'Room'}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] mt-4 mb-2">
                  Recorded Attendance Sessions ({selSessions.length})
                </h4>
                <div className="space-y-2">
                  {selSessions.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No recorded attendance sessions yet for this subject.</p>
                  ) : (
                    selSessions.slice(0, 5).map((sess) => (
                      <div
                        key={sess._id || sess.id}
                        onClick={() => navigate(`/faculty/sessions/${sess._id || sess.id}`)}
                        className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between text-xs cursor-pointer hover:border-emerald-300"
                      >
                        <div>
                          <div className="font-bold text-[#172033]">{sess.sessionCode} • Section {sess.section}</div>
                          <div className="text-[10px] text-slate-400">{new Date(sess.startTime).toLocaleString()}</div>
                        </div>
                        <span className="font-mono font-semibold text-emerald-700 capitalize">{sess.status}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <PrimaryButton
                  size="sm"
                  onClick={() => navigate(`/faculty/subjects/${selId}`)}
                >
                  Open Subject Roster &amp; Detail
                </PrimaryButton>
              </div>
            </GlassCard>
          )}
        </div>
      </div>
    </div>
  )
}
