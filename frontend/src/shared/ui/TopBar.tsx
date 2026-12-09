import { useState, useRef, useEffect } from 'react'
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  User,
  Settings as SettingsIcon,
} from 'lucide-react'
import { useAuth, type AuthUser } from '../../modules/auth/AuthContext'
import { useNotifications } from '../../modules/notifications/NotificationContext'
import { useNavigate } from 'react-router-dom'
import { NotificationPanel } from './NotificationPanel'
import { UserAvatar } from './UserAvatar'
import { cn } from '../utils/cn'
import { useSystemConfig } from '../../modules/system/SystemConfigContext'
import { BrandLogo } from './BrandLogo'
import { UniversitySelect } from './UniversitySelect'

interface TopBarProps {
  onMobileMenuClick: () => void
  user: AuthUser | null
}

export function TopBar({ onMobileMenuClick, user }: TopBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const { config } = useSystemConfig()
  const { logout } = useAuth()
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications()
  const navigate = useNavigate()

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const currentRole = user?.role === 'employee' ? 'faculty' : (user?.role || 'admin')

  return (
    <header className="bg-gradient-to-r from-white/70 via-white/60 to-white/70 backdrop-blur-2xl border-b border-white/80 sticky top-0 z-20 shadow-[0_4px_24px_-6px_rgba(15,23,42,0.05)]">
      {/* Main Topbar */}
      <div className="min-h-16 py-2 flex items-center justify-between px-4 sm:px-6 gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            onClick={onMobileMenuClick}
            className="lg:hidden flex-shrink-0 p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Open mobile menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Compact mobile brand crest */}
          <div className="flex sm:hidden items-center gap-2 flex-shrink-0">
            <BrandLogo variant="crest" size="sm" />
            <span className="font-extrabold text-base text-[#172033] tracking-tight">
              Uni<span className="theme-gradient-text">S</span>
            </span>
          </div>

          {/* University selector (desktop/tablet inline; shown cleanly below on mobile) */}
          <div className="hidden sm:flex items-center min-w-0 max-w-full">
            <UniversitySelect variant="pill" align="left" />
          </div>

          {/* Search input (shown on wide screens so university name never crowds notifications) */}
          <div className="hidden xl:block flex-1 min-w-0 max-w-xs relative ml-2">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search students, professors, classrooms..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50/80 border border-slate-200/80 rounded-full text-xs sm:text-sm text-[#172033] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0" ref={dropdownRef}>
          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              className="relative w-10 h-10 flex items-center justify-center rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-extrabold rounded-full ring-2 ring-white flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            <NotificationPanel
              isOpen={notifOpen}
              onClose={() => setNotifOpen(false)}
              notifications={notifications}
              unreadCount={unreadCount}
              onMarkAllRead={markAllAsRead}
              onSelectNotification={async (item) => {
                const nid = item._id || item.id
                if (!item.readAt) await markAsRead(nid)
                setNotifOpen(false)
                navigate(item.actionUrl || `/${currentRole}/notifications`)
              }}
              onOpenCenter={() => navigate(`/${currentRole}/notifications`)}
            />
          </div>

          {/* User Profile dropdown */}
          <div className="relative">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center gap-2.5 pl-1.5 pr-2 py-1 rounded-full hover:bg-slate-100/80 transition-all cursor-pointer border border-transparent hover:border-slate-200"
            >
              <UserAvatar
                name={user?.name || 'User'}
                image={user?.profileImage || user?.avatarUrl}
                role={currentRole}
                size="sm"
              />
              <div className="hidden sm:block text-left">
                <div className="text-xs font-bold text-[#172033] leading-tight truncate max-w-[120px]">
                  {user?.name || 'Dev User'}
                </div>
                <div className="text-[10px] text-[#64748B] capitalize">{currentRole}</div>
              </div>
              <ChevronDown
                className={cn(
                  'w-3.5 h-3.5 text-slate-400 transition-transform duration-200',
                  dropdownOpen && 'rotate-180'
                )}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 top-12 w-56 bg-white/95 backdrop-blur-xl rounded-2xl border border-white shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-3 py-2.5 border-b border-slate-100">
                  <p className="text-xs font-bold text-[#172033] truncate">{user?.name}</p>
                  <p className="text-[11px] text-[#64748B] truncate">{user?.email}</p>
                  <span
                    className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold capitalize"
                    style={{ backgroundColor: 'var(--accent-light)', color: 'var(--accent-dark)' }}
                  >
                    {currentRole} • {user?.erpId || config.universityShortName}
                  </span>
                </div>

                <div className="py-1">
                  <button
                    onClick={() => {
                      setDropdownOpen(false)
                      navigate(`/${currentRole}/settings`)
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#172033] hover:bg-slate-50 rounded-xl transition-colors"
                  >
                    <User className="w-4 h-4 text-slate-400" />
                    My Profile
                  </button>

                  <button
                    onClick={() => {
                      setDropdownOpen(false)
                      navigate(`/${currentRole}/settings`)
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#172033] hover:bg-slate-50 rounded-xl transition-colors"
                  >
                    <SettingsIcon className="w-4 h-4 text-slate-400" />
                    Settings &amp; Security
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-xl transition-colors font-semibold"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated mobile row for University Selector so it never collides with Bell/Avatar */}
      <div className="sm:hidden px-4 pb-2.5 flex items-center">
        <UniversitySelect variant="pill" align="left" className="w-full" />
      </div>
    </header>
  )
}
