import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Clock, MapPin, Calendar } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton } from '../../shared/ui/States'
import { timetableApi } from '../../services/api'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function StudentTimetable() {
  const [activeDay, setActiveDay] = useState('Monday')
  const [slots, setSlots] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const res = await timetableApi.getMy()
        if (res.success) setSlots(res.data || [])
      } catch (err: any) {
        toast.error(err.response?.data?.message || 'Failed to load class timetable')
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [])

  if (isLoading) return <LoadingSkeleton rows={4} />

  const daySlots = slots
    .filter((s) => s.weekday === activeDay)
    .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Timetable"
        subtitle="Live weekly academic lecture schedule from your active institutional enrollment."
        badge={`${slots.length} Slots`}
      />

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {WEEKDAYS.map((day) => (
          <button
            key={day}
            onClick={() => setActiveDay(day)}
            className={`px-5 py-2.5 rounded-full text-xs font-bold transition-all shadow-xs ${
              activeDay === day
                ? 'bg-gradient-to-r from-[#10B981] to-[#047857] text-white shadow-emerald-500/25'
                : 'bg-white/80 border border-slate-200/80 text-slate-700 hover:bg-white'
            }`}
          >
            {day}
          </button>
        ))}
      </div>

      {daySlots.length === 0 ? (
        <GlassCard className="p-8 text-center text-xs text-[#64748B]">
          No scheduled classes on {activeDay}.
        </GlassCard>
      ) : (
        <div className="space-y-3.5">
          {daySlots.map((slot) => (
            <GlassCard key={slot._id || slot.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-800">{slot.subject?.code || 'SUB'}</span>
                    <StatusBadge status={slot.sessionType || 'Lecture'} variant="active" />
                  </div>
                  <h4 className="text-base font-bold text-[#172033] mt-1">{slot.subject?.name || 'Course Lecture'}</h4>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B] mt-1">
                    <span className="flex items-center gap-1 font-semibold text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-slate-400" /> {slot.startTime} - {slot.endTime}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" /> Room {slot.classroom?.roomNumber || 'Campus'}
                    </span>
                    <span>{slot.faculty?.name || 'Faculty'}</span>
                  </div>
                </div>
              </div>

              <div className="self-end sm:self-center">
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                  Geofenced Room
                </span>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  )
}
