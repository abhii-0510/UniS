import { useState } from 'react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { UserAvatar } from '../../shared/ui/UserAvatar'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { FaceVerificationCard, type FaceVerifyResult } from '../../shared/attendance'
import { useAuth } from '../auth/AuthContext'
import { useSystemConfig } from '../system/SystemConfigContext'
import { BrandLogo } from '../../shared/ui/BrandLogo'
import { Mail, Phone, Building2, GraduationCap, ShieldCheck } from 'lucide-react'

export function StudentProfile() {
  const { user } = useAuth()
  const { config } = useSystemConfig()
  const [faceResult, setFaceResult] = useState<FaceVerifyResult | null>(null)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Identity & Profile"
        subtitle="Digital University ID card and institutional registration details."
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Digital Campus ID Card */}
        <div className="md:col-span-5">
          <div className="rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-700 to-slate-900 p-6 text-white shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-center justify-between pb-4 border-b border-white/20 mb-5">
              <div>
                <div className="font-extrabold text-sm tracking-wide">DIGITAL STUDENT ID</div>
                <div className="text-[10px] text-emerald-200">{config.universityName}</div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center p-1">
                <BrandLogo variant="crest" size="sm" />
              </div>
            </div>

            <div className="flex items-center gap-4 mb-6">
              <UserAvatar
                name={user?.name || 'Student'}
                image={user?.profileImage}
                role="student"
                size="xl"
                className="ring-4 ring-white/30"
              />
              <div>
                <h3 className="text-lg font-extrabold">{user?.name || 'Student'}</h3>
                <p className="text-xs font-mono text-emerald-300 font-bold tracking-wider">
                  {user?.erpId || '-'}
                </p>
                <div className="mt-1">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white">
                    {user?.department || 'Academic Program'} • Sem {user?.semester || '-'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/20 flex items-center justify-between text-xs text-emerald-200">
              <span>
                {config.universityShortName === 'CAMPUS' || config.universityShortName === 'UNIS'
                  ? 'Verified Campus Identity'
                  : `${config.universityShortName} Verified`}
              </span>
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-300" /> Digital ID Active
              </span>
            </div>
          </div>
        </div>

        {/* Detailed Profile Info */}
        <div className="md:col-span-7">
          <GlassCard className="p-6 h-full flex flex-col justify-between">
            <div>
              <h3 className="text-base font-bold text-[#172033] mb-4">Academic &amp; Contact Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" /> University Email
                  </span>
                  <span className="font-bold text-[#172033]">{user?.email || '-'}</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" /> Registered Phone
                  </span>
                  <span className="font-bold text-[#172033]">{user?.phone || 'Not provided'}</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" /> Department
                  </span>
                  <span className="font-bold text-[#172033]">{user?.department || '-'}</span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[#64748B] flex items-center gap-1.5 mb-1">
                    <GraduationCap className="w-3.5 h-3.5 text-slate-400" /> Campus Location
                  </span>
                  <span className="font-bold text-[#172033]">{config.campusLocation}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 text-[11px] text-[#64748B] flex items-center justify-between">
              <span>Account Status: Active Student</span>
              <StatusBadge status="Active" variant="active" />
            </div>
          </GlassCard>
        </div>
      </div>

      <GlassCard className="p-5 border-sky-200/80">
        <FaceVerificationCard
          verifiedResult={faceResult}
          onVerified={(res) => setFaceResult(res)}
          onReset={() => setFaceResult(null)}
        />
      </GlassCard>
    </div>
  )
}
