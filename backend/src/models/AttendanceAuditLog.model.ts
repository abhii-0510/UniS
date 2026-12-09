import mongoose, { Schema, Document } from 'mongoose'

export interface IAttendanceAuditLog extends Document {
  actorId: mongoose.Types.ObjectId
  studentId?: mongoose.Types.ObjectId | null
  sessionId?: mongoose.Types.ObjectId | null
  action: string
  oldValue?: any
  newValue?: any
  reason: string
  metadata?: any
  timestamp: Date
}

const AttendanceAuditLogSchema = new Schema<IAttendanceAuditLog>({
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  sessionId: { type: Schema.Types.ObjectId, ref: 'AttendanceSession', default: null },
  action: { type: String, required: true, uppercase: true, trim: true },
  oldValue: { type: Schema.Types.Mixed, default: null },
  newValue: { type: Schema.Types.Mixed, default: null },
  reason: { type: String, default: '' },
  metadata: { type: Schema.Types.Mixed, default: null },
  timestamp: { type: Date, default: Date.now },
})

AttendanceAuditLogSchema.index({ sessionId: 1, timestamp: -1 })
AttendanceAuditLogSchema.index({ actorId: 1, timestamp: -1 })
AttendanceAuditLogSchema.index({ studentId: 1, timestamp: -1 })

export const AttendanceAuditLogModel =
  mongoose.models.AttendanceAuditLog ||
  mongoose.model<IAttendanceAuditLog>('AttendanceAuditLog', AttendanceAuditLogSchema)
