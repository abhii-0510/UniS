import mongoose, { Schema, Document } from 'mongoose'

export type DeliveryChannel = 'in_app' | 'email' | 'push' | 'sms'
export type DeliveryStatus = 'pending' | 'sent' | 'delivered' | 'failed' | 'retried'

export interface INotificationDelivery extends Document {
  notificationId: mongoose.Types.ObjectId | string
  recipientId: mongoose.Types.ObjectId | string
  channel: DeliveryChannel
  status: DeliveryStatus
  providerReference?: string | null
  attempts: number
  lastAttemptAt: Date
  errorMessage?: string | null
  createdAt: Date
}

const NotificationDeliverySchema = new Schema<INotificationDelivery>(
  {
    notificationId: { type: Schema.Types.ObjectId, ref: 'Notification', required: true },
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    channel: {
      type: String,
      enum: ['in_app', 'email', 'push', 'sms'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'sent', 'delivered', 'failed', 'retried'],
      default: 'pending',
    },
    providerReference: { type: String, default: null },
    attempts: { type: Number, default: 1 },
    lastAttemptAt: { type: Date, default: Date.now },
    errorMessage: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

NotificationDeliverySchema.index({ notificationId: 1, channel: 1 })
NotificationDeliverySchema.index({ status: 1, lastAttemptAt: -1 })
NotificationDeliverySchema.index({ channel: 1, status: 1 })

export const NotificationDeliveryModel =
  mongoose.models.NotificationDelivery ||
  mongoose.model<INotificationDelivery>('NotificationDelivery', NotificationDeliverySchema)
