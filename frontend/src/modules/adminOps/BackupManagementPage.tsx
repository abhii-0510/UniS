import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import {
  Database,
  Download,
  ShieldCheck,
  RotateCcw,
  Archive,
  CheckCircle2,
  AlertTriangle,
  Plus,
} from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { adminOpsApi, academicYearsApi } from '../../services/api'

export function BackupManagementPage() {
  const [backups, setBackups] = useState<any[]>([])
  const [storage, setStorage] = useState<any>(null)
  const [years, setYears] = useState<any[]>([])
  const [consistency, setConsistency] = useState<any>(null)
  const [scope, setScope] = useState<'full' | 'academic' | 'attendance_audit'>('full')
  const [note, setNote] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [creating, setCreating] = useState(false)

  // Restore confirmation dialog state
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null)
  const [restorePhrase, setRestorePhrase] = useState('')
  const [restoring, setRestoring] = useState(false)

  const loadAll = useCallback(async () => {
    setIsLoading(true)
    try {
      const [bkpRes, ayRes] = await Promise.all([adminOpsApi.listBackups(), academicYearsApi.list()])
      if (bkpRes.success) {
        setBackups(bkpRes.data?.backups || [])
        setStorage(bkpRes.data?.storage || null)
      }
      if (ayRes.success) setYears(ayRes.data || [])
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to load backup metadata')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleCreateBackup = async () => {
    setCreating(true)
    try {
      const res = await adminOpsApi.createBackup({ scope, note })
      if (res.success) {
        toast.success(`Backup ${res.data.backupCode} created`)
        setNote('')
        await loadAll()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Backup creation failed')
    } finally {
      setCreating(false)
    }
  }

  const handleVerify = async (code: string) => {
    try {
      const res = await adminOpsApi.verifyBackup(code)
      if (res.success) {
        toast.success(`SHA-256 verified for ${code}`)
        await loadAll()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Verification failed')
    }
  }

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return
    setRestoring(true)
    try {
      const res = await adminOpsApi.restoreBackup(restoreTarget, {
        confirmRestore: true,
        confirmationPhrase: restorePhrase.trim(),
      })
      if (res.success) {
        toast.success(`Backup ${restoreTarget} restored safely`)
        setRestoreTarget(null)
        setRestorePhrase('')
        await loadAll()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Restore failed')
    } finally {
      setRestoring(false)
    }
  }

  const handleRunConsistency = async () => {
    try {
      const res = await adminOpsApi.consistencyCheck()
      if (res.success) {
        setConsistency(res.data)
        toast.success(res.data.healthy ? 'All academic relations passed consistency check' : 'Issues detected')
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Consistency check failed')
    }
  }

  const handleExportCleanJson = async () => {
    try {
      const blob = await adminOpsApi.exportDataBlob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `unis_sanitized_data_${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Sanitized institutional data package exported')
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Data export failed')
    }
  }

  const handleArchiveYear = async (yearId: string, name: string) => {
    try {
      const res = await adminOpsApi.archiveAcademicYear(yearId, true)
      if (res.success) {
        toast.success(`Archived academic year ${name}`)
        await loadAll()
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Archival blocked')
    }
  }

  if (isLoading) return <LoadingSkeleton rows={6} />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup, Recovery & Data Management"
        subtitle="Create SHA-256 verified snapshots, inspect integrity, restore with explicit confirmation, run consistency audits, and archive completed academic years."
        badge={`${backups.length} Snapshots • ${storage?.totalMb ?? 0} MB`}
        actions={
          <div className="flex flex-wrap gap-2">
            <SecondaryButton size="sm" onClick={handleRunConsistency} icon={<ShieldCheck className="w-3.5 h-3.5" />}>
              Run Consistency Check
            </SecondaryButton>
            <SecondaryButton size="sm" onClick={handleExportCleanJson} icon={<Download className="w-3.5 h-3.5" />}>
              Export Clean JSON
            </SecondaryButton>
          </div>
        }
      />

      {/* Create Backup Panel */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
          <Database className="w-4 h-4 text-emerald-600" /> Create Verified Database Backup
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          >
            <option value="full">Full Institutional Snapshot</option>
            <option value="academic">Academic &amp; Timetable Only</option>
            <option value="attendance_audit">Attendance &amp; Audit Focus</option>
          </select>
          <input
            type="text"
            placeholder="Backup label / reason (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <PrimaryButton size="sm" isLoading={creating} onClick={handleCreateBackup} icon={<Plus className="w-3.5 h-3.5" />}>
            Create Snapshot
          </PrimaryButton>
        </div>
      </GlassCard>

      {/* Consistency Check Diagnostic Output */}
      {consistency && (
        <GlassCard className={`p-5 space-y-2 border ${consistency.healthy ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-200 bg-amber-50/40'}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
              {consistency.healthy ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
              Data Consistency Check ({consistency.issueCount} issues)
            </h3>
            <span className="text-[11px] text-[#64748B]">Checked at {new Date(consistency.checkedAt).toLocaleString()}</span>
          </div>
          {consistency.issues.length > 0 && (
            <ul className="text-xs text-amber-900 list-disc pl-5 space-y-1">
              {consistency.issues.map((iss: any, i: number) => (
                <li key={i}><strong>{iss.entity} ({iss.id}):</strong> {iss.detail}</li>
              ))}
            </ul>
          )}
        </GlassCard>
      )}

      {/* Backup History Table */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033]">Backup History &amp; Integrity Verification</h3>
        {backups.length === 0 ? (
          <p className="text-xs text-[#64748B]">No snapshots created yet. Click "Create Snapshot" above to archive current campus data.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
                <tr>
                  <th className="px-3 py-2.5">Code</th>
                  <th className="px-3 py-2.5">Scope</th>
                  <th className="px-3 py-2.5">Size</th>
                  <th className="px-3 py-2.5">SHA-256 Digest</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <tr key={b.backupCode}>
                    <td className="px-3 py-2.5 font-mono font-bold text-emerald-700">{b.backupCode}</td>
                    <td className="px-3 py-2.5 uppercase text-[10px] font-bold">{b.scope}</td>
                    <td className="px-3 py-2.5">{(b.sizeBytes / 1024).toFixed(1)} KB</td>
                    <td className="px-3 py-2.5 font-mono text-[10px] text-[#64748B]">{String(b.checksumSha256).slice(0, 18)}...</td>
                    <td className="px-3 py-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                        {b.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 flex gap-2">
                      <SecondaryButton size="sm" onClick={() => handleVerify(b.backupCode)} icon={<ShieldCheck className="w-3 h-3" />}>
                        Verify
                      </SecondaryButton>
                      <SecondaryButton size="sm" onClick={() => setRestoreTarget(b.backupCode)} icon={<RotateCcw className="w-3 h-3 text-amber-700" />}>
                        Restore
                      </SecondaryButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {/* Academic Year Archival */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
          <Archive className="w-4 h-4 text-blue-600" /> Academic Year Archival
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {years.map((y) => (
            <div key={y._id || y.id} className="p-3.5 rounded-2xl border border-slate-200 bg-white flex items-center justify-between text-xs">
              <div>
                <p className="font-bold text-[#172033]">{y.name}</p>
                <p className="text-[11px] text-[#64748B]">Status: {y.isActive ? 'ACTIVE' : y.status}</p>
              </div>
              {!y.isActive && y.status !== 'completed' ? (
                <SecondaryButton size="sm" onClick={() => handleArchiveYear(y._id || y.id, y.name)}>
                  Archive
                </SecondaryButton>
              ) : (
                <span className="text-[10px] font-bold uppercase text-slate-500">
                  {y.isActive ? 'Active Session' : 'Archived'}
                </span>
              )}
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Restore Confirmation Dialog */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-amber-200 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#172033]">Confirm Authorized Database Restoration</h3>
            <p className="text-xs text-[#64748B]">
              Restoring snapshot <strong className="font-mono">{restoreTarget}</strong> verifies SHA-256 integrity first and never exposes database credentials. Type <strong className="font-mono text-rose-700">RESTORE_UNIS_BACKUP</strong> below to confirm.
            </p>
            <input
              type="text"
              placeholder="RESTORE_UNIS_BACKUP"
              value={restorePhrase}
              onChange={(e) => setRestorePhrase(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <SecondaryButton size="sm" onClick={() => { setRestoreTarget(null); setRestorePhrase('') }}>
                Cancel
              </SecondaryButton>
              <PrimaryButton size="sm" isLoading={restoring} onClick={handleConfirmRestore}>
                Confirm &amp; Restore
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
