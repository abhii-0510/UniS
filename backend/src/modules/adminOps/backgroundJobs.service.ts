import { BackgroundJobModel, BackgroundJobType } from '../../models/BackgroundJob.model'
import { isDbConnected } from '../../config/db'
import { notificationService } from '../notifications/notification.service'
import { smartReminderService } from '../notifications/smartReminder.service'
import { phase5Store } from '../notifications/notification.store'
import { NotificationModel } from '../../models/Notification.model'
import { analyticsAggregationService } from '../ai/analyticsAggregation.service'
import { reportingService } from '../reporting/reporting.service'
import { clearReportCache } from '../reporting/reporting.store'
import { backupService } from './backup.service'
import { auditService } from '../audit/audit.service'
import { recordSystemError } from '../../middleware/requestMetrics'

const DEFAULT_JOBS: Array<{
  jobKey: BackgroundJobType
  jobName: string
  description: string
  scheduleLabel: string
  intervalMs: number
  enabled: boolean
}> = [
  {
    jobKey: 'scheduled_notifications',
    jobName: 'Scheduled Notifications Dispatcher',
    description: 'Delivers due scheduled notifications and promotes scheduled announcements.',
    scheduleLabel: 'Every 30 seconds',
    intervalMs: 30 * 1000,
    enabled: true,
  },
  {
    jobKey: 'scheduled_reports',
    jobName: 'Scheduled Reports Runner',
    description: 'Executes saved ReportConfigurations configured with daily/weekly/monthly schedules.',
    scheduleLabel: 'Every 15 minutes',
    intervalMs: 15 * 60 * 1000,
    enabled: true,
  },
  {
    jobKey: 'attendance_summary_sync',
    jobName: 'Attendance Summary & Cache Sync',
    description: 'Refreshes report caches and triggers rule-based shortage reminder checks.',
    scheduleLabel: 'Every 20 minutes',
    intervalMs: 20 * 60 * 1000,
    enabled: true,
  },
  {
    jobKey: 'expired_notification_cleanup',
    jobName: 'Expired Notification Cleanup',
    description: 'Prunes expired notifications from active stores cleanly.',
    scheduleLabel: 'Every 60 minutes',
    intervalMs: 60 * 60 * 1000,
    enabled: true,
  },
  {
    jobKey: 'analytics_aggregation',
    jobName: 'Periodic Analytics Aggregation',
    description: 'Computes updated university attendance KPIs across active academic records.',
    scheduleLabel: 'Every 30 minutes',
    intervalMs: 30 * 60 * 1000,
    enabled: true,
  },
  {
    jobKey: 'data_consistency_check',
    jobName: 'Academic Data Consistency Audit',
    description: 'Validates cross-entity references across enrollments, subjects, and timetable slots.',
    scheduleLabel: 'Every 60 minutes',
    intervalMs: 60 * 60 * 1000,
    enabled: true,
  },
  {
    jobKey: 'scheduled_backup',
    jobName: 'Scheduled Database Snapshot',
    description: 'Creates verified SHA-256 snapshot of institutional academic & attendance records.',
    scheduleLabel: 'Every 24 hours',
    intervalMs: 24 * 60 * 60 * 1000,
    enabled: false,
  },
]

export const backgroundJobsStore = {
  jobs: DEFAULT_JOBS.map((j) => ({
    ...j,
    status: 'idle' as 'idle' | 'running' | 'completed' | 'failed',
    isLocked: false,
    lockedAt: null as Date | null,
    attempts: 0,
    maxRetries: 2,
    lastRunAt: null as Date | null,
    nextRunAt: new Date(Date.now() + j.intervalMs),
    lastDurationMs: null as number | null,
    lastResultSummary: null as string | null,
    lastError: null as string | null,
    history: [] as Array<{ runAt: string; status: 'completed' | 'failed'; durationMs: number; summary?: string; error?: string }>,
  })),
}

const activeLocks = new Set<string>()
let schedulerTimer: NodeJS.Timeout | null = null

export const backgroundJobsService = {
  async initJobs() {
    if (isDbConnected()) {
      try {
        await Promise.all(
          DEFAULT_JOBS.map((def) =>
            BackgroundJobModel.findOneAndUpdate(
              { jobKey: def.jobKey },
              {
                $setOnInsert: {
                  ...def,
                  status: 'idle',
                  attempts: 0,
                  maxRetries: 2,
                  nextRunAt: new Date(Date.now() + def.intervalMs),
                },
                // Recover stale locks left behind by unexpected restarts
                $set: { isLocked: false, lockedAt: null },
              },
              { upsert: true }
            )
          )
        )
      } catch (_e) {}
    } else {
      for (const j of backgroundJobsStore.jobs) {
        j.isLocked = false
        j.lockedAt = null
      }
    }
  },

  async listJobs() {
    if (isDbConnected()) {
      try {
        return await BackgroundJobModel.find().lean()
      } catch (_e) {}
    }
    return backgroundJobsStore.jobs.map((j) => ({ ...j }))
  },

  async updateJobConfig(
    jobKey: BackgroundJobType,
    updates: { enabled?: boolean; intervalMs?: number },
    actor: { userId: string; role: string; name?: string }
  ) {
    const cleanInterval = updates.intervalMs ? Math.max(10000, Number(updates.intervalMs)) : undefined
    let updated: any = null

    if (isDbConnected()) {
      const setDoc: any = {}
      if (typeof updates.enabled === 'boolean') setDoc.enabled = updates.enabled
      if (cleanInterval) {
        setDoc.intervalMs = cleanInterval
        setDoc.nextRunAt = new Date(Date.now() + cleanInterval)
      }
      updated = await BackgroundJobModel.findOneAndUpdate({ jobKey }, { $set: setDoc }, { new: true }).lean()
    } else {
      const job = backgroundJobsStore.jobs.find((j) => j.jobKey === jobKey)
      if (job) {
        if (typeof updates.enabled === 'boolean') job.enabled = updates.enabled
        if (cleanInterval) {
          job.intervalMs = cleanInterval
          job.nextRunAt = new Date(Date.now() + cleanInterval)
        }
        updated = { ...job }
      }
    }

    if (!updated) return null
    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'BACKGROUND_JOB_UPDATED',
      targetEntity: 'BackgroundJob',
      targetId: jobKey,
      afterValue: { enabled: updated.enabled, intervalMs: updated.intervalMs },
      outcome: 'success',
      reason: `Updated job schedule configuration for ${jobKey}`,
    })
    return updated
  },

  async _executeJobWork(jobKey: BackgroundJobType, actor?: { userId: string; role: string; name?: string }): Promise<string> {
    switch (jobKey) {
      case 'scheduled_notifications': {
        const res = await notificationService.processDueScheduledJobs()
        return `Processed ${res.processedJobs} due notification/announcement batch(es).`
      }
      case 'scheduled_reports': {
        const configs = await reportingService.listConfigs({ userId: actor?.userId || 'system', role: 'admin' })
        const due = configs.filter((c: any) => c.scheduleFrequency && c.scheduleFrequency !== 'none')
        let generated = 0
        for (const c of due.slice(0, 10)) {
          await reportingService.generateAndPersistReport(
            { userId: c.ownerId || 'system', role: 'admin', name: 'Scheduled Runner' },
            { scope: c.reportScope || 'university', format: c.defaultFormat || 'pdf', filters: c.filters || {}, title: `${c.name} (Scheduled)` }
          )
          generated += 1
        }
        return `Evaluated ${due.length} scheduled report config(s); generated ${generated} report(s).`
      }
      case 'attendance_summary_sync': {
        clearReportCache()
        const sweep = await smartReminderService.runSmartReminders({
          userId: actor?.userId || 'system',
          role: 'admin',
        })
        return `Cleared stale report cache; evaluated ${sweep.notificationsCreated ?? 0} reminder alert(s).`
      }
      case 'expired_notification_cleanup': {
        const now = new Date()
        let cleaned = 0
        if (isDbConnected()) {
          const res = await NotificationModel.deleteMany({ expiresAt: { $ne: null, $lte: now } })
          cleaned = res.deletedCount || 0
        } else {
          const before = phase5Store.notifications.length
          phase5Store.notifications = phase5Store.notifications.filter(
            (n) => !n.expiresAt || new Date(n.expiresAt).getTime() > now.getTime()
          )
          cleaned = before - phase5Store.notifications.length
        }
        return `Removed ${cleaned} expired notification record(s).`
      }
      case 'analytics_aggregation': {
        const agg = await analyticsAggregationService.computeAggregates({ userId: 'system', role: 'admin' }, {})
        return `Aggregated ${agg.totalConductedSessions} sessions across ${agg.totalStudentsAnalyzed} students (avg ${agg.averageAttendance}%).`
      }
      case 'data_consistency_check': {
        const check = await backupService.runConsistencyCheck()
        return check.healthy
          ? `Verified integrity across ${check.entitiesChecked.enrollments} enrollments and ${check.entitiesChecked.timetableSlots} timetable slots (0 issues).`
          : `Detected ${check.issueCount} referential integrity notice(s).`
      }
      case 'scheduled_backup': {
        const bkp = await backupService.createBackup(
          { scope: 'full', note: 'Automated background job snapshot' },
          actor || { userId: 'system-scheduler', role: 'admin', name: 'Scheduler' }
        )
        return `Created verified snapshot ${bkp.backupCode} (${bkp.sizeBytes} bytes).`
      }
      default:
        return 'No-op'
    }
  },

  async runJobNow(jobKey: BackgroundJobType, actor?: { userId: string; role: string; name?: string }) {
    if (activeLocks.has(jobKey)) {
      return { skippedDuplicate: true, jobKey, message: 'Job is already running.' }
    }

    const jobs = await this.listJobs()
    const target = jobs.find((j: any) => j.jobKey === jobKey)
    if (!target) return null

    activeLocks.add(jobKey)
    const startMs = Date.now()
    let summary = ''
    let finalStatus: 'completed' | 'failed' = 'completed'
    let lastError: string | null = null
    let attempts = 0
    const maxRetries = target.maxRetries ?? 2

    try {
      while (attempts <= maxRetries) {
        attempts += 1
        try {
          summary = await this._executeJobWork(jobKey, actor)
          finalStatus = 'completed'
          lastError = null
          break
        } catch (err: any) {
          lastError = err?.message || 'Background job execution failed'
          finalStatus = 'failed'
          recordSystemError({ message: `Job [${jobKey}] attempt ${attempts} failed: ${lastError}` })
        }
      }
    } finally {
      activeLocks.delete(jobKey)
    }

    const durationMs = Math.max(1, Date.now() - startMs)
    const now = new Date()
    const historyEntry = {
      runAt: now.toISOString(),
      status: finalStatus,
      durationMs,
      ...(summary ? { summary } : {}),
      ...(lastError ? { error: lastError } : {}),
    }

    let updatedJob: any = null
    if (isDbConnected()) {
      updatedJob = await BackgroundJobModel.findOneAndUpdate(
        { jobKey },
        {
          $set: {
            status: finalStatus,
            isLocked: false,
            lockedAt: null,
            attempts,
            lastRunAt: now,
            nextRunAt: new Date(now.getTime() + (target.intervalMs || 60000)),
            lastDurationMs: durationMs,
            lastResultSummary: summary || null,
            lastError,
          },
          $push: {
            history: { $each: [historyEntry], $position: 0, $slice: 15 },
          },
        },
        { new: true }
      ).lean()
    } else {
      const local = backgroundJobsStore.jobs.find((j) => j.jobKey === jobKey)!
      local.status = finalStatus
      local.isLocked = false
      local.lockedAt = null
      local.attempts = attempts
      local.lastRunAt = now
      local.nextRunAt = new Date(now.getTime() + local.intervalMs)
      local.lastDurationMs = durationMs
      local.lastResultSummary = summary || null
      local.lastError = lastError
      local.history.unshift(historyEntry)
      if (local.history.length > 15) local.history.length = 15
      updatedJob = { ...local }
    }

    if (actor) {
      await auditService.log({
        actorId: actor.userId,
        actorRole: actor.role,
        actorName: actor.name,
        action: 'BACKGROUND_JOB_EXECUTED',
        targetEntity: 'BackgroundJob',
        targetId: jobKey,
        afterValue: { status: finalStatus, durationMs, summary, attempts },
        outcome: finalStatus === 'completed' ? 'success' : 'failure',
        reason: summary || lastError || `Manual run of ${jobKey}`,
      })
    }

    return updatedJob
  },

  async tickDueJobs() {
    const now = Date.now()
    const jobs = await this.listJobs()
    for (const j of jobs) {
      if (!j.enabled || j.isLocked) continue
      const nextTs = j.nextRunAt ? new Date(j.nextRunAt).getTime() : 0
      if (nextTs <= now) {
        await this.runJobNow(j.jobKey).catch(() => {})
      }
    }
  },

  startScheduler() {
    if (schedulerTimer) return
    schedulerTimer = setInterval(() => {
      this.tickDueJobs().catch(() => {})
    }, 30000)
    schedulerTimer.unref()
  },

  stopScheduler() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer)
      schedulerTimer = null
    }
  },
}
