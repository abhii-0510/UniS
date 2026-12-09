import { useState, useRef, useEffect, useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Building2, ChevronDown, Check, MapPin, Search, PlusCircle } from 'lucide-react'
import { useSystemConfig, type UniversityOption } from '../../modules/system/SystemConfigContext'
import { cn } from '../utils/cn'

interface UniversitySelectProps {
  variant?: 'field' | 'pill'
  label?: string
  valueName?: string
  placeholder?: string
  syncGlobalSelection?: boolean
  onSelectUniversity?: (uni: UniversityOption) => void
  className?: string
  align?: 'left' | 'right' | 'center'
}

export function UniversitySelect({
  variant = 'field',
  label,
  valueName,
  placeholder = 'Select your university',
  syncGlobalSelection = true,
  onSelectUniversity,
  className,
  align = 'left',
}: UniversitySelectProps) {
  const { config, universities, selectedUniversity, selectUniversity } = useSystemConfig()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [customMode, setCustomMode] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customShort, setCustomShort] = useState('')
  const [customCity, setCustomCity] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const activeName = valueName || selectedUniversity?.name || config.universityName || ''
  const rawShort = selectedUniversity?.shortName || config.universityShortName || 'CAMPUS'
  const activeShort = rawShort === 'UNIS' ? 'CAMPUS' : rawShort
  const activeLocation = selectedUniversity?.campusLocation || config.campusLocation || 'Main Campus'

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setCustomMode(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setCustomMode(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  useEffect(() => {
    if (open && !customMode) {
      const id = setTimeout(() => searchInputRef.current?.focus(), 60)
      return () => clearTimeout(id)
    }
  }, [open, customMode])

  const filteredUniversities = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return universities
    return universities.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.shortName.toLowerCase().includes(q) ||
        u.campusLocation.toLowerCase().includes(q)
    )
  }, [universities, query])

  const handleChoose = (uni: UniversityOption) => {
    if (syncGlobalSelection) {
      selectUniversity(uni)
    }
    onSelectUniversity?.(uni)
    setOpen(false)
    setCustomMode(false)
    setQuery('')
  }

  const handleApplyCustom = () => {
    const cleanName = customName.trim()
    if (!cleanName) return
    const autoShort =
      customShort.trim().toUpperCase() ||
      cleanName
        .split(/\s+/)
        .map((w) => w[0] || '')
        .join('')
        .toUpperCase()
        .slice(0, 6) ||
      'UNIV'

    const customUni: UniversityOption = {
      id: `custom-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
      name: cleanName,
      shortName: autoShort,
      campusLocation: customCity.trim() || 'Main Campus',
      latitude: config.defaultCampusLatitude,
      longitude: config.defaultCampusLongitude,
    }
    handleChoose(customUni)
    setCustomName('')
    setCustomShort('')
    setCustomCity('')
  }

  return (
    <div ref={containerRef} className={cn('relative', variant === 'field' ? 'w-full space-y-1.5' : 'inline-flex max-w-full min-w-0', className)}>
      {label && variant === 'field' && (
        <label className="block text-xs font-semibold text-[#172033] tracking-wide">
          {label}
        </label>
      )}

      {variant === 'pill' ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Select University"
          style={
            open
              ? {
                  borderColor: 'var(--accent-primary)',
                  boxShadow: '0 0 0 3px rgba(var(--accent-rgb), 0.18)',
                }
              : undefined
          }
          className={cn(
            'inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white/70 hover:bg-white/95 backdrop-blur-xl border border-white/85 shadow-sm transition-all duration-200 cursor-pointer text-left max-w-full'
          )}
        >
          <span
            className="w-2 h-2 rounded-full animate-pulse flex-shrink-0"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          />
          <span
            className="text-[11px] sm:text-xs font-bold leading-tight whitespace-normal break-words"
            style={{ color: 'var(--accent-dark)' }}
          >
            {activeName || placeholder}
          </span>
          <span
            className="hidden sm:inline-block px-1.5 py-0.5 rounded-md text-[9px] font-extrabold flex-shrink-0"
            style={{ backgroundColor: 'var(--accent-light)', color: 'var(--accent-dark)' }}
          >
            {activeShort}
          </span>
          <ChevronDown
            className={cn(
              'w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200',
              open && 'rotate-180'
            )}
            style={{ color: 'var(--accent-dark)' }}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={label || 'Select University'}
          style={
            open
              ? {
                  borderColor: 'var(--accent-primary)',
                  boxShadow: '0 0 0 3px rgba(var(--accent-rgb), 0.18)',
                }
              : undefined
          }
          className={cn(
            'w-full py-2.5 px-3.5 rounded-xl bg-white/65 hover:bg-white/85 backdrop-blur-md border border-white/85 text-left flex items-center justify-between gap-2.5 transition-all duration-200 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] cursor-pointer',
            open && 'bg-white/95'
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className="w-8 h-8 rounded-xl border flex items-center justify-center flex-shrink-0"
              style={{
                backgroundColor: 'var(--accent-light)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent-mid)',
              }}
            >
              <Building2 className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-bold text-[#172033] leading-snug whitespace-normal break-words">
                {activeName || placeholder}
              </div>
              <div className="text-[10px] text-[#64748B] flex items-start gap-1 mt-0.5 leading-tight">
                <MapPin className="w-2.5 h-2.5 flex-shrink-0 mt-0.5" style={{ color: 'var(--accent-mid)' }} />
                <span className="whitespace-normal break-words">{activeLocation}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
              style={{ backgroundColor: 'var(--accent-light)', color: 'var(--accent-dark)' }}
            >
              {activeShort}
            </span>
            <ChevronDown
              className={cn(
                'w-4 h-4 text-[#64748B] transition-transform duration-200',
                open && 'rotate-180'
              )}
            />
          </div>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            role="listbox"
            className={cn(
              'absolute mt-2 z-50 rounded-2xl bg-white/95 backdrop-blur-2xl border border-white/90 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.22)] overflow-hidden text-left',
              variant === 'pill' ? 'w-[min(92vw,28rem)]' : 'w-full min-w-[290px]',
              variant === 'pill' && align === 'center' && 'left-1/2 -translate-x-1/2',
              variant === 'pill' && align === 'right' && 'right-0',
              variant === 'pill' && align === 'left' && 'left-0',
              variant === 'field' && 'left-0 right-0'
            )}
          >
            {!customMode ? (
              <>
                <div className="p-2.5 border-b border-slate-200/70 bg-slate-50/70">
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search university, code, or city..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs text-[#172033] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                  {filteredUniversities.length === 0 ? (
                    <div className="py-5 px-3 text-center text-xs text-slate-500">
                      No matching universities found.
                    </div>
                  ) : (
                    filteredUniversities.map((uni) => {
                      const isSelected = activeName.toLowerCase() === uni.name.toLowerCase()
                      return (
                        <button
                          key={uni.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleChoose(uni)}
                          className={cn(
                            'w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-all duration-150 cursor-pointer',
                            isSelected
                              ? 'bg-emerald-50/90 border border-emerald-200/70'
                              : 'hover:bg-slate-100/75 border border-transparent'
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[#172033] leading-snug whitespace-normal break-words">
                              {uni.name}
                            </div>
                            <div className="text-[10px] text-[#64748B] whitespace-normal break-words mt-0.5">
                              {uni.campusLocation}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded-md text-[10px] font-extrabold',
                                isSelected
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200/70 text-slate-700'
                              )}
                            >
                              {uni.shortName}
                            </span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>

                <div className="p-2 border-t border-slate-200/70 bg-slate-50/60">
                  <button
                    type="button"
                    onClick={() => setCustomMode(true)}
                    className="w-full px-3 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Enter Custom University / Campus</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#172033]">Custom University</span>
                  <button
                    type="button"
                    onClick={() => setCustomMode(false)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Back to list
                  </button>
                </div>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Full University Name *"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customShort}
                    onChange={(e) => setCustomShort(e.target.value)}
                    placeholder="Short Code (e.g. MIT)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <input
                    type="text"
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    placeholder="City / Campus"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCustom}
                  disabled={!customName.trim()}
                  className="w-full py-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  Select Custom University
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
