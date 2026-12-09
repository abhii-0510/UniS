import React from 'react'
import { LucideIcon, TrendingUp, TrendingDown } from 'lucide-react'
import { GlassCard } from './GlassCard'
import { cn } from '../utils/cn'

export interface StatCardProps {
  title: string
  value: string | number
  icon: LucideIcon
  change?: string
  changeType?: 'positive' | 'negative' | 'neutral'
  color?: 'emerald' | 'violet' | 'blue' | 'amber' | 'rose'
  className?: string
  subtitle?: string
}

export function StatCard({
  title,
  value,
  icon: Icon,
  change,
  changeType = 'positive',
  color = 'emerald',
  className,
  subtitle,
}: StatCardProps) {
  const colorMap = {
    emerald: {
      bg: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
    },
    violet: {
      bg: 'bg-violet-500/10 text-violet-600 border-violet-500/20',
      badge: 'bg-violet-50 text-violet-700 border-violet-200/60',
    },
    blue: {
      bg: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
      badge: 'bg-blue-50 text-blue-700 border-blue-200/60',
    },
    amber: {
      bg: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
      badge: 'bg-amber-50 text-amber-700 border-amber-200/60',
    },
    rose: {
      bg: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
      badge: 'bg-rose-50 text-rose-700 border-rose-200/60',
    },
  }

  const activeColor = colorMap[color] || colorMap.emerald

  return (
    <GlassCard className={cn('group p-5 flex flex-col justify-between', className)}>
      <div className="flex items-start justify-between">
        <div
          className={cn(
            'w-12 h-12 rounded-xl flex items-center justify-center border shadow-xs transition-transform duration-300 ease-out group-hover:scale-110',
            activeColor.bg
          )}
        >
          <Icon className="w-6 h-6" />
        </div>
        {change && (
          <div
            className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border',
              changeType === 'positive'
                ? 'bg-emerald-50 text-emerald-600 border-emerald-200/80'
                : changeType === 'negative'
                ? 'bg-rose-50 text-rose-600 border-rose-200/80'
                : 'bg-slate-50 text-slate-600 border-slate-200/80'
            )}
          >
            {changeType === 'positive' && <TrendingUp className="w-3 h-3" />}
            {changeType === 'negative' && <TrendingDown className="w-3 h-3" />}
            <span>{change}</span>
          </div>
        )}
      </div>

      <div className="mt-4">
        <div className="text-2xl lg:text-3xl font-extrabold text-[#172033] tracking-tight">
          {value}
        </div>
        <div className="text-xs lg:text-sm font-medium text-[#64748B] mt-0.5">{title}</div>
        {subtitle && <div className="text-[11px] text-[#94A3B8] mt-1">{subtitle}</div>}
      </div>
    </GlassCard>
  )
}
