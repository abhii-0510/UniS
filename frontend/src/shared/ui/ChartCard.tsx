import React from 'react'
import { GlassCard } from './GlassCard'
import { cn } from '../utils/cn'

export interface ChartCardProps {
  title: string
  subtitle?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
  headerClassName?: string
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
  headerClassName,
}: ChartCardProps) {
  return (
    <GlassCard className={cn('p-5 flex flex-col', className)}>
      <div className={cn('flex items-center justify-between mb-4', headerClassName)}>
        <div>
          <h3 className="text-base font-bold text-[#172033] tracking-tight">{title}</h3>
          {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="flex-1 w-full">{children}</div>
    </GlassCard>
  )
}
