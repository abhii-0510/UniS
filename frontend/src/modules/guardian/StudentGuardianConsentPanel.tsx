import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { ShieldCheck, CheckCircle2, XCircle } from 'lucide-react'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { studentGuardianApi } from '../../services/api'

export function StudentGuardianConsentPanel() {
  const [links, setLinks] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const res = await studentGuardianApi.list()
      if (res.success) setLinks(res.data || [])
    } catch (_e) {
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const decide = async (id: string, consent: 'granted' | 'revoked') => {
    try {
      const res = await studentGuardianApi.decideConsent(id, consent)
      if (res.success) {
        toast.success(`Guardian access ${consent === 'granted' ? 'consented' : 'revoked'}`)
        await load()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Consent update failed')
    }
  }

  return (
    <GlassCard className="p-6 space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-emerald-600" />
        <div>
          <h3 className="text-base font-bold text-[#172033]">Guardian Access Consent Controls</h3>
          <p className="text-xs text-[#64748B]">
            Guardians cannot view your attendance or timetable without both your consent and university authorization.
          </p>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[#64748B]">Loading guardian access links...</p>
      ) : links.length === 0 ? (
        <p className="text-xs text-[#64748B]">No guardian link requests or active links exist on your account.</p>
      ) : (
        <div className="space-y-3">
          {links.map((l) => (
            <div
              key={l.id}
              className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-[#172033]">
                  {l.guardianName} <span className="text-xs font-normal text-[#64748B]">({l.relationship})</span>
                </p>
                <p className="text-xs text-[#64748B]">
                  {l.guardianEmail} • Status: <strong className="uppercase">{l.status}</strong> • Consent: <strong>{l.studentConsent}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {l.studentConsent !== 'granted' && (
                  <PrimaryButton size="sm" onClick={() => decide(l.id, 'granted')} icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                    Grant Consent
                  </PrimaryButton>
                )}
                {l.status !== 'revoked' && (
                  <SecondaryButton size="sm" onClick={() => decide(l.id, 'revoked')} icon={<XCircle className="w-3.5 h-3.5 text-rose-600" />}>
                    Revoke Access
                  </SecondaryButton>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  )
}
