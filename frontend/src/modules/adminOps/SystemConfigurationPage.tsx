import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Settings as SettingsIcon, Save, ShieldCheck, CheckCircle2, XCircle } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { adminOpsApi, adminGuardianApi } from '../../services/api'
import { useSystemConfig } from '../system/SystemConfigContext'
import { BrandLogo } from '../../shared/ui/BrandLogo'
import { UniversitySelect } from '../../shared/ui/UniversitySelect'

export function SystemConfigurationPage() {
  const { refreshConfig } = useSystemConfig()
  const [config, setConfig] = useState<any>(null)
  const [guardianOverview, setGuardianOverview] = useState<any>({ guardians: [], links: [] })
  const [isLoading, setIsLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadAll = useCallback(async () => {
    setIsLoading(true)
    try {
      const [cfgRes, grdRes] = await Promise.all([
        adminOpsApi.getSystemConfig(),
        adminGuardianApi.overview(),
      ])
      if (cfgRes.success) setConfig(cfgRes.data)
      if (grdRes.success) setGuardianOverview(grdRes.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load system configuration')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await adminOpsApi.updateSystemConfig(config)
      if (res.success) {
        setConfig(res.data)
        await refreshConfig({ resetUniversitySelection: true })
        toast.success('System configuration saved & audited')
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update configuration')
    } finally {
      setSaving(false)
    }
  }

  const verifyGuardian = async (id: string, status: 'verified' | 'rejected') => {
    try {
      await adminGuardianApi.verifyGuardian(id, status)
      toast.success(`Guardian status updated to ${status}`)
      await loadAll()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Guardian update failed')
    }
  }

  const decideLink = async (id: string, action: 'authorize' | 'revoke') => {
    try {
      if (action === 'authorize') await adminGuardianApi.authorizeLink(id)
      else await adminGuardianApi.revokeLink(id, 'Revoked from admin configuration console')
      toast.success(`Guardian link ${action}d`)
      await loadAll()
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Link decision failed')
    }
  }

  if (isLoading || !config) return <LoadingSkeleton rows={6} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Configuration & Guardian Governance"
        subtitle="Manage institutional branding, optional Guardian Portal policy, retention rules, thresholds, and authorized student-guardian links."
        badge="Admin Governance"
      />

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <GlassCard className="p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
              <SettingsIcon className="w-4 h-4 text-emerald-600" /> University Branding &amp; Policies
            </h3>
            <UniversitySelect
              variant="field"
              label="Select University Preset"
              syncGlobalSelection={false}
              valueName={config.universityName}
              onSelectUniversity={(uni) =>
                setConfig({
                  ...config,
                  universityName: uni.name,
                  universityShortName: uni.shortName,
                  campusLocation: uni.campusLocation,
                  defaultCampusLatitude: uni.latitude,
                  defaultCampusLongitude: uni.longitude,
                })
              }
            />
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">University Name</label>
              <input
                type="text"
                value={config.universityName || ''}
                onChange={(e) => setConfig({ ...config, universityName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Short Code</label>
                <input
                  type="text"
                  value={config.universityShortName || ''}
                  onChange={(e) => setConfig({ ...config, universityShortName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Min Attendance Threshold (%)</label>
                <input
                  type="number"
                  min={50}
                  max={95}
                  value={config.attendanceMinThreshold || 75}
                  onChange={(e) => setConfig({ ...config, attendanceMinThreshold: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Brand Tagline</label>
              <input
                type="text"
                value={config.brandTagline || ''}
                onChange={(e) => setConfig({ ...config, brandTagline: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                Custom Brand Logo URL <span className="font-normal text-slate-400">(optional — defaults to UniS crest &amp; lockup)</span>
              </label>
              <div className="flex items-center gap-3">
                <BrandLogo variant="crest" size="sm" className="flex-shrink-0" />
                <input
                  type="text"
                  placeholder="https://... or /unis-crest.png (blank for default UniS logos)"
                  value={config.logoUrl || ''}
                  onChange={(e) => setConfig({ ...config, logoUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Campus Location Name</label>
              <input
                type="text"
                placeholder="e.g. Main Campus, City / Region"
                value={config.campusLocation || ''}
                onChange={(e) => setConfig({ ...config, campusLocation: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Default Campus Latitude</label>
                <input
                  type="number"
                  step="0.000001"
                  value={config.defaultCampusLatitude ?? 30.3860}
                  onChange={(e) => setConfig({ ...config, defaultCampusLatitude: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Default Campus Longitude</label>
                <input
                  type="number"
                  step="0.000001"
                  value={config.defaultCampusLongitude ?? 77.9410}
                  onChange={(e) => setConfig({ ...config, defaultCampusLongitude: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Audit Retention (Days)</label>
                <input
                  type="number"
                  min={30}
                  max={3650}
                  value={config.auditRetentionDays || 365}
                  onChange={(e) => setConfig({ ...config, auditRetentionDays: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">Max Backups Retained</label>
                <input
                  type="number"
                  min={3}
                  max={100}
                  value={config.backupRetentionCount || 14}
                  onChange={(e) => setConfig({ ...config, backupRetentionCount: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
          </GlassCard>

          <GlassCard className="p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-violet-600" /> Optional Guardian Module Policy
            </h3>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
              <div>
                <span className="font-bold text-[#172033]">Enable Parent / Guardian Portal</span>
                <p className="text-[11px] text-[#64748B]">Controls guardian registration, login, and ward attendance visibility.</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(config.guardianPortalEnabled)}
                onChange={(e) => setConfig({ ...config, guardianPortalEnabled: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
              <div>
                <span className="font-bold text-[#172033]">Require Explicit Student Consent</span>
                <p className="text-[11px] text-[#64748B]">Students must consent before guardian links can become active.</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(config.requireStudentConsentForGuardian)}
                onChange={(e) => setConfig({ ...config, requireStudentConsentForGuardian: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
              <div>
                <span className="font-bold text-[#172033]">Require Admin Verification Approval</span>
                <p className="text-[11px] text-[#64748B]">Administrators verify identity documents and activate student links.</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(config.requireAdminApprovalForGuardian)}
                onChange={(e) => setConfig({ ...config, requireAdminApprovalForGuardian: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600"
              />
            </label>

            <div className="flex justify-end pt-2">
              <PrimaryButton type="submit" size="sm" isLoading={saving} icon={<Save className="w-4 h-4" />}>
                Save System Settings
              </PrimaryButton>
            </div>
          </GlassCard>
        </div>
      </form>

      {/* Admin Guardian Verification & Authorization Table */}
      <GlassCard className="p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#172033]">Guardian Accounts &amp; Student Links Authorization</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase text-[#64748B]">Registered Guardians ({guardianOverview.guardians?.length || 0})</p>
            {(guardianOverview.guardians || []).map((g: any) => (
              <div key={g.id} className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-[#172033]">{g.fullName} ({g.relationship})</p>
                  <p className="text-[#64748B]">{g.email} • <strong>{g.verificationStatus}</strong></p>
                </div>
                <div className="flex gap-1.5">
                  {g.verificationStatus !== 'verified' && (
                    <PrimaryButton size="sm" onClick={() => verifyGuardian(g.userId, 'verified')} icon={<CheckCircle2 className="w-3 h-3" />}>
                      Verify
                    </PrimaryButton>
                  )}
                  {g.verificationStatus !== 'rejected' && (
                    <SecondaryButton size="sm" onClick={() => verifyGuardian(g.userId, 'rejected')} icon={<XCircle className="w-3 h-3 text-rose-600" />}>
                      Reject
                    </SecondaryButton>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase text-[#64748B]">Student-Guardian Links ({guardianOverview.links?.length || 0})</p>
            {(guardianOverview.links || []).map((l: any) => (
              <div key={l.id} className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-[#172033]">{l.guardianName} &rarr; {l.studentName}</p>
                  <p className="text-[#64748B]">
                    {l.studentErpId} • Link: <strong>{l.status}</strong> • Consent: <strong>{l.studentConsent}</strong>
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {l.status !== 'active' && (
                    <PrimaryButton size="sm" onClick={() => decideLink(l.id, 'authorize')}>
                      Authorize
                    </PrimaryButton>
                  )}
                  {l.status !== 'revoked' && (
                    <SecondaryButton size="sm" onClick={() => decideLink(l.id, 'revoke')}>
                      Revoke
                    </SecondaryButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </GlassCard>
    </div>
  )
}
