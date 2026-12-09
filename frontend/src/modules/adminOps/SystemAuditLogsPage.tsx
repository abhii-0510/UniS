import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { ScrollText, Download, RefreshCw, ShieldAlert, ArrowRight } from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { auditLogsApi } from '../../services/api'
import { useDebounce } from '../../shared/utils/useDebounce'

export function SystemAuditLogsPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<any[]>([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, pages: 1 })
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 300)
  const [role, setRole] = useState('')
  const [action, setAction] = useState('')
  const [outcome, setOutcome] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)

  const loadLogs = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await auditLogsApi.list({
        search: debouncedSearch || undefined,
        role: role || undefined,
        action: action || undefined,
        outcome: outcome || undefined,
        from: from || undefined,
        to: to || undefined,
        page,
        limit: 25,
      })
      if (res.success && res.data) {
        setItems(res.data.items || [])
        setPagination(res.data.pagination || { total: 0, page: 1, limit: 25, pages: 1 })
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load system audit trail')
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearch, role, action, outcome, from, to, page])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  const handleExport = async (fmt: 'csv' | 'json') => {
    try {
      const blob = await auditLogsApi.exportBlob(fmt, { search, role, action, outcome, from, to })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `unis_system_audit_${new Date().toISOString().slice(0, 10)}.${fmt}`
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`Exported ${fmt.toUpperCase()} audit archive`)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Audit export failed')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Audit Trail & Compliance History"
        subtitle="Append-only record of logins, failed auth, attendance mutations, academic governance, announcements, backups, and guardian access."
        badge={`${pagination.total} Events`}
        actions={
          <div className="flex flex-wrap gap-2">
            <SecondaryButton size="sm" onClick={() => navigate('/admin/audit-logs')} icon={<ArrowRight className="w-3.5 h-3.5" />}>
              Attendance Audit View
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={() => handleExport('csv')} icon={<Download className="w-3.5 h-3.5" />}>
              CSV
            </SecondaryButton>
            <PrimaryButton size="sm" onClick={loadLogs} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh
            </PrimaryButton>
          </div>
        }
      />

      <GlassCard className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <input
          type="text"
          placeholder="Search actor, action, target ID, reason..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
        />
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value)
            setPage(1)
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
        >
          <option value="">All Roles</option>
          <option value="admin">Admin</option>
          <option value="faculty">Faculty</option>
          <option value="student">Student</option>
          <option value="guardian">Guardian</option>
          <option value="anonymous">Anonymous</option>
        </select>
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value)
            setPage(1)
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
        >
          <option value="">All Actions</option>
          <option value="LOGIN_SUCCESS">Login Success</option>
          <option value="LOGIN_FAILED">Failed Login</option>
          <option value="REPORT_GENERATED">Report Generated</option>
          <option value="GUARDIAN_ACCESS_STUDENT_ATTENDANCE">Guardian Access</option>
          <option value="GUARDIAN_LINK_CHANGED">Guardian Link Changed</option>
          <option value="TIMETABLE_MODIFIED">Timetable Modified</option>
          <option value="ENROLLMENT_CHANGED">Enrollment Changed</option>
          <option value="FACULTY_CHANGED">Faculty Changed</option>
          <option value="ANNOUNCEMENT_PUBLISHED">Announcement Published</option>
          <option value="NOTIFICATION_BROADCAST">Notification Broadcast</option>
          <option value="CONFIG_UPDATED">Config Updated</option>
          <option value="BACKUP_CREATED">Backup Created</option>
          <option value="BACKUP_RESTORED">Backup Restored</option>
        </select>
        <select
          value={outcome}
          onChange={(e) => {
            setOutcome(e.target.value)
            setPage(1)
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
        >
          <option value="">All Outcomes</option>
          <option value="success">Success</option>
          <option value="failure">Failure</option>
          <option value="denied">Denied</option>
        </select>
        <div className="flex gap-2">
          <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1) }} className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs" />
          <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1) }} className="w-1/2 px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs" />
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
                  <th className="px-3 py-3">Timestamp</th>
                  <th className="px-3 py-3">Actor / Role</th>
                  <th className="px-3 py-3">Action</th>
                  <th className="px-3 py-3">Target Entity</th>
                  <th className="px-3 py-3">Outcome</th>
                  <th className="px-3 py-3">IP &amp; Before/After Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#64748B]">
                      <ScrollText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                      No system audit records match your filters.
                    </td>
                  </tr>
                ) : (
                  items.map((l) => (
                    <tr key={l._id || l.id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-3 py-2.5 text-[#64748B] whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-[#172033]">{l.actorName}</div>
                        <div className="text-[10px] font-mono text-[#64748B]">{l.actorRole} • {l.actorId}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-emerald-800">{l.action}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-semibold text-[#172033]">{l.targetEntity}</span>
                        {l.targetId && <div className="text-[10px] font-mono text-[#64748B]">{l.targetId}</div>}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            l.outcome === 'success'
                              ? 'bg-emerald-100 text-emerald-700'
                              : l.outcome === 'denied'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {l.outcome}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 max-w-xs space-y-1">
                        <p className="text-[#172033]">{l.reason}</p>
                        {l.ipAddress && <p className="text-[10px] font-mono text-[#64748B]">IP: {l.ipAddress}</p>}
                        {(l.beforeValue || l.afterValue) && (
                          <p className="text-[10px] font-mono text-slate-500 truncate">
                            {l.beforeValue ? `Before: ${JSON.stringify(l.beforeValue)} ` : ''}
                            {l.afterValue ? `After: ${JSON.stringify(l.afterValue)}` : ''}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pagination.pages > 1 && (
            <div className="p-3 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Page {pagination.page} of {pagination.pages} ({pagination.total} logs)
              </span>
              <div className="flex gap-2">
                <SecondaryButton size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Prev
                </SecondaryButton>
                <SecondaryButton size="sm" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </SecondaryButton>
              </div>
            </div>
          )}

          <div className="p-3 bg-violet-50/70 border-t border-violet-100 flex items-center gap-2 text-[11px] text-violet-900">
            <ShieldAlert className="w-4 h-4 text-[#7655E8] flex-shrink-0" />
            <span>Audit logs are strictly append-only for standard users and automatically redact credentials, passwords, and bearer tokens.</span>
          </div>
        </GlassCard>
      )}
    </div>
  )
}
