import { cn } from '../utils/cn'

export function RiskCategoryBadge({
  category,
  confidence,
  size = 'sm',
}: {
  category: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | string
  confidence?: string
  size?: 'xs' | 'sm'
}) {
  const norm = (category || 'LOW').toUpperCase()
  const styles: Record<string, string> = {
    LOW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MODERATE: 'bg-amber-50 text-amber-800 border-amber-200',
    HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
    CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200',
  }

  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <span
        className={cn(
          'inline-flex items-center rounded-full border font-bold tracking-wide',
          size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs',
          styles[norm] || styles.LOW
        )}
      >
        {norm} RISK
      </span>
      {confidence && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-[#64748B] border border-slate-200">
          {confidence === 'insufficient_data' ? 'Insufficient data' : `${confidence} conf.`}
        </span>
      )}
    </span>
  )
}
