import React from 'react'
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react'
import { PrimaryButton, SecondaryButton } from './Buttons'
import { GlassCard } from './GlassCard'

export interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: {
    label: string
    onClick: () => void
    icon?: React.ReactNode
  }
}

export function EmptyState({
  icon = <Inbox className="w-10 h-10 text-slate-400" />,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center rounded-2xl bg-white/50 border border-dashed border-slate-200">
      <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mb-3 text-slate-400">
        {icon}
      </div>
      <h3 className="text-base font-bold text-[#172033] mb-1">{title}</h3>
      {description && (
        <p className="text-xs text-[#64748B] max-w-sm mb-5 leading-relaxed">{description}</p>
      )}
      {action && (
        <PrimaryButton size="sm" onClick={action.onClick} icon={action.icon}>
          {action.label}
        </PrimaryButton>
      )}
    </div>
  )
}

export interface ErrorStateProps {
  title?: string
  message: string
  onRetry?: () => void
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <GlassCard className="p-8 text-center flex flex-col items-center justify-center border-rose-200 bg-rose-50/40">
      <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-3">
        <AlertCircle className="w-6 h-6" />
      </div>
      <h3 className="text-base font-bold text-rose-900 mb-1">{title}</h3>
      <p className="text-xs text-rose-700/80 max-w-md mb-4">{message}</p>
      {onRetry && (
        <SecondaryButton size="sm" onClick={onRetry} icon={<RefreshCw className="w-3.5 h-3.5" />}>
          Try Again
        </SecondaryButton>
      )}
    </GlassCard>
  )
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="w-full space-y-3 p-4 bg-white/60 rounded-2xl border border-white/80 animate-pulse">
      <div className="h-6 bg-slate-200/70 rounded w-1/3" />
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 bg-slate-200/50 rounded-xl" />
        ))}
      </div>
    </div>
  )
}
