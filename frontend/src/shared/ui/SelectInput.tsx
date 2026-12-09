import React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../utils/cn'

export interface SelectOption {
  value: string | number
  label: string
}

export interface SelectInputProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  options: SelectOption[]
  error?: string
  helperText?: string
  placeholder?: string
}

export const SelectInput = React.forwardRef<HTMLSelectElement, SelectInputProps>(
  ({ label, options, error, helperText, placeholder, className, ...props }, ref) => {
    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label className="block text-xs font-semibold text-[#172033] tracking-wide">
            {label}
            {props.required && <span className="text-rose-500 ml-1">*</span>}
          </label>
        )}

        <div className="relative flex items-center">
          <select
            ref={ref}
            className={cn(
              'w-full py-2.5 pl-3.5 pr-10 rounded-xl bg-white/60 backdrop-blur-md border text-sm text-[#172033] appearance-none hover:bg-white/75 focus:bg-white/90 focus:outline-none transition-all duration-200 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] cursor-pointer',
              error
                ? 'border-rose-400/90 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                : 'border-white/80 focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500',
              className
            )}
            {...props}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <ChevronDown className="w-4 h-4 text-[#94A3B8] absolute right-3 pointer-events-none" />
        </div>

        {error ? (
          <p className="text-xs text-rose-500 font-medium">{error}</p>
        ) : helperText ? (
          <p className="text-[11px] text-[#94A3B8]">{helperText}</p>
        ) : null}
      </div>
    )
  }
)
SelectInput.displayName = 'SelectInput'
