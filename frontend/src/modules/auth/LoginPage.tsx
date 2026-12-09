import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, ArrowRight, GraduationCap, ShieldCheck, UserCheck, Users } from 'lucide-react'
import { useAuth } from './AuthContext'
import { FormInput } from '../../shared/ui/FormInput'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { GoogleSignInButton } from './GoogleSignInButton'
import { useSystemConfig } from '../system/SystemConfigContext'
import { BrandLogo } from '../../shared/ui/BrandLogo'
import { UniversitySelect } from '../../shared/ui/UniversitySelect'

type PortalTab = 'student' | 'faculty' | 'admin' | 'guardian'

const PORTAL_TABS: Array<{
  id: PortalTab
  label: string
  icon: React.ElementType
  placeholder: string
  hint: string
}> = [
  {
    id: 'student',
    label: 'Student',
    icon: UserCheck,
    placeholder: '24BTCSE0074, email, or Abhinav Chauhan',
    hint: 'Access your timetable, GPS/QR attendance, analytics, and report card.',
  },
  {
    id: 'faculty',
    label: 'Faculty',
    icon: GraduationCap,
    placeholder: 'DBUU-FAC-327, email, or Mukesh Kumar',
    hint: 'Manage live attendance sessions, subjects, teaching timetable, and rosters.',
  },
  {
    id: 'admin',
    label: 'Admin',
    icon: ShieldCheck,
    placeholder: 'admin@dbuu.ac.in or DBUU-ADM-001',
    hint: 'Manage departments, timetables, users, backups, and campus oversight.',
  },
  {
    id: 'guardian',
    label: 'Guardian',
    icon: Users,
    placeholder: 'guardian@dbuu.ac.in or DBUU-GRD-001',
    hint: 'View consent-authorized ward attendance reports and notifications.',
  },
]

export function LoginPage() {
  const { config, selectedUniversity } = useSystemConfig()
  const [portal, setPortal] = useState<PortalTab>('student')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const { login } = useAuth()
  const navigate = useNavigate()

  const activeTabMeta = PORTAL_TABS.find((t) => t.id === portal) || PORTAL_TABS[0]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!identifier.trim()) {
      setError('Please enter your Email, ERP ID, or Full Name.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }

    setIsLoading(true)
    try {
      const loggedIn = await login(identifier.trim(), password, {
        rememberMe,
        portal,
      })
      const targetRole =
        loggedIn.role === 'employee'
          ? 'faculty'
          : loggedIn.role === 'parent'
          ? 'guardian'
          : loggedIn.role
      navigate(`/${targetRole}`, { replace: true })
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Authentication failed. Please check your credentials.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-transparent relative overflow-hidden">
      {/* Ambient Glass Backdrop Orbs */}
      <div
        className="absolute top-[-12%] left-[-8%] w-[520px] h-[520px] rounded-full blur-3xl pointer-events-none animate-float-slow"
        style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.2)' }}
      />
      <div
        className="absolute bottom-[-12%] right-[-8%] w-[520px] h-[520px] rounded-full blur-3xl pointer-events-none animate-float-slow-alt"
        style={{ backgroundColor: 'rgba(var(--accent-secondary-rgb), 0.2)' }}
      />
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[640px] rounded-full blur-3xl pointer-events-none animate-float-slow"
        style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.1)' }}
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md relative z-10"
      >
        {/* Brand Header */}
        <div className="text-center mb-6">
          {(selectedUniversity || config.universityName !== 'Select Your University') && (
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/60 backdrop-blur-xl border border-white/85 shadow-sm mb-3">
              <span
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              <span className="text-xs font-semibold" style={{ color: 'var(--accent-dark)' }}>
                {config.universityName}
              </span>
            </div>
          )}

          <div className="flex items-center justify-center mb-1">
            <BrandLogo variant="lockup" size="lg" />
          </div>
          <p className="text-[11px] font-medium text-[#64748B]">
            University Intelligence System &bull; {config.brandTagline}
          </p>
        </div>

        {/* Frosted Glass Card */}
        <div className="rounded-3xl bg-gradient-to-br from-white/75 via-white/58 to-white/48 backdrop-blur-2xl border border-white/85 shadow-[0_20px_50px_-10px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.92)] p-6 sm:p-8">
          <div className="mb-4">
            <h2 className="text-xl font-bold text-[#172033]">Sign in to your account</h2>
            <p className="text-xs text-[#64748B] mt-1">{activeTabMeta.hint}</p>
          </div>

          {/* Portal Role Navigation Menu */}
          <nav
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-white/60 backdrop-blur-md border border-slate-200/80 shadow-inner mb-5"
            role="tablist"
            aria-label="Select portal"
          >
            {PORTAL_TABS.map((tab) => {
              const Icon = tab.icon
              const active = portal === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setPortal(tab.id)
                    setError(null)
                  }}
                  className={`relative flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl text-xs font-bold transition-colors select-none ${
                    active ? 'text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-white/75'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="loginPortalPill"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      style={{
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-dark))',
                        boxShadow: '0 4px 12px rgba(var(--accent-rgb), 0.28)',
                      }}
                      className="absolute inset-0 rounded-xl -z-0"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 flex-shrink-0 relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              )
            })}
          </nav>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-5 p-3.5 rounded-xl bg-rose-50/80 backdrop-blur-md border border-rose-200/80 flex items-start gap-2.5 text-xs text-rose-700"
            >
              <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <UniversitySelect label="Select University" variant="field" />

            <FormInput
              label="Email, ERP ID, or Full Name"
              placeholder={activeTabMeta.placeholder}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoComplete="username"
              required
            />

            <FormInput
              label="Password"
              placeholder="Enter your password"
              isPassword
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />

            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none text-[#64748B]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300"
                  style={{ accentColor: 'var(--accent-mid)' }}
                />
                <span>Remember me</span>
              </label>

              <Link
                to="/forgot-password"
                className="font-semibold transition-colors hover:underline"
                style={{ color: 'var(--accent-dark)' }}
              >
                Forgot password?
              </Link>
            </div>

            <PrimaryButton
              type="submit"
              isLoading={isLoading}
              className="w-full mt-2 py-3 text-sm rounded-xl"
              icon={<ArrowRight className="w-4 h-4 ml-1" />}
            >
              {`Sign In to ${activeTabMeta.label} Portal`}
            </PrimaryButton>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200/80" />
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-slate-200/80" />
          </div>

          <GoogleSignInButton
            role={portal}
            onSuccess={(user) => {
              const targetRole = user.role === 'employee' ? 'faculty' : user.role === 'parent' ? 'guardian' : user.role
              navigate(`/${targetRole}`, { replace: true })
            }}
            onError={(msg) => setError(msg || null)}
          />

          <div className="mt-6 text-center text-xs text-[#64748B]">
            Need a student or faculty account?{' '}
            <Link
              to="/register"
              className="font-bold hover:underline"
              style={{ color: 'var(--accent-dark)' }}
            >
              Register here
            </Link>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-6 text-[11px] text-[#64748B]">
          &copy; {new Date().getFullYear()} UniS &bull;{' '}
          {selectedUniversity || config.universityName !== 'Select Your University'
            ? `${config.universityName} (${config.campusLocation})`
            : config.brandTagline}
        </div>
      </motion.div>
    </div>
  )
}
