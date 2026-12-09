import { cn } from '../utils/cn'

export function AttendanceStatusBadge({ status, className }: { status: string; className?: string }) {
  const s = (status || 'pending').toLowerCase()
  const styles: Record<string, string> = {
    present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    late: 'bg-amber-50 text-amber-700 border-amber-200',
    absent: 'bg-rose-50 text-rose-700 border-rose-200',
    excused: 'bg-blue-50 text-blue-700 border-blue-200',
    pending: 'bg-slate-100 text-slate-600 border-slate-200',
    rejected: 'bg-rose-100 text-rose-800 border-rose-300',
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    paused: 'bg-amber-50 text-amber-700 border-amber-200',
    scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
    completed: 'bg-slate-100 text-slate-700 border-slate-200',
    cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize',
        styles[s] || styles.pending,
        className
      )}
    >
      <span
        className={cn(
          'w-1.5 h-1.5 rounded-full',
          s === 'active'
            ? 'bg-emerald-500 animate-pulse'
            : s === 'present'
            ? 'bg-emerald-500'
            : s === 'late' || s === 'paused'
            ? 'bg-amber-500'
            : s === 'absent' || s === 'rejected' || s === 'cancelled'
            ? 'bg-rose-500'
            : s === 'excused' || s === 'scheduled'
            ? 'bg-blue-500'
            : 'bg-slate-400'
        )}
      />
      <span>{status}</span>
    </span>
  )
}
