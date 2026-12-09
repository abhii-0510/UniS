import { useState, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import {
  Activity,
  Database,
  Server,
  Radio,
  Bell,
  Play,
  RefreshCw,
  HardDrive,
  AlertTriangle,
  Cpu,
} from 'lucide-react'
import { PageHeader } from '../../shared/ui/PageHeader'
import { GlassCard } from '../../shared/ui/GlassCard'
import { StatCard } from '../../shared/ui/StatCard'
import { PrimaryButton, SecondaryButton } from '../../shared/ui/Buttons'
import { LoadingSkeleton } from '../../shared/ui/States'
import { adminOpsApi } from '../../services/api'

export function SystemHealthPage() {
  const [health, setHealth] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [runningKey, setRunningKey] = useState<string | null>(null)

  const loadHealth = useCallback(async (captureSnapshot = false) => {
    setIsLoading(true)
    try {
      const res = await adminOpsApi.getSystemHealth(captureSnapshot)
      if (res.success) setHealth(res.data)
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to inspect system health')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHealth(false)
  }, [loadHealth])

  const triggerJob = async (jobKey: string) => {
    setRunningKey(jobKey)
    try {
      const res = await adminOpsApi.runJobNow(jobKey)
      if (res.success) {
        toast.success(res.data?.lastResultSummary || `Executed ${jobKey}`)
        await loadHealth(false)
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || `Failed to run ${jobKey}`)
    } finally {
      setRunningKey(null)
    }
  }

  const toggleJobEnabled = async (jobKey: string, enabled: boolean) => {
    try {
      const res = await adminOpsApi.updateJob(jobKey, { enabled })
      if (res.success) {
        toast.success(`${jobKey} ${enabled ? 'enabled' : 'paused'}`)
        await loadHealth(false)
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not update job toggle')
    }
  }

  if (isLoading || !health) return <LoadingSkeleton rows={6} />

  const m = health.metrics || {}
  const srv = health.services || {}

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health & Background Operations"
        subtitle="Real-time API responsiveness, database state, Socket.IO active connections, notification delivery telemetry, and job scheduler."
        badge={health.overallStatus?.toUpperCase()}
        actions={
          <div className="flex gap-2">
            <SecondaryButton size="sm" onClick={() => loadHealth(true)} icon={<Activity className="w-3.5 h-3.5" />}>
              Save Health Snapshot
            </SecondaryButton>
            <PrimaryButton size="sm" onClick={() => loadHealth(false)} icon={<RefreshCw className="w-3.5 h-3.5" />}>
              Refresh Live Metrics
            </PrimaryButton>
          </div>
        }
      />

      {/* Core Performance KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="API Avg Response"
          value={`${m.avgResponseTimeMs || 0} ms`}
          icon={Cpu}
          color="emerald"
          subtitle={`${m.apiRequestsTotal || 0} total requests • ${m.apiErrorCount || 0} errors`}
        />
        <StatCard
          title="Memory Footprint"
          value={`${m.heapUsedMb || 0} MB`}
          icon={Server}
          color="blue"
          subtitle={`RSS ${m.memoryRssMb || 0} MB • Uptime ${m.uptimeSeconds || 0}s`}
        />
        <StatCard
          title="Socket.IO Clients"
          value={m.socketConnections || 0}
          icon={Radio}
          color="violet"
          subtitle="Authenticated active connections"
        />
        <StatCard
          title="Backup Storage"
          value={`${((m.backupStorageBytes || 0) / 1024).toFixed(1)} KB`}
          icon={HardDrive}
          color="amber"
          subtitle={`${m.backupFilesCount || 0} snapshot files`}
        />
      </div>

      {/* Service Health Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {[
          { name: 'Backend API', info: srv.backendApi, detail: `Node ${srv.backendApi?.nodeVersion}`, icon: Server },
          { name: 'Database', info: srv.database, detail: srv.database?.mode, icon: Database },
          { name: 'Socket.IO', info: srv.socketIo, detail: `${srv.socketIo?.activeConnections || 0} active`, icon: Radio },
          { name: 'Notifications', info: srv.notifications, detail: `${srv.notifications?.deliveredCount || 0} ok / ${srv.notifications?.failedCount || 0} fail`, icon: Bell },
          { name: 'Job Scheduler', info: srv.scheduler, detail: `${srv.scheduler?.enabledJobs || 0}/${srv.scheduler?.totalJobs || 0} active`, icon: Activity },
        ].map((card) => {
          const Icon = card.icon
          const ok = card.info?.status === 'healthy'
          return (
            <GlassCard key={card.name} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <Icon className="w-4 h-4 text-[#172033]" />
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {card.info?.status || 'unknown'}
                </span>
              </div>
              <p className="text-xs font-bold text-[#172033]">{card.name}</p>
              <p className="text-[11px] text-[#64748B]">{card.detail}</p>
            </GlassCard>
          )
        })}
      </div>

      {/* Background Jobs Queue */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033]">Background Jobs &amp; Automation Scheduler</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[#64748B] uppercase font-semibold border-b border-slate-100">
              <tr>
                <th className="px-3 py-2.5">Job Name</th>
                <th className="px-3 py-2.5">Schedule</th>
                <th className="px-3 py-2.5">State</th>
                <th className="px-3 py-2.5">Last Run &amp; Summary</th>
                <th className="px-3 py-2.5">Enabled</th>
                <th className="px-3 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(health.jobs || []).map((job: any) => (
                <tr key={job.jobKey}>
                  <td className="px-3 py-2.5">
                    <div className="font-bold text-[#172033]">{job.jobName}</div>
                    <div className="text-[11px] text-[#64748B]">{job.description}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[#64748B]">{job.scheduleLabel}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        job.status === 'failed'
                          ? 'bg-rose-100 text-rose-700'
                          : job.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {job.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 max-w-xs">
                    <div className="text-[11px] text-[#172033]">{job.lastResultSummary || job.lastError || 'Not run yet'}</div>
                    {job.lastRunAt && (
                      <div className="text-[10px] text-[#64748B]">
                        {new Date(job.lastRunAt).toLocaleString()} ({job.lastDurationMs || 0} ms)
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(job.enabled)}
                      onChange={(e) => toggleJobEnabled(job.jobKey, e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <SecondaryButton
                      size="sm"
                      isLoading={runningKey === job.jobKey}
                      onClick={() => triggerJob(job.jobKey)}
                      icon={<Play className="w-3 h-3" />}
                    >
                      Run Now
                    </SecondaryButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* Recent Errors Log */}
      <GlassCard className="p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172033] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" /> Recent System Errors &amp; Alerts ({(health.recentErrors || []).length})
        </h3>
        {(health.recentErrors || []).length === 0 ? (
          <p className="text-xs text-[#64748B]">Zero 5xx or background scheduler failures recorded in this process session.</p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {health.recentErrors.map((err: any, i: number) => (
              <div key={i} className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-xs flex justify-between gap-2">
                <span className="text-rose-900 font-medium">{err.message}</span>
                <span className="text-[10px] text-rose-600 whitespace-nowrap">{new Date(err.timestamp).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  )
}
