import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ShieldAlert, ArrowLeft, LogOut } from 'lucide-react'
import { useAuth } from './AuthContext'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'

export function UnauthorizedPage() {
  const { user, logout } = useAuth()

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#FFF1F2] via-[#F8FAFC] to-[#EEF2FF] relative overflow-hidden">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md text-center rounded-3xl bg-white/85 backdrop-blur-xl border border-white p-8 shadow-2xl relative z-10"
      >
        <div className="w-16 h-16 rounded-3xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4 shadow-sm">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <span className="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-700 mb-2">
          ERROR 403 • ACCESS RESTRICTED
        </span>

        <h2 className="text-2xl font-extrabold text-[#172033] mb-2">Unauthorized Portal Access</h2>
        <p className="text-xs text-[#64748B] leading-relaxed mb-6">
          You are currently logged in as{' '}
          <strong className="text-[#172033] capitalize">{user?.role || 'Guest'}</strong> ({user?.email || 'N/A'}).
          Your account permissions do not grant access to this restricted university section.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link to={`/${user?.role || 'login'}`} className="flex-1">
            <PrimaryButton className="w-full" icon={<ArrowLeft className="w-4 h-4 mr-1" />}>
              Back to My Dashboard
            </PrimaryButton>
          </Link>
          <SecondaryButton onClick={logout} className="flex-1" icon={<LogOut className="w-4 h-4 mr-1" />}>
            Sign Out
          </SecondaryButton>
        </div>
      </motion.div>
    </div>
  )
}
