import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, CheckCircle2, Mail, Send } from 'lucide-react'
import { authApi } from '../../services/api'
import { FormInput } from '../../shared/ui/FormInput'
import { PrimaryButton } from '../../shared/ui/Buttons'

export function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!identifier) return
    setIsLoading(true)
    setError(null)

    try {
      await authApi.forgotPassword({ identifier })
      setSubmitted(true)
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Request failed.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#F0FDF4] via-[#F8FAFC] to-[#EEF2FF] relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-5%] w-[450px] h-[450px] rounded-full bg-emerald-400/10 blur-3xl pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="rounded-3xl bg-gradient-to-br from-white/75 via-white/58 to-white/48 backdrop-blur-2xl border border-white/85 shadow-[0_20px_50px_-10px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.92)] p-6 sm:p-8">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172033] mb-6 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
          </Link>

          {!submitted ? (
            <>
              <div className="w-12 h-12 rounded-2xl bg-emerald-100/80 text-emerald-600 flex items-center justify-center mb-4">
                <Mail className="w-6 h-6" />
              </div>

              <h2 className="text-xl font-bold text-[#172033]">Reset your password</h2>
              <p className="text-xs text-[#64748B] mt-1 mb-6 leading-relaxed">
                Enter your university Email address or ERP ID. If linked to an active account, we'll send a secure password reset link.
              </p>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <FormInput
                  label="Registered Email or ERP ID"
                  placeholder="Enter your registered Email or ERP ID"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                />

                <PrimaryButton
                  type="submit"
                  isLoading={isLoading}
                  className="w-full py-2.5 rounded-xl"
                  icon={<Send className="w-4 h-4 ml-1" />}
                >
                  Send Recovery Link
                </PrimaryButton>
              </form>
            </>
          ) : (
            <div className="text-center py-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-[#172033] mb-2">Check your university inbox</h3>
              <p className="text-xs text-[#64748B] leading-relaxed mb-6">
                If an account matches <strong>{identifier}</strong>, we have dispatched a verification email with instructions to reset your password.
              </p>
              <Link to="/login">
                <PrimaryButton className="w-full rounded-xl">Return to Login</PrimaryButton>
              </Link>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  )
}
