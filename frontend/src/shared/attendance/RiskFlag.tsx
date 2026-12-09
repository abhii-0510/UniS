import { ShieldCheck, AlertTriangle, ShieldAlert } from 'lucide-react'
import { cn } from '../utils/cn'

export function RiskFlag({
  status = 'normal',
  flags = [],
  score,
}: {
  status?: string
  flags?: string[]
  score?: number
}) {
  const s = (status || 'normal').toLowerCase()
  const config: Record<string, { label: string; cls: string; Icon: any }> = {
    normal: {
      label: 'Normal',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      Icon: ShieldCheck,
    },
    needs_review: {
      label: 'Needs Review',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      Icon: AlertTriangle,
    },
    suspicious: {
      label: 'Suspicious',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
      Icon: ShieldAlert,
    },
  }

  const item = config[s] || config.normal
  const Icon = item.Icon

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <span
        className={cn(
          'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border',
          item.cls
        )}
      >
        <Icon className="w-3 h-3" />
        <span>{item.label}</span>
        {score !== undefined && score > 0 && <span className="font-mono">({score})</span>}
      </span>
      {flags && flags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {flags.map((f, i) => (
            <span key={i} className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600">
              {f}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
