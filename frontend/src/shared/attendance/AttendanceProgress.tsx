import { GlassCard } from '../ui/GlassCard'

export function AttendanceProgress({
  stats,
  totalEnrolled,
}: {
  stats?: { present?: number; late?: number; absent?: number; excused?: number; suspicious?: number }
  totalEnrolled?: number
}) {
  const present = stats?.present || 0
  const late = stats?.late || 0
  const excused = stats?.excused || 0
  const absent = stats?.absent || 0
  const total = Math.max(totalEnrolled || present + late + excused + absent || 0, 1)
  const attended = present + late + excused
  const pct = Math.min(100, Math.round((attended / total) * 100))

  return (
    <GlassCard className="p-4 space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-[#172033]">Live Session Turnout</span>
        <span className="font-mono font-extrabold text-emerald-700">
          {attended} / {totalEnrolled || attended} Attended ({pct}%)
        </span>
      </div>

      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
        <div
          className="h-full bg-emerald-500 transition-all duration-500"
          style={{ width: `${(present / total) * 100}%` }}
        />
        <div
          className="h-full bg-amber-400 transition-all duration-500"
          style={{ width: `${(late / total) * 100}%` }}
        />
        <div
          className="h-full bg-blue-400 transition-all duration-500"
          style={{ width: `${(excused / total) * 100}%` }}
        />
      </div>

      <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
        <div className="p-2 rounded-xl bg-emerald-50/70 text-emerald-800 font-bold">Present: {present}</div>
        <div className="p-2 rounded-xl bg-amber-50/70 text-amber-800 font-bold">Late: {late}</div>
        <div className="p-2 rounded-xl bg-blue-50/70 text-blue-800 font-bold">Excused: {excused}</div>
        <div className="p-2 rounded-xl bg-rose-50/70 text-rose-800 font-bold">
          Flagged: {stats?.suspicious || 0}
        </div>
      </div>
    </GlassCard>
  )
}
