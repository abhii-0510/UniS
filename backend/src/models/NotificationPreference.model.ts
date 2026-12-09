import mongoose, { Schema, Document } from 'mongoose'

export type DigestFrequency = 'immediate' | 'daily' | 'weekly' | 'disabled_optional'

export interface IPushSubscriptionEntry {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
  userAgent?: string
  createdAt: Date
}

export interface INotificationPreference extends Document {
  userId: mongoose.Types.ObjectId | string
  categoryPreferences: {
    attendance: boolean
    academic: boolean
    timetable: boolean
    announcements: boolean
    aiReminders: boolean
    securityMandatory: boolean
  }
  channelPreferences: {
    inApp: boolean
    email: boolean
    push: boolean
    sms: boolean
  }
  quietHours: {
    enabled: boolean
    start: string // HH:MM
    end: string // HH:MM
  }
  digestFrequency: DigestFrequency
  pushSubscriptions: IPushSubscriptionEntry[]
  updatedAt: Date
}

const NotificationPreferenceSchema = new Schema<INotificationPreference>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    categoryPreferences: {
      attendance: { type: Boolean, default: true },
      academic: { type: Boolean, default: true },
      timetable: { type: Boolean, default: true },
      announcements: { type: Boolean, default: true },
      aiReminders: { type: Boolean, default: true },
      securityMandatory: { type: Boolean, default: true }, // Mandatory institutional security alerts
    },
    channelPreferences: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: false },
      push: { type: Boolean, default: false },
      sms: { type: Boolean, default: false },
    },
    quietHours: {
      enabled: { type: Boolean, default: false },
      start: { type: String, default: '22:00' },
      end: { type: String, default: '07:00' },
    },
    digestFrequency: {
      type: String,
      enum: ['immediate', 'daily', 'weekly', 'disabled_optional'],
      default: 'immediate',
    },
    pushSubscriptions: [
      {
        endpoint: { type: String, required: true },
        keys: {
          p256dh: { type: String, required: true },
          auth: { type: String, required: true },
        },
        userAgent: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: { createdAt: false, updatedAt: true } }
)

export const NotificationPreferenceModel =
  mongoose.models.NotificationPreference ||
  mongoose.model<INotificationPreference>('NotificationPreference', NotificationPreferenceSchema)
