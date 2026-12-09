import { SystemHealthLogModel, ServiceHealthState } from '../../models/SystemHealthLog.model'
import { isDbConnected } from '../../config/db'
import { getRequestMetricsSnapshot } from '../../middleware/requestMetrics'
import { notificationChannelsService } from '../notifications/notificationChannels.service'
import { backgroundJobsService } from './backgroundJobs.service'
import { backupService } from './backup.service'

export const healthStore = {
  snapshots: [] as any[],
}

export const systemHealthService = {
  async getLiveHealthSnapshot(persist = false) {
    const reqMetrics = getRequestMetricsSnapshot()
    const mem = process.memoryUsage()
    const memoryRssMb = Number((mem.rss / (1024 * 1024)).toFixed(1))
    const heapUsedMb = Number((mem.heapUsed / (1024 * 1024)).toFixed(1))
    const heapTotalMb = Number((mem.heapTotal / (1024 * 1024)).toFixed(1))
    const dbOnline = isDbConnected()

    const [deliveries, jobs, backups] = await Promise.all([
      notificationChannelsService.listDeliveries({ limit: 300 }),
      backgroundJobsService.listJobs(),
      backupService.listBackups(),
    ])
    const storageStats = backupService.getStorageStats()
    const providerStatus = notificationChannelsService.getProviderConfigStatus()

    const deliveryDelivered = deliveries.filter((d: any) => d.status === 'delivered' || d.status === 'sent').length
    const deliveryFailed = deliveries.filter((d: any) => d.status === 'failed').length
    const activeJobsCount = jobs.filter((j: any) => j.enabled).length
    const failedJobs = jobs.filter((j: any) => j.status === 'failed')

    let overallStatus: ServiceHealthState = 'healthy'
    if (failedJobs.length > 0 || reqMetrics.apiErrorCount > 10) {
      overallStatus = 'degraded'
    }

    const snapshot = {
      overallStatus,
      timestamp: new Date().toISOString(),
      services: {
        backendApi: {
          status: 'healthy' as ServiceHealthState,
          uptimeSeconds: Math.round(process.uptime()),
          nodeVersion: process.version,
          platform: process.platform,
        },
        database: {
          status: (dbOnline ? 'healthy' : 'degraded') as ServiceHealthState,
          mode: dbOnline ? 'MongoDB Primary' : 'Hybrid In-Memory Fallback',
          connected: dbOnline,
        },
        socketIo: {
          status: 'healthy' as ServiceHealthState,
          activeConnections: reqMetrics.socketConnections,
        },
        notifications: {
          status: (deliveryFailed > 0 ? 'degraded' : 'healthy') as ServiceHealthState,
          deliveredCount: deliveryDelivered,
          failedCount: deliveryFailed,
          providers: providerStatus,
        },
        scheduler: {
          status: (failedJobs.length > 0 ? 'degraded' : 'healthy') as ServiceHealthState,
          totalJobs: jobs.length,
          enabledJobs: activeJobsCount,
          failedJobsCount: failedJobs.length,
        },
      },
      metrics: {
        uptimeSeconds: Math.round(process.uptime()),
        dbConnected: dbOnline,
        memoryRssMb,
        heapUsedMb,
        heapTotalMb,
        socketConnections: reqMetrics.socketConnections,
        apiRequestsTotal: reqMetrics.requestsTotal,
        apiErrorCount: reqMetrics.apiErrorCount,
        avgResponseTimeMs: reqMetrics.avgResponseTimeMs,
        deliveryFailedCount: deliveryFailed,
        activeJobsCount,
        failedJobsCount: failedJobs.length,
        backupStorageBytes: storageStats.totalBytes,
        backupFilesCount: storageStats.backupFilesCount,
        backupRecordsCount: backups.length,
      },
      jobs,
      recentErrors: reqMetrics.recentErrors,
    }

    if (persist) {
      if (isDbConnected()) {
        await SystemHealthLogModel.create({
          overallStatus: snapshot.overallStatus,
          metrics: snapshot.metrics,
          recentErrors: snapshot.recentErrors.slice(0, 10),
          timestamp: new Date(),
        }).catch(() => {})
      } else {
        healthStore.snapshots.unshift({
          timestamp: snapshot.timestamp,
          overallStatus: snapshot.overallStatus,
          metrics: snapshot.metrics,
        })
        if (healthStore.snapshots.length > 40) healthStore.snapshots.length = 40
      }
    }

    const historySnapshots = isDbConnected()
      ? await SystemHealthLogModel.find().sort({ timestamp: -1 }).limit(20).lean()
      : healthStore.snapshots.slice(0, 20)

    return {
      ...snapshot,
      historySnapshots,
    }
  },
}
