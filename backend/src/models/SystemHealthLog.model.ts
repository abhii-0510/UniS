import mongoose, { Schema, Document } from 'mongoose'

export type ServiceHealthState = 'healthy' | 'degraded' | 'down'

export interface ISystemHealthLog extends Document {
  overallStatus: ServiceHealthState
  metrics: {
    uptimeSeconds: number
    dbConnected: boolean
    memoryRssMb: number
    heapUsedMb: number
    socketConnections: number
    apiRequestsTotal: number
    apiErrorCount: number
    avgResponseTimeMs: number
    deliveryFailedCount: number
    activeJobsCount: number
    failedJobsCount: number
    backupStorageBytes: number
  }
  recentErrors: Array<{
    timestamp: string
    method?: string
    path?: string
    statusCode?: number
    message: string
  }>
  timestamp: Date
}

const SystemHealthLogSchema = new Schema<ISystemHealthLog>(
  {
    overallStatus: { type: String, enum: ['healthy', 'degraded', 'down'], default: 'healthy' },
    metrics: { type: Schema.Types.Mixed, required: true },
    recentErrors: { type: Schema.Types.Mixed, default: [] },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
)

SystemHealthLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 })

export const SystemHealthLogModel =
  mongoose.models.SystemHealthLog ||
  mongoose.model<ISystemHealthLog>('SystemHealthLog', SystemHealthLogSchema)
