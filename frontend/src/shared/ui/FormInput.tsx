import React, { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '../utils/cn'

export interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  icon?: React.ReactNode
  isPassword?: boolean
}

export const FormInput = React.forwardRef<HTMLInputElement, FormInputProps>(
  ({ label, error, helperText, icon, isPassword, className, type = 'text', ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false)
    const inputType = isPassword ? (showPassword ? 'text' : 'password') : type

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label className="block text-xs font-semibold text-[#172033] tracking-wide">
            {label}
            {props.required && <span className="text-rose-500 ml-1">*</span>}
          </label>
        )}

        <div className="relative flex items-center">
          {icon && (
            <div className="absolute left-3.5 pointer-events-none text-[#94A3B8]">{icon}</div>
          )}

          <input
            ref={ref}
            type={inputType}
            className={cn(
              'w-full py-2.5 px-3.5 rounded-xl bg-white/60 backdrop-blur-md border text-sm text-[#172033] placeholder-[#94A3B8] transition-all duration-200 hover:bg-white/75 focus:bg-white/90 focus:outline-none shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)]',
              icon && 'pl-10',
              isPassword && 'pr-10',
              error
                ? 'border-rose-400/90 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                : 'border-white/80 focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500',
              className
            )}
            {...props}
          />

          {isPassword && (
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 p-1 text-[#94A3B8] hover:text-[#172033] transition-colors"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}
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
FormInput.displayName = 'FormInput'
