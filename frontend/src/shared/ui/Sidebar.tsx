import { NavLink } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Home,
  Users,
  Calendar,
  CalendarClock,
  BarChart2,
  FileText,
  Settings as SettingsIcon,
  ChevronLeft,
  ChevronRight,
  X,
  BookOpen,
  MapPin,
  Sparkles,
  Building2,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Layers,
  Clock,
  UserPlus,
  AlertTriangle,
  MessageSquare,
  Cpu,
  Activity,
  Bell,
  Megaphone,
} from 'lucide-react'
import { cn } from '../utils/cn'
import type { UserRole } from '../../modules/auth/AuthContext'
import { useSystemConfig } from '../../modules/system/SystemConfigContext'
import { BrandLogo } from './BrandLogo'

interface NavItem {
  label: string
  to: string
  icon: React.ElementType
  badge?: number | string
  isAI?: boolean
}

function getNavItems(role: UserRole, basePath: string): NavItem[] {
  const normalizedRole = role === 'employee' ? 'faculty' : role === 'parent' ? 'guardian' : role

  switch (normalizedRole) {
    case 'admin':
      return [
        { label: 'Dashboard', to: `${basePath}`, icon: Home },
        { label: 'University', to: `${basePath}/university`, icon: Building2 },
        { label: 'Departments', to: `${basePath}/departments`, icon: Layers },
        { label: 'Programs', to: `${basePath}/programs`, icon: GraduationCap },
        { label: 'Academic Years', to: `${basePath}/academic-years`, icon: Calendar },
        { label: 'Semesters', to: `${basePath}/semesters`, icon: Clock },
        { label: 'Subjects', to: `${basePath}/subjects`, icon: BookOpen },
        { label: 'Enrollments', to: `${basePath}/students/enrollment`, icon: UserPlus },
        { label: 'Faculty Load', to: `${basePath}/faculty-management`, icon: Users },
        { label: 'Classrooms', to: `${basePath}/classrooms`, icon: MapPin },
        { label: 'Timetable', to: `${basePath}/timetable`, icon: CalendarClock },
        { label: 'Conflicts', to: `${basePath}/conflicts`, icon: AlertTriangle },
        { label: 'Users', to: `${basePath}/users`, icon: Users },
        { label: 'Attendance Live', to: `${basePath}/attendance`, icon: UserCheck },
        { label: 'Geofencing', to: `${basePath}/geofencing`, icon: MapPin },
        { label: 'AI Analytics', to: `${basePath}/analytics`, icon: Sparkles, isAI: true, badge: 'AI' },
        { label: 'Student Risk', to: `${basePath}/ai-risk`, icon: ShieldCheck, isAI: true },
        { label: 'Absenteeism & Advice', to: `${basePath}/ai-patterns`, icon: Activity, isAI: true },
        { label: 'UniS Copilot', to: `${basePath}/copilot`, icon: MessageSquare, isAI: true },
        { label: 'ML Evaluation', to: `${basePath}/ai-models`, icon: Cpu, isAI: true },
        { label: 'Reports & Export', to: `${basePath}/reports`, icon: FileText },
        { label: 'Dept Analytics', to: `${basePath}/department-analytics`, icon: Building2 },
        { label: 'Univ Analytics', to: `${basePath}/university-analytics`, icon: BarChart2 },
        { label: 'System Audit', to: `${basePath}/system-audit`, icon: ShieldCheck },
        { label: 'System Health', to: `${basePath}/system-health`, icon: Activity },
        { label: 'Backups & Data', to: `${basePath}/backups`, icon: Layers },
        { label: 'System Config', to: `${basePath}/system-config`, icon: SettingsIcon },
        { label: 'Comm Hub & Alerts', to: `${basePath}/notifications-hub`, icon: Megaphone },
        { label: 'Notifications', to: `${basePath}/notifications`, icon: Bell },
        { label: 'Announcements', to: `${basePath}/announcements`, icon: FileText },
        { label: 'Settings', to: `${basePath}/settings`, icon: SettingsIcon },
      ]
    case 'faculty':
      return [
        { label: 'Dashboard', to: `${basePath}`, icon: Home },
        { label: 'Live Attendance', to: `${basePath}/live-session`, icon: UserCheck, badge: 'Live' },
        { label: 'Session History', to: `${basePath}/history`, icon: Clock },
        { label: 'My Subjects', to: `${basePath}/academic`, icon: BookOpen },
        { label: 'Teaching Timetable', to: `${basePath}/teaching-timetable`, icon: CalendarClock },
        { label: 'Workload', to: `${basePath}/workload`, icon: BarChart2 },
        { label: 'Students', to: `${basePath}/students`, icon: Users },
        { label: 'AI Intelligence', to: `${basePath}/analytics`, icon: Sparkles, isAI: true, badge: 'AI' },
        { label: 'UniS Copilot', to: `${basePath}/copilot`, icon: MessageSquare, isAI: true },
        { label: 'Class Alerts', to: `${basePath}/notifications`, icon: Bell },
        { label: 'Announcements', to: `${basePath}/announcements`, icon: Megaphone },
        { label: 'Reports & Export', to: `${basePath}/reports`, icon: FileText },
        { label: 'Settings', to: `${basePath}/settings`, icon: SettingsIcon },
      ]
    case 'student':
      return [
        { label: 'Dashboard', to: `${basePath}`, icon: Home },
        { label: 'Mark Attendance', to: `${basePath}/mark-attendance`, icon: UserCheck, badge: 'GPS' },
        { label: 'Attendance History', to: `${basePath}/history`, icon: Clock },
        { label: 'Academic Profile', to: `${basePath}/academic-profile`, icon: GraduationCap },
        { label: 'My Subjects', to: `${basePath}/subjects`, icon: BookOpen },
        { label: 'Weekly Timetable', to: `${basePath}/weekly-timetable`, icon: CalendarClock },
        { label: 'Classrooms', to: `${basePath}/classroom-info`, icon: Layers },
        { label: 'AI Insights', to: `${basePath}/analytics`, icon: Sparkles, isAI: true, badge: 'AI' },
        { label: 'UniS Copilot', to: `${basePath}/copilot`, icon: MessageSquare, isAI: true },
        { label: 'Attendance Reports', to: `${basePath}/reports`, icon: BarChart2 },
        { label: 'Report Card', to: `${basePath}/report-card`, icon: FileText },
        { label: 'Notifications', to: `${basePath}/notifications`, icon: Bell },
        { label: 'Announcements', to: `${basePath}/announcements`, icon: Megaphone },
        { label: 'Digital ID', to: `${basePath}/profile`, icon: ShieldCheck },
        { label: 'Settings', to: `${basePath}/settings`, icon: SettingsIcon },
      ]
    case 'guardian':
      return [
        { label: 'Guardian Portal', to: `${basePath}`, icon: Home },
        { label: 'Settings', to: `${basePath}/settings`, icon: SettingsIcon },
      ]
    default:
      return [
        { label: 'Dashboard', to: `${basePath}`, icon: Home },
        { label: 'Attendance', to: `${basePath}/attendance`, icon: UserCheck },
        { label: 'Settings', to: `${basePath}/settings`, icon: SettingsIcon },
      ]
  }
}

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
  mobileOpen: boolean
  onMobileClose: () => void
  role: UserRole
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose, role }: SidebarProps) {
  const { config } = useSystemConfig()
  const normalizedRole = role === 'employee' ? 'faculty' : role === 'parent' ? 'guardian' : role
  const basePath = `/${normalizedRole}`
  const items = getNavItems(role, basePath)

  const roleLabels: Record<string, { label: string; icon: any; color: string; bg: string }> = {
    admin: { label: 'Admin', icon: ShieldCheck, color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
    faculty: { label: 'Faculty', icon: GraduationCap, color: 'text-violet-700', bg: 'bg-violet-50 border-violet-200' },
    student: { label: 'Student', icon: UserCheck, color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200' },
    guardian: { label: 'Guardian', icon: ShieldCheck, color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' },
  }

  const currentRoleInfo = roleLabels[normalizedRole] || roleLabels.admin
  const RoleIcon = currentRoleInfo.icon

  const renderSidebarContent = (scope: 'desktop' | 'mobile') => (
    <div className="flex flex-col h-full bg-gradient-to-b from-white/75 via-white/60 to-white/55 backdrop-blur-2xl border-r border-white/80 shadow-[4px_0_32px_-8px_rgba(15,23,42,0.06)] select-none">
      {/* Brand Logo header */}
      <div className={cn('flex items-center px-5 py-5', collapsed ? 'justify-center' : 'gap-3')}>
        <BrandLogo variant="crest" size="md" className="flex-shrink-0" />

        {!collapsed && (
          <div className="min-w-0">
            <div className="font-extrabold text-[#172033] text-[20px] tracking-tight leading-tight">
              Uni<span className="theme-gradient-text">S</span>
            </div>
            <div className="text-[#64748B] text-[10px] font-medium leading-tight truncate">
              {config.brandTagline}
            </div>
          </div>
        )}

        <button
          onClick={onMobileClose}
          className="ml-auto lg:hidden text-slate-400 hover:text-slate-600 p-1"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role Indicator */}
      {!collapsed && (
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between p-2 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-center gap-2">
              <span className={cn('p-1.5 rounded-xl border flex items-center justify-center', currentRoleInfo.bg)}>
                <RoleIcon className={cn('w-4 h-4', currentRoleInfo.color)} />
              </span>
              <div>
                <div className="text-xs font-bold text-[#172033] capitalize">{currentRoleInfo.label} Portal</div>
                <div className="text-[10px] text-slate-400">
                  {config.universityShortName === 'CAMPUS' || config.universityShortName === 'UNIS'
                    ? 'Multi-Campus Access'
                    : `${config.universityShortName} Campus Access`}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation items list */}
      <nav className="flex-1 overflow-y-auto px-3.5 py-2 space-y-1">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === basePath}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3.5 py-2 rounded-2xl text-[13px] font-semibold transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group relative overflow-hidden',
                  isActive
                    ? 'text-white'
                    : 'text-[#64748B] hover:text-[#172033] hover:bg-white/60 hover:translate-x-0.5'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId={`navPill-${scope}`}
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      style={
                        item.isAI
                          ? undefined
                          : {
                              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-mid))',
                              boxShadow: '0 4px 14px rgba(var(--accent-rgb), 0.25)',
                            }
                      }
                      className={cn(
                        'absolute inset-0 rounded-2xl shadow-md -z-0',
                        item.isAI && 'bg-gradient-to-r from-[#7655E8] to-[#4F46E5] shadow-violet-500/20'
                      )}
                    />
                  )}
                  <Icon
                    className={cn(
                      'w-4 h-4 flex-shrink-0 transition-transform duration-200 relative z-10 group-hover:scale-105',
                      isActive ? 'text-white' : item.isAI ? 'text-violet-500' : 'text-[#64748B] group-hover:text-[#172033]'
                    )}
                  />
                  {!collapsed && <span className="truncate relative z-10">{item.label}</span>}
                  {!collapsed && item.badge && (
                    <span
                      className={cn(
                        'ml-auto text-[10px] font-bold rounded-full px-2 py-0.5 relative z-10',
                        isActive
                          ? 'bg-white/20 text-white'
                          : item.isAI
                          ? 'bg-violet-100 text-violet-700'
                          : item.badge === 'Live'
                          ? 'bg-emerald-100 text-emerald-700 animate-pulse'
                          : 'bg-rose-100 text-rose-700'
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                  {collapsed && item.badge && (
                    <span
                      className="absolute top-2 right-2 w-2 h-2 rounded-full ring-2 ring-white z-10"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* University Identification Footer */}
      <div className="px-3.5 pb-4 pt-2 border-t border-slate-100">
        {!collapsed ? (
          <div
            className="p-3 rounded-2xl border"
            style={{
              background: 'linear-gradient(135deg, var(--accent-light), rgba(239, 246, 255, 0.7))',
              borderColor: 'var(--accent-border)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <div
                className="w-8 h-8 rounded-xl bg-white flex items-center justify-center flex-shrink-0 shadow-xs border"
                style={{ borderColor: 'var(--accent-border)', color: 'var(--accent-dark)' }}
              >
                <Building2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-bold text-[#172033] leading-snug break-words">
                  {config.universityName}
                </div>
                <div className="text-[10px] text-[#64748B] flex items-center gap-1 mt-0.5 leading-tight">
                  <MapPin className="w-2.5 h-2.5 flex-shrink-0" style={{ color: 'var(--accent-mid)' }} /> {config.campusLocation}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex justify-center p-2" style={{ color: 'var(--accent-dark)' }}>
            <Building2 className="w-5 h-5" />
          </div>
        )}
      </div>
    </div>
  )

  return (
    <>
      <aside
        className={cn(
          'hidden lg:flex flex-col transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] relative flex-shrink-0 z-30',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        {renderSidebarContent('desktop')}
        <button
          onClick={onToggle}
          aria-label="Toggle sidebar"
          className="absolute -right-3 top-20 w-6 h-6 bg-white/90 backdrop-blur-md border border-slate-200 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 hover:scale-110 shadow-sm transition-all z-40"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </aside>

      {/* Mobile drawer */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 w-64 bg-white/80 backdrop-blur-2xl z-40 lg:hidden transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-2xl',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {renderSidebarContent('mobile')}
      </aside>
    </>
  )
}
