import mongoose, { Schema, Document } from 'mongoose'

export type AuditOutcome = 'success' | 'failure' | 'denied'

export interface IAuditLog extends Document {
  actorId: string
  actorRole: string
  actorName: string
  action: string
  targetEntity: string
  targetId?: string | null
  ipAddress?: string | null
  beforeValue?: any
  afterValue?: any
  outcome: AuditOutcome
  reason?: string
  metadata?: any
  timestamp: Date
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: String, required: true, index: true },
    actorRole: { type: String, required: true, index: true },
    actorName: { type: String, default: 'System' },
    action: { type: String, required: true, uppercase: true, trim: true, index: true },
    targetEntity: { type: String, required: true, trim: true, index: true },
    targetId: { type: String, default: null },
    ipAddress: { type: String, default: null },
    beforeValue: { type: Schema.Types.Mixed, default: null },
    afterValue: { type: Schema.Types.Mixed, default: null },
    outcome: { type: String, enum: ['success', 'failure', 'denied'], default: 'success', index: true },
    reason: { type: String, default: '' },
    metadata: { type: Schema.Types.Mixed, default: null },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
)

AuditLogSchema.index({ timestamp: -1, action: 1 })
AuditLogSchema.index({ actorRole: 1, timestamp: -1 })
AuditLogSchema.index({ targetEntity: 1, targetId: 1, timestamp: -1 })

export const AuditLogModel =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', AuditLogSchema)
