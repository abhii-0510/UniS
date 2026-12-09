import { useState, useEffect } from 'react'
import { useSystemConfig } from '../../modules/system/SystemConfigContext'
import { cn } from '../utils/cn'

export type BrandLogoVariant = 'crest' | 'lockup'
export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface BrandLogoProps {
  variant?: BrandLogoVariant
  size?: BrandLogoSize
  className?: string
}

const CREST_SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
}

const LOCKUP_HEIGHT_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'h-10',
  sm: 'h-14',
  md: 'h-16 sm:h-20',
  lg: 'h-20 sm:h-24',
  xl: 'h-24 sm:h-28',
}

export function BrandLogo({
  variant = 'crest',
  size = 'md',
  className,
}: BrandLogoProps) {
  const { config } = useSystemConfig()
  const [customFailed, setCustomFailed] = useState(false)

  const customLogo = config.logoUrl?.trim()
  const useCustom = Boolean(customLogo && !customFailed)

  useEffect(() => {
    setCustomFailed(false)
  }, [customLogo])

  if (variant === 'lockup') {
    if (useCustom) {
      return (
        <div className={cn('inline-flex items-center justify-center gap-3 select-none', className)}>
          <img
            src={customLogo}
            alt={`${config.universityName} Logo`}
            draggable={false}
            onError={() => setCustomFailed(true)}
            className={cn(
              'w-auto object-contain rounded-xl drop-shadow-[0_8px_18px_rgba(16,185,129,0.16)]',
              LOCKUP_HEIGHT_CLASSES[size]
            )}
          />
          <div className="text-left">
            <div className="text-3xl font-extrabold tracking-tight text-[#172033] leading-none">
              Uni<span className="bg-gradient-to-r from-emerald-500 to-violet-600 bg-clip-text text-transparent">S</span>
            </div>
            <div className="text-[11px] font-medium text-[#64748B] mt-1">
              {config.brandTagline}
            </div>
          </div>
        </div>
      )
    }

    return (
      <img
        src="/unis-logo.png"
        alt="UniS — Smart Campus. Smarter Learning."
        draggable={false}
        className={cn(
          'w-auto max-w-full mx-auto object-contain select-none drop-shadow-[0_10px_24px_rgba(16,185,129,0.16)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.015]',
          LOCKUP_HEIGHT_CLASSES[size],
          className
        )}
      />
    )
  }

  return (
    <img
      src={useCustom ? customLogo : '/unis-crest.png'}
      alt={useCustom ? `${config.universityName} Emblem` : 'UniS Crest'}
      draggable={false}
      onError={() => {
        if (useCustom) setCustomFailed(true)
      }}
      className={cn(
        'object-contain select-none drop-shadow-[0_4px_10px_rgba(16,185,129,0.22)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-105',
        CREST_SIZE_CLASSES[size],
        useCustom && 'rounded-xl',
        className
      )}
    />
  )
}
