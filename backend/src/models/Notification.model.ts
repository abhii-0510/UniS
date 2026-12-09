import mongoose, { Schema, Document } from 'mongoose'

export type NotificationCategory =
  | 'attendance_marked'
  | 'attendance_failed'
  | 'correction_requested'
  | 'correction_resolved'
  | 'low_attendance_warning'
  | 'shortage_prediction'
  | 'class_starting_soon'
  | 'class_cancelled_rescheduled'
  | 'timetable_changed'
  | 'academic_reminder'
  | 'university_announcement'
  | 'examination_notice'
  | 'admin_update'
  | 'system_security_alert'

export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface INotification extends Document {
  recipientId: mongoose.Types.ObjectId | string
  title: string
  message: string
  category: NotificationCategory
  priority: NotificationPriority
  relatedEntity?: {
    type: string
    id: string
    name?: string
  } | null
  actionUrl?: string | null
  dedupeKey?: string | null
  isMandatory?: boolean
  readAt?: Date | null
  archivedAt?: Date | null
  expiresAt?: Date | null
  createdAt: Date
}

const NotificationSchema = new Schema<INotification>(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    category: {
      type: String,
      enum: [
        'attendance_marked',
        'attendance_failed',
        'correction_requested',
        'correction_resolved',
        'low_attendance_warning',
        'shortage_prediction',
        'class_starting_soon',
        'class_cancelled_rescheduled',
        'timetable_changed',
        'academic_reminder',
        'university_announcement',
        'examination_notice',
        'admin_update',
        'system_security_alert',
      ],
      required: true,
    },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
    },
    relatedEntity: {
      type: {
        type: String,
      },
      id: { type: String },
      name: { type: String },
    },
    actionUrl: { type: String, default: null },
    dedupeKey: { type: String, default: null },
    isMandatory: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

NotificationSchema.index({ recipientId: 1, archivedAt: 1, createdAt: -1 })
NotificationSchema.index({ recipientId: 1, readAt: 1 })
NotificationSchema.index({ recipientId: 1, dedupeKey: 1 }, { sparse: true })
NotificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { expiresAt: { $type: 'date' } } })

export const NotificationModel =
  mongoose.models.Notification ||
  mongoose.model<INotification>('Notification', NotificationSchema)
