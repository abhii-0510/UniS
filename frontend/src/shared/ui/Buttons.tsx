import React from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '../utils/cn'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode
  variant?: 'emerald' | 'violet' | 'blue' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  isLoading?: boolean
  icon?: React.ReactNode
  className?: string
}

export function PrimaryButton({
  children,
  variant = 'emerald',
  size = 'md',
  isLoading = false,
  icon,
  className,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const sizeClasses = {
    sm: 'px-3.5 py-1.5 text-xs',
    md: 'px-5 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base',
  }

  const variantClasses = {
    emerald: 'text-white',
    violet:
      'bg-gradient-to-r from-[#7655E8] to-[#4F46E5] text-white shadow-[0_4px_14px_rgba(118,85,232,0.35)] hover:shadow-[0_6px_20px_rgba(118,85,232,0.45)]',
    blue:
      'bg-gradient-to-r from-[#3B82F6] to-[#1D4ED8] text-white shadow-[0_4px_14px_rgba(59,130,246,0.35)] hover:shadow-[0_6px_20px_rgba(59,130,246,0.45)]',
    danger:
      'bg-gradient-to-r from-[#E65362] to-[#BE123C] text-white shadow-[0_4px_14px_rgba(230,83,98,0.35)] hover:shadow-[0_6px_20px_rgba(230,83,98,0.45)]',
  }

  const defaultThemeStyle =
    variant === 'emerald'
      ? {
          background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-dark))',
          boxShadow: '0 4px 14px rgba(var(--accent-rgb), 0.35)',
          ...style,
        }
      : style

  return (
    <button
      disabled={disabled || isLoading}
      style={defaultThemeStyle}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none hover:-translate-y-0.5 select-none',
        sizeClasses[size],
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      <span>{children}</span>
    </button>
  )
}

export function SecondaryButton({
  children,
  size = 'md',
  isLoading = false,
  icon,
  className,
  disabled,
  ...props
}: ButtonProps) {
  const sizeClasses = {
    sm: 'px-3.5 py-1.5 text-xs',
    md: 'px-5 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base',
  }

  return (
    <button
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold bg-white/70 hover:bg-white/95 backdrop-blur-md text-[#172033] border border-white/85 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none select-none',
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {isLoading ? <Loader2 className="w-4 h-4 animate-spin text-[#64748B]" /> : icon}
      <span>{children}</span>
    </button>
  )
}
