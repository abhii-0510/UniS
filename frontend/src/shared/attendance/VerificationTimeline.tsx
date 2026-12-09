import { CheckCircle2, Circle, XCircle } from 'lucide-react'

export interface TimelineStep {
  label: string
  status: 'done' | 'active' | 'pending' | 'failed'
  detail?: string
}

export function VerificationTimeline({ steps }: { steps: TimelineStep[] }) {
  const colsClass =
    steps.length >= 5
      ? 'grid-cols-2 sm:grid-cols-5'
      : 'grid-cols-2 sm:grid-cols-4'
  return (
    <div className={`grid ${colsClass} gap-2`}>
      {steps.map((step, i) => (
        <div
          key={i}
          className={`p-3 rounded-2xl border text-xs transition-all ${
            step.status === 'done'
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : step.status === 'failed'
              ? 'bg-rose-50/70 border-rose-200 text-rose-900'
              : step.status === 'active'
              ? 'bg-blue-50/70 border-blue-200 text-blue-900'
              : 'bg-white/60 border-slate-200/70 text-[#64748B]'
          }`}
        >
          <div className="flex items-center gap-1.5 font-bold mb-0.5">
            {step.status === 'done' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
            ) : step.status === 'failed' ? (
              <XCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
            ) : (
              <Circle
                className={`w-3.5 h-3.5 flex-shrink-0 ${
                  step.status === 'active' ? 'text-blue-600 animate-pulse' : 'text-slate-300'
                }`}
              />
            )}
            <span className="truncate">{step.label}</span>
          </div>
          {step.detail && <div className="text-[10px] opacity-80 truncate">{step.detail}</div>}
        </div>
      ))}
    </div>
  )
}
