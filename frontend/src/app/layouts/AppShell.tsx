import { useState } from 'react'
import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Home, UserCheck, Calendar, GraduationCap, BarChart2, Sparkles } from 'lucide-react'
import { Sidebar } from '../../shared/ui/Sidebar'
import { TopBar } from '../../shared/ui/TopBar'
import { useAuth } from '../../modules/auth/AuthContext'
import { cn } from '../../shared/utils/cn'
import { UniSIntelligenceCopilot } from '../../shared/ai'

export function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [copilotOpen, setCopilotOpen] = useState(false)
  const { user } = useAuth()
  const location = useLocation()

  const normalizedRole = user?.role === 'employee' ? 'faculty' : user?.role === 'parent' ? 'guardian' : (user?.role || 'admin')
  const isStudent = normalizedRole === 'student'
  const showCopilot = normalizedRole !== 'guardian'

  return (
    <div className="flex h-screen bg-transparent overflow-hidden select-text relative">
      {/* Ambient Glass Backdrop Orbs */}
      <div
        className="fixed top-[-12%] left-[12%] w-[480px] h-[480px] rounded-full blur-3xl pointer-events-none animate-float-slow"
        style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.16)' }}
      />
      <div
        className="fixed bottom-[-12%] right-[6%] w-[520px] h-[520px] rounded-full blur-3xl pointer-events-none animate-float-slow-alt"
        style={{ backgroundColor: 'rgba(var(--accent-secondary-rgb), 0.15)' }}
      />
      <div
        className="fixed top-[35%] right-[25%] w-[380px] h-[380px] rounded-full blur-3xl pointer-events-none animate-float-slow"
        style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.10)' }}
      />

      {/* Sidebar Navigation */}
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
        role={normalizedRole}
      />

      {/* Mobile Drawer Backdrop */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs z-30 lg:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <TopBar
          onMobileMenuClick={() => setMobileSidebarOpen(true)}
          user={user}
        />

        <main className={cn('flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 scroll-smooth', isStudent && 'pb-24 lg:pb-8')}>
          <div className="max-w-7xl mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Compact Mobile Bottom Navigation for Student / Mobile Users as requested in Section 8 */}
        {isStudent && (
          <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-xl border-t border-slate-200/80 px-4 py-2 flex items-center justify-around z-30 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
            <NavLink
              to="/student"
              end
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors',
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-800'
                )
              }
            >
              <Home className="w-5 h-5" />
              <span>Home</span>
            </NavLink>

            <NavLink
              to="/student/weekly-timetable"
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors',
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-800'
                )
              }
            >
              <Calendar className="w-5 h-5" />
              <span>Timetable</span>
            </NavLink>

            {/* Central prominent Attendance action button */}
            <NavLink
              to="/student/mark-attendance"
              className="flex flex-col items-center -mt-5"
            >
              <div
                className="w-12 h-12 rounded-full text-white flex items-center justify-center shadow-lg ring-4 ring-white"
                style={{
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-mid))',
                  boxShadow: '0 8px 18px rgba(var(--accent-rgb), 0.35)',
                }}
              >
                <UserCheck className="w-6 h-6" />
              </div>
              <span className="text-[10px] font-bold mt-1" style={{ color: 'var(--accent-dark)' }}>Mark</span>
            </NavLink>

            <NavLink
              to="/student/analytics"
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors',
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-800'
                )
              }
            >
              <BarChart2 className="w-5 h-5" />
              <span>Analytics</span>
            </NavLink>

            <NavLink
              to="/student/profile"
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors',
                  isActive ? 'text-emerald-600' : 'text-slate-500 hover:text-slate-800'
                )
              }
            >
              <GraduationCap className="w-5 h-5" />
              <span>Profile</span>
            </NavLink>
          </nav>
        )}

        {/* Floating UniS Intelligence Copilot Button & Expandable Drawer (Student/Faculty/Admin) */}
        <AnimatePresence mode="wait">
          {showCopilot && !copilotOpen ? (
            <motion.button
              key="copilot-trigger"
              initial={{ opacity: 0, scale: 0.85, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 12 }}
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={() => setCopilotOpen(true)}
              className={cn(
                'fixed right-4 sm:right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#7655E8] to-[#4F46E5] text-white text-xs font-bold shadow-[0_8px_24px_rgba(118,85,232,0.35)]',
                isStudent ? 'bottom-20 lg:bottom-5' : 'bottom-5'
              )}
              aria-label="Open UniS Intelligence Copilot"
            >
              <Sparkles className="w-4 h-4" />
              <span>UniS Intelligence</span>
            </motion.button>
          ) : showCopilot && copilotOpen ? (
            <motion.div
              key="copilot-panel"
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 20 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className={cn(
                'fixed right-4 sm:right-6 z-40 w-[calc(100vw-2rem)] sm:w-[410px] h-[520px] max-h-[75vh] shadow-2xl rounded-2xl',
                isStudent ? 'bottom-20 lg:bottom-6' : 'bottom-6'
              )}
            >
              <UniSIntelligenceCopilot mode="panel" onClose={() => setCopilotOpen(false)} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
}
