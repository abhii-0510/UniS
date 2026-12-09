import mongoose, { Schema, Document } from 'mongoose'

export type BackgroundJobType =
  | 'scheduled_reports'
  | 'scheduled_notifications'
  | 'attendance_summary_sync'
  | 'expired_notification_cleanup'
  | 'analytics_aggregation'
  | 'data_consistency_check'
  | 'scheduled_backup'

export type BackgroundJobState = 'idle' | 'running' | 'completed' | 'failed'

export interface IBackgroundJob extends Document {
  jobKey: BackgroundJobType
  jobName: string
  description: string
  scheduleLabel: string
  intervalMs: number
  enabled: boolean
  status: BackgroundJobState
  isLocked: boolean
  lockedAt?: Date | null
  attempts: number
  maxRetries: number
  lastRunAt?: Date | null
  nextRunAt?: Date | null
  lastDurationMs?: number | null
  lastResultSummary?: string | null
  lastError?: string | null
  history: Array<{
    runAt: string
    status: 'completed' | 'failed'
    durationMs: number
    summary?: string
    error?: string
  }>
  updatedAt: Date
}

const BackgroundJobSchema = new Schema<IBackgroundJob>(
  {
    jobKey: {
      type: String,
      required: true,
      unique: true,
      enum: [
        'scheduled_reports',
        'scheduled_notifications',
        'attendance_summary_sync',
        'expired_notification_cleanup',
        'analytics_aggregation',
        'data_consistency_check',
        'scheduled_backup',
      ],
    },
    jobName: { type: String, required: true },
    description: { type: String, default: '' },
    scheduleLabel: { type: String, default: 'Periodic' },
    intervalMs: { type: Number, default: 60000 },
    enabled: { type: Boolean, default: true },
    status: { type: String, enum: ['idle', 'running', 'completed', 'failed'], default: 'idle' },
    isLocked: { type: Boolean, default: false },
    lockedAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    maxRetries: { type: Number, default: 2 },
    lastRunAt: { type: Date, default: null },
    nextRunAt: { type: Date, default: null },
    lastDurationMs: { type: Number, default: null },
    lastResultSummary: { type: String, default: null },
    lastError: { type: String, default: null },
    history: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
)

export const BackgroundJobModel =
  mongoose.models.BackgroundJob ||
  mongoose.model<IBackgroundJob>('BackgroundJob', BackgroundJobSchema)
