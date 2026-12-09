import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Layers, MapPin, UserCheck, Users } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton, EmptyState } from '../../shared/ui/States'
import { attendanceApi, classroomsApi, timetableApi } from '../../services/api'

export function ClassroomInfoPage() {
  const navigate = useNavigate()
  const [classrooms, setClassrooms] = useState<any[]>([])
  const [myRoomIds, setMyRoomIds] = useState<Set<string>>(new Set())
  const [liveSessionByRoom, setLiveSessionByRoom] = useState<Map<string, any>>(new Map())
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      try {
        const [roomRes, ttRes, sessRes] = await Promise.all([
          classroomsApi.list(),
          timetableApi.getMy(),
          attendanceApi.listSessions(),
        ])
        if (roomRes.success) setClassrooms(roomRes.data)
        if (ttRes.success) {
          const ids = new Set<string>(
            ttRes.data.map((t: any) => t.classroom?._id || t.classroom?.id || t.classroom).filter(Boolean)
          )
          setMyRoomIds(ids)
        }
        if (sessRes.success) {
          const activeMap = new Map<string, any>()
          for (const s of sessRes.data || []) {
            if (s.status === 'active') {
              const rid = s.classroomId?._id || s.classroomId?.id || s.classroomId
              if (rid) activeMap.set(rid, s)
            }
          }
          setLiveSessionByRoom(activeMap)
        }
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load classroom directory')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={4} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Classrooms & Labs"
        subtitle="Room locations, building blocks, seating capacities, and available equipment."
        badge={`${classrooms.length} Campus Rooms`}
      />

      {classrooms.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-8 h-8 text-slate-400" />}
          title="No classrooms available"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {classrooms.map((c) => {
            const id = c._id || c.id
            const liveSess = liveSessionByRoom.get(id)
            const isScheduled = myRoomIds.has(id) || Boolean(liveSess)
            return (
              <GlassCard
                key={id}
                className={`p-5 flex flex-col justify-between ${isScheduled ? 'border-emerald-300 bg-gradient-to-br from-emerald-50/30 via-white to-white' : ''}`}
              >
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <span className="px-3 py-1 rounded-xl bg-blue-50 text-blue-700 font-mono font-extrabold text-sm">
                      {c.roomNumber}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {liveSess ? (
                        <StatusBadge status="Live Session" variant="live" />
                      ) : isScheduled ? (
                        <StatusBadge status="My Class" variant="present" />
                      ) : null}
                      <StatusBadge status={c.roomType} variant="student" />
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-[#172033]">{c.building}</h3>
                  <p className="text-xs text-[#64748B] flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" /> {c.floor}
                  </p>

                  <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between">
                    <span className="text-[#64748B] flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" /> Seating Capacity
                    </span>
                    <span className="font-bold text-[#172033]">{c.capacity} seats</span>
                  </div>

                  {Array.isArray(c.facilities) && c.facilities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {c.facilities.map((fac: string, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-[#64748B]">
                          {fac}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {isScheduled && (
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <PrimaryButton
                      type="button"
                      size="sm"
                      className="w-full"
                      icon={<UserCheck className="w-4 h-4" />}
                      onClick={() => navigate('/student/mark-attendance')}
                    >
                      {liveSess
                        ? `Mark Attendance (${liveSess.subjectId?.code || liveSess.section})`
                        : 'Mark Attendance'}
                    </PrimaryButton>
                  </div>
                )}
              </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}
