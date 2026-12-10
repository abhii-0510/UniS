import React from 'react'
import { motion } from 'framer-motion'

export interface BreadcrumbItem {
  label: string
  href?: string
}

export interface PageHeaderProps {
  title: string
  subtitle?: string
  breadcrumbs?: BreadcrumbItem[]
  actions?: React.ReactNode
  badge?: string
}

export function PageHeader({ title, subtitle, breadcrumbs, actions, badge }: PageHeaderProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6"
    >
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav className="flex items-center gap-1.5 text-xs text-[#64748B] mb-1.5 font-medium">
            {breadcrumbs.map((item, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <span className="text-[#CBD5E1]">/</span>}
                {item.href ? (
                  <a href={item.href} className="hover:text-emerald-600 transition-colors">
                    {item.label}
                  </a>
                ) : (
                  <span className="text-[#172033] font-semibold">{item.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h1 className="text-xl sm:text-3xl font-extrabold text-[#172033] tracking-tight break-words">
            {title}
          </h1>
          {badge && (
            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold backdrop-blur-xs border"
              style={{
                backgroundColor: 'var(--accent-light)',
                color: 'var(--accent-dark)',
                borderColor: 'var(--accent-border)',
              }}
            >
              {badge}
            </span>
          )}
        </div>
        {subtitle && !/[.]$/.test(subtitle.trim()) && subtitle.trim().length <= 56 && (
          <p className="text-sm text-[#64748B] mt-1">{subtitle}</p>
        )}
      </div>

      {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
    </motion.div>
  )
}
