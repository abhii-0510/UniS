import { CheckCircle2, Clock, XCircle, AlertTriangle } from 'lucide-react'
import { GlassCard } from '../ui/GlassCard'
import { StatCard } from '../ui/StatCard'

export function AttendanceSummary({ summary }: { summary: any }) {
  if (!summary) return null

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Overall Attendance"
          value={`${summary.overallPercentage ?? 100}%`}
          icon={CheckCircle2}
          color={summary.overallPercentage >= 75 ? 'emerald' : 'rose'}
          subtitle={`${summary.attended ?? 0} of ${summary.total ?? 0} classes`}
        />
        <StatCard title="On-Time (Present)" value={summary.present ?? 0} icon={CheckCircle2} color="blue" />
        <StatCard title="Late Check-ins" value={summary.late ?? 0} icon={Clock} color="amber" />
        <StatCard title="Absent Classes" value={summary.absent ?? 0} icon={XCircle} color="rose" />
      </div>

      {Array.isArray(summary.subjects) && summary.subjects.length > 0 && (
        <GlassCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-[#172033]">Subject-wise Attendance Standing</h3>
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              Min Threshold: 75%
            </span>
          </div>

          <div className="space-y-3">
            {summary.subjects.map((sub: any) => (
              <div
                key={sub.subjectId}
                className={`p-3.5 rounded-2xl border ${
                  sub.atRisk ? 'bg-rose-50/40 border-rose-200' : 'bg-white/80 border-slate-200/80'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-emerald-800">{sub.code}</span>
                    <span className="font-bold text-[#172033]">{sub.name}</span>
                    {sub.atRisk && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                        <AlertTriangle className="w-3 h-3" /> Below 75%
                      </span>
                    )}
                  </div>
                  <div className="font-mono font-extrabold text-sm text-[#172033]">
                    {sub.attended}/{sub.total} ({sub.percentage}%)
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${sub.atRisk ? 'bg-rose-500' : 'bg-emerald-500'}`}
                    style={{ width: `${sub.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  )
}
