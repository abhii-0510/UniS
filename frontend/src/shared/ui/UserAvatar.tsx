import { cn } from '../utils/cn'

export interface UserAvatarProps {
  name: string
  image?: string
  role?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  statusDot?: 'online' | 'offline' | 'busy'
}

export function UserAvatar({
  name,
  image,
  role,
  size = 'md',
  className,
  statusDot,
}: UserAvatarProps) {
  const initials = name
    ? name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U'

  const sizeMap = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-16 h-16 text-lg',
  }

  const roleGradients: Record<string, string> = {
    admin: 'from-emerald-600 to-teal-700 text-white',
    faculty: 'from-violet-600 to-indigo-700 text-white',
    employee: 'from-violet-600 to-indigo-700 text-white',
    student: 'from-blue-600 to-cyan-700 text-white',
  }

  const gradient = role ? roleGradients[role.toLowerCase()] || roleGradients.student : 'from-emerald-500 to-teal-600 text-white'

  return (
    <div className="relative inline-block flex-shrink-0">
      {image ? (
        <img
          src={image}
          alt={name}
          className={cn(
            'rounded-full object-cover ring-2 ring-white shadow-xs',
            sizeMap[size],
            className
          )}
        />
      ) : (
        <div
          className={cn(
            'rounded-full flex items-center justify-center font-bold bg-gradient-to-tr ring-2 ring-white shadow-xs select-none',
            gradient,
            sizeMap[size],
            className
          )}
        >
          {initials}
        </div>
      )}

      {statusDot && (
        <span
          className={cn(
            'absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white',
            statusDot === 'online' && 'bg-emerald-500',
            statusDot === 'busy' && 'bg-amber-500',
            statusDot === 'offline' && 'bg-slate-300'
          )}
        />
      )}
    </div>
  )
}
