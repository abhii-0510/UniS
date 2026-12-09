import { Clock, MapPin, User, Edit2, Trash2 } from 'lucide-react'
import { GlassCard } from './GlassCard'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

const TYPE_STYLES: Record<string, string> = {
  Theory: 'bg-emerald-50/85 border-emerald-200/90 text-emerald-900',
  Laboratory: 'bg-violet-50/85 border-violet-200/90 text-violet-900',
  Practical: 'bg-violet-50/85 border-violet-200/90 text-violet-900',
  Elective: 'bg-blue-50/85 border-blue-200/90 text-blue-900',
  Project: 'bg-amber-50/85 border-amber-200/90 text-amber-900',
}

export interface WeeklyCalendarGridProps {
  entries: any[]
  isLoading?: boolean
  onEdit?: (entry: any) => void
  onDelete?: (entry: any) => void
  emptyText?: string
}

export function WeeklyCalendarGrid({
  entries,
  isLoading = false,
  onEdit,
  onDelete,
  emptyText = 'No classes scheduled',
}: WeeklyCalendarGridProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {DAYS.map((day) => (
          <GlassCard key={day} className="p-3.5 min-h-[240px] animate-pulse">
            <div className="h-5 w-20 bg-slate-200/70 rounded mb-3" />
            <div className="h-24 bg-slate-100 rounded-xl mb-2" />
            <div className="h-24 bg-slate-100 rounded-xl" />
          </GlassCard>
        ))}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
      {DAYS.map((day) => {
        const daySlots = entries
          .filter((e) => e.weekday === day)
          .sort((a, b) => a.startTime.localeCompare(b.startTime))

        return (
          <GlassCard key={day} className="p-3.5 flex flex-col min-h-[260px]">
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
              <span className="text-xs font-extrabold text-[#172033] tracking-tight uppercase">
                {day}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-[#64748B]">
                {daySlots.length}
              </span>
            </div>

            {daySlots.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-center py-8 px-2">
                <p className="text-[11px] text-slate-400 font-medium">{emptyText}</p>
              </div>
            ) : (
              <div className="space-y-2.5 flex-1">
                {daySlots.map((slot) => {
                  const id = slot._id || slot.id
                  const subjectType = slot.subject?.subjectType || 'Theory'
                  const cardStyle = TYPE_STYLES[subjectType] || TYPE_STYLES.Theory

                  return (
                    <div
                      key={id}
                      className={`p-3 rounded-xl border shadow-2xs transition-all hover:shadow-sm ${cardStyle}`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-white/80 text-[#172033]">
                          {slot.subject?.code || 'SUB'}
                        </span>
                        <span className="text-[10px] font-bold uppercase opacity-75">
                          {slot.section}
                        </span>
                      </div>

                      <div className="text-xs font-bold leading-snug line-clamp-2 mb-2">
                        {slot.subject?.name || 'Untitled Subject'}
                      </div>

                      <div className="space-y-1 text-[11px] opacity-85">
                        <div className="flex items-center gap-1 font-semibold">
                          <Clock className="w-3 h-3 flex-shrink-0" />
                          <span>
                            {slot.startTime} – {slot.endTime}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">
                            Room {slot.classroom?.roomNumber || 'TBA'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 truncate">
                          <User className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{slot.faculty?.name || 'Faculty'}</span>
                        </div>
                      </div>

                      {(onEdit || onDelete) && (
                        <div className="mt-2 pt-2 border-t border-black/5 flex items-center justify-end gap-1">
                          {onEdit && (
                            <button
                              type="button"
                              onClick={() => onEdit(slot)}
                              className="p-1 rounded-lg bg-white/70 hover:bg-white text-slate-700 transition-colors"
                              title="Edit slot"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          )}
                          {onDelete && (
                            <button
                              type="button"
                              onClick={() => onDelete(slot)}
                              className="p-1 rounded-lg bg-white/70 hover:bg-rose-50 text-rose-600 transition-colors"
                              title="Remove slot"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </GlassCard>
        )
      })}
    </div>
  )
}
