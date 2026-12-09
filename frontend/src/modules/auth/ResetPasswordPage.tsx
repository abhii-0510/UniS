import React, { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { KeyRound, CheckCircle2, ArrowRight } from 'lucide-react'
import { authApi } from '../../services/api'
import { FormInput } from '../../shared/ui/FormInput'
import { PrimaryButton } from '../../shared/ui/Buttons'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const [token, setToken] = useState(searchParams.get('token') || '')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setIsLoading(true)
    try {
      await authApi.resetPassword({ token, newPassword })
      setSuccess(true)
      setTimeout(() => navigate('/login'), 2000)
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Reset failed.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#F0FDF4] via-[#F8FAFC] to-[#EEF2FF] relative overflow-hidden">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="rounded-3xl bg-white/80 backdrop-blur-xl border border-white/90 shadow-2xl p-6 sm:p-8">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4">
            <KeyRound className="w-6 h-6" />
          </div>

          <h2 className="text-xl font-bold text-[#172033]">Set new password</h2>
          <p className="text-xs text-[#64748B] mt-1 mb-6">
            Please choose a strong, secure password for your UniS account.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          {success ? (
            <div className="text-center py-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#172033] mb-1">Password reset successfully!</h3>
              <p className="text-xs text-[#64748B] mb-4">Redirecting you to the sign in page...</p>
              <Link to="/login">
                <PrimaryButton className="w-full">Sign in now</PrimaryButton>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormInput
                label="Verification Reset Token"
                placeholder="Paste your recovery token from email or link"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />

              <FormInput
                label="New Password"
                isPassword
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />

              <FormInput
                label="Confirm New Password"
                isPassword
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />

              <PrimaryButton
                type="submit"
                isLoading={isLoading}
                className="w-full py-2.5 rounded-xl"
                icon={<ArrowRight className="w-4 h-4 ml-1" />}
              >
                Update Password
              </PrimaryButton>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  )
}
