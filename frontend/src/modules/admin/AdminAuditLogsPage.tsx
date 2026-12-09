import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { ScrollText, RefreshCw } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { SelectInput } from '../../shared/ui/SelectInput'
import { SearchInput } from '../../shared/ui/SearchInput'
import { SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { attendanceApi } from '../../services/api'

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<any[]>([])
  const [actionFilter, setActionFilter] = useState('')
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  const loadLogs = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await attendanceApi.getAuditLogs({ action: actionFilter, limit: 150 })
      if (res.success) setLogs(res.data || [])
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load audit logs')
    } finally {
      setIsLoading(false)
    }
  }, [actionFilter])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  const filtered = logs.filter((l) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      l.action?.toLowerCase().includes(q) ||
      l.reason?.toLowerCase().includes(q) ||
      l.actorId?.name?.toLowerCase().includes(q) ||
      l.studentId?.name?.toLowerCase().includes(q) ||
      l.sessionId?.sessionCode?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Audit Trail & Security Logs"
        subtitle="Immutable record of session transitions, manual marks, status corrections, QR replays, and rejected GPS attempts."
        badge={`${filtered.length} Events`}
        actions={
          <SecondaryButton size="sm" onClick={loadLogs} icon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh Logs
          </SecondaryButton>
        }
      />

      <GlassCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <SearchInput
              placeholder="Search actor, student, session code, or reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          </div>
          <SelectInput
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            options={[
              { value: '', label: 'All Audit Actions' },
              { value: 'ATTENDANCE_MARKED', label: 'Verified Attendance' },
              { value: 'STATUS_CORRECTION', label: 'Manual Status Corrections' },
              { value: 'MANUAL_MARK', label: 'Manual Markings' },
              { value: 'QR_REPLAY_FLAGGED', label: 'QR Replay Flags' },
              { value: 'SUSPICIOUS_ATTEMPT', label: 'Suspicious Risk Alerts' },
              { value: 'ATTENDANCE_REJECTED', label: 'Rejected Submissions' },
              { value: 'VERIFICATION_FAILED', label: 'Verification Failures' },
              { value: 'SESSION_CREATED', label: 'Session Created' },
              { value: 'SESSION_ENDED', label: 'Session Ended' },
            ]}
          />
        </div>
      </GlassCard>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Session</th>
                  <th className="px-4 py-3">Change / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#64748B]">
                      <ScrollText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                      No matching audit events found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((l) => (
                    <tr key={l._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#172033]">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            l.action.includes('REPLAY') || l.action.includes('SUSPICIOUS') || l.action.includes('REJECTED')
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : l.action.includes('CORRECTION') || l.action.includes('MANUAL')
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {l.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#172033]">
                        {l.actorId?.name || String(l.actorId || 'System')}
                      </td>
                      <td className="px-4 py-3 text-[#64748B]">
                        {l.studentId?.name ? `${l.studentId.name} (${l.studentId.erpId})` : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-emerald-700">
                        {l.sessionId?.sessionCode || '—'}
                      </td>
                      <td className="px-4 py-3 text-[#64748B] max-w-md">
                        {l.oldValue || l.newValue ? (
                          <div className="font-mono text-[10px] text-slate-500 mb-0.5">
                            {l.oldValue ? `${JSON.stringify(l.oldValue)} → ` : ''}
                            {l.newValue ? JSON.stringify(l.newValue) : ''}
                          </div>
                        ) : null}
                        <div>{l.reason}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
    </div>
  )
}
