import { cn } from '../utils/cn'

export type BadgeVariant =
  | 'active'
  | 'inactive'
  | 'suspended'
  | 'present'
  | 'absent'
  | 'late'
  | 'excused'
  | 'admin'
  | 'faculty'
  | 'student'
  | 'live'
  | 'warning'

export interface StatusBadgeProps {
  status: string
  variant?: BadgeVariant
  className?: string
  dot?: boolean
}

export function StatusBadge({ status, variant, className, dot = true }: StatusBadgeProps) {
  const norm = (variant || status).toLowerCase()

  const map: Record<string, { bg: string; text: string; border: string; dot: string }> = {
    active: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      border: 'border-emerald-200/80',
      dot: 'bg-emerald-500',
    },
    present: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-700',
      border: 'border-emerald-200/80',
      dot: 'bg-emerald-500',
    },
    live: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-600',
      border: 'border-emerald-200',
      dot: 'bg-emerald-500 animate-pulse',
    },
    inactive: {
      bg: 'bg-slate-100',
      text: 'text-slate-600',
      border: 'border-slate-200',
      dot: 'bg-slate-400',
    },
    suspended: {
      bg: 'bg-rose-50',
      text: 'text-rose-700',
      border: 'border-rose-200/80',
      dot: 'bg-rose-500',
    },
    absent: {
      bg: 'bg-rose-50',
      text: 'text-rose-700',
      border: 'border-rose-200/80',
      dot: 'bg-rose-500',
    },
    late: {
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      border: 'border-amber-200/80',
      dot: 'bg-amber-500',
    },
    warning: {
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      border: 'border-amber-200/80',
      dot: 'bg-amber-500',
    },
    admin: {
      bg: 'bg-indigo-50',
      text: 'text-indigo-700',
      border: 'border-indigo-200/80',
      dot: 'bg-indigo-500',
    },
    faculty: {
      bg: 'bg-violet-50',
      text: 'text-violet-700',
      border: 'border-violet-200/80',
      dot: 'bg-violet-500',
    },
    student: {
      bg: 'bg-blue-50',
      text: 'text-blue-700',
      border: 'border-blue-200/80',
      dot: 'bg-blue-500',
    },
  }

  const current = map[norm] || map.active

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize',
        current.bg,
        current.text,
        current.border,
        className
      )}
    >
      {dot && <span className={cn('w-1.5 h-1.5 rounded-full', current.dot)} />}
      <span>{status}</span>
    </span>
  )
}
