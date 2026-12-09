import mongoose, { Schema, Document } from 'mongoose'

export type AnnouncementTargetType =
  | 'university'
  | 'department'
  | 'program'
  | 'semester'
  | 'class'
  | 'subject'
  | 'role'

export type AnnouncementStatus = 'draft' | 'scheduled' | 'published' | 'cancelled'

export interface IAnnouncement extends Document {
  title: string
  content: string
  createdBy: mongoose.Types.ObjectId | string
  targetType: AnnouncementTargetType
  targetIds: string[]
  targetSection?: string | null
  priority: 'low' | 'normal' | 'high' | 'urgent'
  category: string
  pinned: boolean
  attachments: Array<{
    name: string
    url: string
    mimeType?: string
  }>
  publishAt: Date
  expiresAt?: Date | null
  status: AnnouncementStatus
  acknowledgedBy: Array<{
    userId: string
    readAt: Date
  }>
  createdAt: Date
  updatedAt: Date
}

const AnnouncementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, maxlength: 8000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetType: {
      type: String,
      enum: ['university', 'department', 'program', 'semester', 'class', 'subject', 'role'],
      required: true,
    },
    targetIds: [{ type: String }],
    targetSection: { type: String, default: null },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
    },
    category: { type: String, default: 'university_announcement' },
    pinned: { type: Boolean, default: false },
    attachments: [
      {
        name: { type: String, required: true },
        url: { type: String, required: true },
        mimeType: { type: String, default: 'application/octet-stream' },
      },
    ],
    publishAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'published', 'cancelled'],
      default: 'published',
    },
    acknowledgedBy: [
      {
        userId: { type: String, required: true },
        readAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
)

AnnouncementSchema.index({ status: 1, publishAt: -1 })
AnnouncementSchema.index({ targetType: 1, targetIds: 1 })
AnnouncementSchema.index({ pinned: -1, publishAt: -1 })

export const AnnouncementModel =
  mongoose.models.Announcement ||
  mongoose.model<IAnnouncement>('Announcement', AnnouncementSchema)
