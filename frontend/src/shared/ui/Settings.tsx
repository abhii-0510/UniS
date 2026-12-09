import React, { useState } from 'react'
import {
  User,
  Shield,
  Bell,
  Palette,
  LogOut,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react'
import { PageHeader } from './PageHeader'
import { GlassCard } from './GlassCard'
import { FormInput } from './FormInput'
import { PrimaryButton, SecondaryButton } from './Buttons'
import { ConfirmationDialog } from './ConfirmationDialog'
import toast from 'react-hot-toast'
import { useAuth } from '../../modules/auth/AuthContext'
import { useSystemConfig } from '../../modules/system/SystemConfigContext'
import { useTheme } from '../../modules/system/ThemeContext'
import { usersApi } from '../../services/api'
import { useNavigate } from 'react-router-dom'
import { NotificationPreferencesForm } from '../../modules/notifications/NotificationPreferencesPage'
import { StudentGuardianConsentPanel } from '../../modules/guardian/StudentGuardianConsentPanel'

export function Settings() {
  const { config } = useSystemConfig()
  const { user, refreshUser, logout } = useAuth()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'notifications' | 'guardian' | 'appearance'>('profile')

  // Profile Form state
  const [name, setName] = useState(user?.name || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [department, setDepartment] = useState(user?.department || 'Computer Science & Engineering')
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)

  // Security Form state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isChangingPass, setIsChangingPass] = useState(false)
  const [passSuccess, setPassSuccess] = useState<string | null>(null)
  const [passError, setPassError] = useState<string | null>(null)

  // Appearance state backed by global ThemeContext + localStorage
  const { theme: selectedTheme, setTheme: setSelectedTheme, themes } = useTheme()

  // Logout dialog
  const [isLogoutOpen, setIsLogoutOpen] = useState(false)

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSavingProfile(true)
    setProfileSuccess(null)
    setProfileError(null)

    try {
      const res = await usersApi.updateProfile({ name, phone, department })
      if (res.success) {
        setProfileSuccess('Profile information updated successfully.')
        await refreshUser()
      }
    } catch (err: any) {
      setProfileError(err.response?.data?.message || err.message || 'Failed to update profile.')
    } finally {
      setIsSavingProfile(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPassSuccess(null)
    setPassError(null)

    if (newPassword !== confirmPassword) {
      setPassError('New passwords do not match.')
      return
    }
    if (newPassword.length < 6) {
      setPassError('New password must be at least 6 characters long.')
      return
    }

    setIsChangingPass(true)
    try {
      const res = await usersApi.changePassword({ currentPassword, newPassword })
      if (res.success) {
        setPassSuccess('Password changed successfully.')
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
      }
    } catch (err: any) {
      setPassError(err.response?.data?.message || err.message || 'Failed to change password.')
    } finally {
      setIsChangingPass(false)
    }
  }

  const handleConfirmLogout = async () => {
    await logout()
    navigate('/login')
  }

  const activeTabStyle = {
    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-dark))',
    boxShadow: '0 4px 14px rgba(var(--accent-rgb), 0.25)',
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Preferences"
        subtitle="Manage your personal profile, security credentials, notifications, and campus appearance."
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Navigation Sidebar Tabs */}
        <div className="md:col-span-4 lg:col-span-3 space-y-1.5">
          <button
            onClick={() => setActiveTab('profile')}
            style={activeTab === 'profile' ? activeTabStyle : undefined}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all text-left ${
              activeTab === 'profile'
                ? 'text-white'
                : 'bg-white/80 border border-slate-200/80 text-slate-700 hover:bg-white'
            }`}
          >
            <User className="w-4 h-4" />
            <span>My Profile</span>
          </button>

          <button
            onClick={() => setActiveTab('security')}
            style={activeTab === 'security' ? activeTabStyle : undefined}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all text-left ${
              activeTab === 'security'
                ? 'text-white'
                : 'bg-white/80 border border-slate-200/80 text-slate-700 hover:bg-white'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Security &amp; Password</span>
          </button>

          <button
            onClick={() => setActiveTab('notifications')}
            style={activeTab === 'notifications' ? activeTabStyle : undefined}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all text-left ${
              activeTab === 'notifications'
                ? 'text-white'
                : 'bg-white/80 border border-slate-200/80 text-slate-700 hover:bg-white'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>Notification Preferences</span>
          </button>

          {user?.role === 'student' && (
            <button
              onClick={() => setActiveTab('guardian')}
              style={activeTab === 'guardian' ? activeTabStyle : undefined}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all text-left ${
                activeTab === 'guardian'
                  ? 'text-white'
                  : 'bg-white/80 border border-slate-200/80 text-slate-700 hover:bg-white'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Guardian Consent</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('appearance')}
            style={activeTab === 'appearance' ? activeTabStyle : undefined}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all text-left ${
              activeTab === 'appearance'
                ? 'text-white'
                : 'bg-white/80 border border-slate-200/80 text-slate-700 hover:bg-white'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>UI Color Options</span>
          </button>

          <div className="pt-3 border-t border-slate-200/60">
            <button
              onClick={() => setIsLogoutOpen(true)}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold text-rose-600 bg-rose-50/60 hover:bg-rose-100/80 border border-rose-200/80 transition-colors text-left"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Tab Content Panel */}
        <div className="md:col-span-8 lg:col-span-9">
          {/* Profile Tab */}
          {activeTab === 'profile' && (
            <GlassCard className="p-6">
              <h3 className="text-base font-bold text-[#172033] mb-1">Personal Profile Details</h3>
              <p className="text-xs text-[#64748B] mb-5">
                Update your registered account information for {config.universityName}.
              </p>

              {profileSuccess && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              {profileError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormInput
                    label="Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />

                  <FormInput
                    label="ERP ID (Read-only)"
                    value={user?.erpId || '-'}
                    disabled
                    className="bg-slate-100 text-slate-500 cursor-not-allowed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormInput
                    label="Email Address (University)"
                    value={user?.email || ''}
                    disabled
                    className="bg-slate-100 text-slate-500 cursor-not-allowed"
                  />

                  <FormInput
                    label="Phone Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 00000"
                  />
                </div>

                <FormInput
                  label="Department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />

                <div className="flex justify-end pt-3">
                  <PrimaryButton
                    type="submit"
                    isLoading={isSavingProfile}
                    size="sm"
                    icon={<Save className="w-4 h-4 mr-1" />}
                  >
                    Save Changes
                  </PrimaryButton>
                </div>
              </form>
            </GlassCard>
          )}

          {/* Security Tab */}
          {activeTab === 'security' && (
            <GlassCard className="p-6">
              <h3 className="text-base font-bold text-[#172033] mb-1">Security &amp; Password</h3>
              <p className="text-xs text-[#64748B] mb-5">
                Change your password and ensure your account credentials remain secure.
              </p>

              {passSuccess && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>{passSuccess}</span>
                </div>
              )}

              {passError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                  <span>{passError}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg">
                <FormInput
                  label="Current Password"
                  isPassword
                  placeholder="••••••••"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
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

                <div className="flex justify-end pt-3">
                  <PrimaryButton
                    type="submit"
                    isLoading={isChangingPass}
                    size="sm"
                    icon={<Save className="w-4 h-4 mr-1" />}
                  >
                    Update Password
                  </PrimaryButton>
                </div>
              </form>
            </GlassCard>
          )}

          {/* Notifications Tab */}
          {activeTab === 'notifications' && (
            <NotificationPreferencesForm embedded />
          )}

          {/* Student Guardian Consent Tab */}
          {activeTab === 'guardian' && user?.role === 'student' && (
            <StudentGuardianConsentPanel />
          )}

          {/* Appearance Tab matching mockup top-right */}
          {activeTab === 'appearance' && (
            <GlassCard className="p-6">
              <h3 className="text-base font-bold text-[#172033] mb-1">UI Color Options</h3>
              <p className="text-xs text-[#64748B] mb-5">
                Customize the glassmorphic theme accent for your university workspace.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {themes.map((themeItem) => {
                  const isSelected = selectedTheme === themeItem.name
                  return (
                    <button
                      type="button"
                      key={themeItem.name}
                      onClick={() => {
                        setSelectedTheme(themeItem.name)
                        toast.success(`Theme switched to ${themeItem.name}`)
                      }}
                      style={
                        isSelected
                          ? {
                              borderColor: themeItem.primary,
                              backgroundColor: themeItem.light,
                            }
                          : undefined
                      }
                      className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-center justify-between text-left ${
                        isSelected
                          ? 'shadow-xs'
                          : 'border-slate-200/80 bg-white/70 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-xl ${themeItem.swatchClass} shadow-xs`} />
                        <div>
                          <div className="text-xs font-bold text-[#172033]">{themeItem.name}</div>
                          <div className="text-[10px] text-[#64748B]">{themeItem.desc}</div>
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4" style={{ color: themeItem.dark }} />
                      )}
                    </button>
                  )
                })}
              </div>
            </GlassCard>
          )}
        </div>
      </div>

      {/* Logout Confirmation */}
      <ConfirmationDialog
        isOpen={isLogoutOpen}
        onClose={() => setIsLogoutOpen(false)}
        onConfirm={handleConfirmLogout}
        title="Sign Out of UniS"
        message="Are you sure you want to end your current university session?"
        confirmText="Sign Out"
        isDestructive
      />
    </div>
  )
}
