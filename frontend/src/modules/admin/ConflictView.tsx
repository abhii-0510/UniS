import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ShieldCheck, AlertTriangle, RefreshCw, CalendarClock, CheckCircle2 } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { StatusBadge } from '../../shared/ui/StatusBadge'
import { LoadingSkeleton } from '../../shared/ui/States'
import { timetableApi } from '../../services/api'

export function ConflictView() {
  const navigate = useNavigate()
  const [audit, setAudit] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)

  const runScan = async () => {
    setIsLoading(true)
    try {
      const res = await timetableApi.scanConflicts()
      if (res.success) setAudit(res.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to run conflict scan')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    runScan()
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Timetable Conflict Auditor"
        subtitle="Real-time server-side validation log checking classroom, faculty & section overlaps across campus."
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton
              size="sm"
              onClick={runScan}
              icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              Re-scan Schedule
            </SecondaryButton>
            <PrimaryButton size="sm" onClick={() => navigate('/admin/timetable')} icon={<CalendarClock className="w-4 h-4" />}>
              Open Master Timetable
            </PrimaryButton>
          </div>
        }
      />

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Active Entries Audited"
              value={audit?.totalCheckedEntries ?? 0}
              icon={CalendarClock}
              color="blue"
            />
            <StatCard
              title="Detected Conflicts"
              value={audit?.conflictsCount ?? 0}
              icon={audit?.conflictsCount ? AlertTriangle : ShieldCheck}
              color={audit?.conflictsCount ? 'rose' : 'emerald'}
            />
            <StatCard
              title="Overlap Guard Policy"
              value="Active"
              icon={CheckCircle2}
              color="emerald"
              subtitle="Open-interval check (adjacent slots allowed)"
            />
          </div>

          {audit?.conflictsCount === 0 ? (
            <GlassCard className="p-8 text-center border-emerald-200/80 bg-gradient-to-br from-emerald-50/40 via-white to-white">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold text-[#172033]">Zero Scheduling Conflicts Detected</h3>
              <p className="text-xs text-[#64748B] max-w-md mx-auto mt-1">
                All {audit.totalCheckedEntries} active timetable slots satisfy classroom exclusivity, faculty availability, section non-overlap, and academic period rules.
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-3">
              {(audit?.conflicts || []).map((c: any, idx: number) => (
                <GlassCard key={idx} className="p-4 border-rose-200 bg-rose-50/40 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <StatusBadge status={c.type} variant="absent" />
                      <span className="text-xs font-bold text-rose-800">{c.weekday}</span>
                    </div>
                    <p className="text-sm font-bold text-[#172033]">{c.message}</p>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}

          {/* Authoritative Validation Guard Matrix */}
          <GlassCard className="p-5">
            <h3 className="text-base font-bold text-[#172033] mb-3">Authoritative Conflict Rules Enforced by Backend</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                { title: '1. Classroom Double-Booking Guard', desc: 'Prevents scheduling two lectures in the same classroom on the same day with overlapping time intervals.' },
                { title: '2. Faculty Double-Booking Guard', desc: 'Prevents assigning the same faculty member to two concurrent classes across any sections or rooms.' },
                { title: '3. Student Section Overlap Guard', desc: 'Prevents scheduling overlapping classes for the same Program, Semester, and Section.' },
                { title: '4. Open-Interval Boundary Rule', desc: 'Allows back-to-back lectures (e.g. 09:00–10:00 followed immediately by 10:00–11:00) without false conflicts.' },
              ].map((rule, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="font-bold text-[#172033] mb-1">{rule.title}</div>
                  <div className="text-[#64748B] leading-relaxed">{rule.desc}</div>
                </div>
              ))}
            </div>
          </GlassCard>
        </>
      )}
    </div>
  )
}
