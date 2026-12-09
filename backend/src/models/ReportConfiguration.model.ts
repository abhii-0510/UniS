import mongoose, { Schema, Document } from 'mongoose'

export type ReportConfigScope = 'student' | 'faculty' | 'department' | 'program' | 'university' | 'report_card'
export type ReportScheduleFrequency = 'none' | 'daily' | 'weekly' | 'monthly'

export interface IReportConfiguration extends Document {
  name: string
  ownerId: string
  ownerRole: string
  reportScope: ReportConfigScope
  filters: Record<string, any>
  defaultFormat: 'pdf' | 'xlsx' | 'csv' | 'html'
  isShared: boolean
  scheduleFrequency: ReportScheduleFrequency
  lastRunAt?: Date | null
  createdAt: Date
  updatedAt: Date
}

const ReportConfigurationSchema = new Schema<IReportConfiguration>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    ownerId: { type: String, required: true, index: true },
    ownerRole: { type: String, required: true },
    reportScope: {
      type: String,
      enum: ['student', 'faculty', 'department', 'program', 'university', 'report_card'],
      default: 'university',
    },
    filters: { type: Schema.Types.Mixed, default: {} },
    defaultFormat: { type: String, enum: ['pdf', 'xlsx', 'csv', 'html'], default: 'pdf' },
    isShared: { type: Boolean, default: false },
    scheduleFrequency: {
      type: String,
      enum: ['none', 'daily', 'weekly', 'monthly'],
      default: 'none',
    },
    lastRunAt: { type: Date, default: null },
  },
  { timestamps: true }
)

ReportConfigurationSchema.index({ ownerId: 1, createdAt: -1 })
ReportConfigurationSchema.index({ scheduleFrequency: 1, lastRunAt: 1 })

export const ReportConfigurationModel =
  mongoose.models.ReportConfiguration ||
  mongoose.model<IReportConfiguration>('ReportConfiguration', ReportConfigurationSchema)
