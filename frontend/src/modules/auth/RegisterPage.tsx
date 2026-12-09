import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, ArrowRight, CheckCircle2 } from 'lucide-react'
import { useAuth } from './AuthContext'
import { FormInput } from '../../shared/ui/FormInput'
import { SelectInput } from '../../shared/ui/SelectInput'
import { PrimaryButton } from '../../shared/ui/Buttons'
import { GoogleSignInButton } from './GoogleSignInButton'
import { useSystemConfig } from '../system/SystemConfigContext'
import { BrandLogo } from '../../shared/ui/BrandLogo'
import { UniversitySelect } from '../../shared/ui/UniversitySelect'

export function RegisterPage() {
  const { config, selectedUniversity } = useSystemConfig()
  const [formData, setFormData] = useState({
    name: '',
    erpId: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    department: '',
    semester: '',
    phone: '',
    relationship: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const { register } = useAuth()
  const navigate = useNavigate()

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }))
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }
    if (formData.role === 'admin') {
      setError('Admin accounts cannot be registered publicly.')
      return
    }

    setIsLoading(true)
    try {
      const user = await register({
        ...formData,
        universityName: config.universityName,
        universityShortName: config.universityShortName,
      })
      setSuccessMsg('Account registered successfully! Redirecting...')
      setTimeout(() => {
        const target = user.role === 'employee' ? 'faculty' : user.role
        navigate(`/${target}`, { replace: true })
      }, 1000)
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Registration failed.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#F0FDF4] via-[#F8FAFC] to-[#EEF2FF] relative overflow-hidden">
      <div className="absolute top-[-10%] right-[-5%] w-[450px] h-[450px] rounded-full bg-emerald-400/15 blur-3xl pointer-events-none animate-float-slow" />
      <div className="absolute bottom-[-10%] left-[-5%] w-[450px] h-[450px] rounded-full bg-violet-400/15 blur-3xl pointer-events-none animate-float-slow-alt" />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg relative z-10"
      >
        <div className="text-center mb-5">
          {(selectedUniversity || config.universityName !== 'Select Your University') && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/60 backdrop-blur-xl border border-white/85 shadow-sm mb-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[11px] font-semibold text-emerald-800">{config.universityName}</span>
            </div>
          )}
          <div className="flex items-center justify-center mb-1">
            <BrandLogo variant="lockup" size="md" />
          </div>
          <p className="text-[11px] font-medium text-[#64748B]">
            University Intelligence System &bull; {config.brandTagline}
          </p>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-white/75 via-white/58 to-white/48 backdrop-blur-2xl border border-white/85 shadow-[0_20px_50px_-10px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.92)] p-6 sm:p-8">
          <h2 className="text-xl font-bold text-[#172033] mb-1">Create an Account</h2>
          <p className="text-xs text-[#64748B] mb-5">
            Register as a Student, Faculty, or Guardian member of your university.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <UniversitySelect label="Select University" variant="field" />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormInput
                label="Full Name"
                name="name"
                placeholder="Enter your full name"
                value={formData.name}
                onChange={handleChange}
                required
              />

              <FormInput
                label="University ERP ID"
                name="erpId"
                placeholder="Enter ERP ID"
                value={formData.erpId}
                onChange={handleChange}
                required
              />
            </div>

            <FormInput
              label="University Email"
              type="email"
              name="email"
              placeholder="Enter university email address"
              value={formData.email}
              onChange={handleChange}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SelectInput
                label="University Role"
                name="role"
                value={formData.role}
                onChange={handleChange}
                options={[
                  { value: 'student', label: 'Student' },
                  { value: 'faculty', label: 'Faculty / Professor' },
                  { value: 'guardian', label: 'Parent / Guardian' },
                ]}
                helperText="Admin roles are assigned strictly by campus IT."
              />

              {formData.role === 'guardian' ? (
                <FormInput
                  label="Relationship to Student"
                  name="relationship"
                  placeholder="Father / Mother / Legal Guardian"
                  value={formData.relationship}
                  onChange={handleChange}
                />
              ) : (
                <SelectInput
                  label="Department"
                  name="department"
                  placeholder="Select Department"
                  value={formData.department}
                  onChange={handleChange}
                  options={[
                    { value: 'Computer Science & Engineering', label: 'Computer Science (CSE)' },
                    { value: 'Information Technology', label: 'Information Tech (IT)' },
                    { value: 'Mechanical Engineering', label: 'Mechanical Engg (ME)' },
                    { value: 'Electronics & Communication', label: 'Electronics (ECE)' },
                    { value: 'Management & Business Studies', label: 'Management (DOMS)' },
                  ]}
                  required
                />
              )}
            </div>

            {formData.role === 'student' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <FormInput
                  label="Semester"
                  name="semester"
                  type="number"
                  placeholder="1 - 8"
                  min="1"
                  max="8"
                  value={formData.semester}
                  onChange={handleChange}
                />
                <FormInput
                  label="Phone Number"
                  name="phone"
                  placeholder="Enter mobile number"
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormInput
                label="Password"
                name="password"
                isPassword
                placeholder="Minimum 6 characters"
                value={formData.password}
                onChange={handleChange}
                required
              />

              <FormInput
                label="Confirm Password"
                name="confirmPassword"
                isPassword
                placeholder="Re-enter password"
                value={formData.confirmPassword}
                onChange={handleChange}
                required
              />
            </div>

            <PrimaryButton
              type="submit"
              isLoading={isLoading}
              className="w-full mt-3 py-3 text-sm rounded-xl"
              icon={<ArrowRight className="w-4 h-4 ml-1" />}
            >
              Complete Registration
            </PrimaryButton>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200/80" />
            <span className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-slate-200/80" />
          </div>

          <GoogleSignInButton
            role={formData.role}
            label="Sign up with Google"
            onSuccess={(user) => {
              const target = user.role === 'employee' ? 'faculty' : user.role === 'parent' ? 'guardian' : user.role
              navigate(`/${target}`, { replace: true })
            }}
            onError={(msg) => setError(msg || null)}
          />

          <div className="mt-5 text-center text-xs text-[#64748B]">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-emerald-600 hover:text-emerald-700">
              Sign in
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
