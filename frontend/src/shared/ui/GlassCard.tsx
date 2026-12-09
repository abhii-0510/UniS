import React from 'react'
import { motion, HTMLMotionProps } from 'framer-motion'
import { cn } from '../utils/cn'

export interface GlassCardProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode
  className?: string
  hoverEffect?: boolean
  glow?: 'none' | 'emerald' | 'violet' | 'blue' | 'amber'
}

export function GlassCard({
  children,
  className,
  hoverEffect = true,
  glow = 'none',
  ...props
}: GlassCardProps) {
  const glowStyles = {
    none: '',
    emerald: 'hover:shadow-[0_12px_32px_rgba(16,185,129,0.18)] border-emerald-500/20',
    violet: 'hover:shadow-[0_12px_32px_rgba(118,85,232,0.18)] border-violet-500/20',
    blue: 'hover:shadow-[0_12px_32px_rgba(59,130,246,0.18)] border-blue-500/20',
    amber: 'hover:shadow-[0_12px_32px_rgba(233,162,59,0.18)] border-amber-500/20',
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={hoverEffect ? { y: -2 } : undefined}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative rounded-2xl bg-gradient-to-br from-white/75 via-white/55 to-white/45 backdrop-blur-xl border border-white/85 shadow-[0_8px_32px_-4px_rgba(15,23,42,0.07),inset_0_1px_0_rgba(255,255,255,0.9)] p-5 transition-colors transition-shadow duration-200',
        hoverEffect && 'hover:from-white/85 hover:to-white/60 hover:border-white',
        glowStyles[glow],
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  )
}
