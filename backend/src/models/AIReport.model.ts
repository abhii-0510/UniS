import mongoose, { Schema, Document } from 'mongoose'

export type AIReportType =
  | 'university'
  | 'department'
  | 'program'
  | 'subject'
  | 'student_risk'
  | 'faculty_overview'
  | 'monthly'
  | 'semester_prediction'

export interface IAIReport extends Document {
  generatedBy: mongoose.Types.ObjectId | string
  reportType: AIReportType
  title: string
  filters: Record<string, any>
  format: 'json' | 'csv' | 'xlsx' | 'pdf'
  fileReference: string
  payload?: any
  dataSnapshotDate: Date
  generatedAt: Date
}

const AIReportSchema = new Schema<IAIReport>(
  {
    generatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reportType: {
      type: String,
      enum: [
        'university',
        'department',
        'program',
        'subject',
        'student_risk',
        'faculty_overview',
        'monthly',
        'semester_prediction',
      ],
      required: true,
    },
    title: { type: String, required: true },
    filters: { type: Schema.Types.Mixed, default: {} },
    format: { type: String, enum: ['json', 'csv', 'xlsx', 'pdf'], default: 'pdf' },
    fileReference: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: null },
    dataSnapshotDate: { type: Date, default: Date.now },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)

AIReportSchema.index({ generatedBy: 1, generatedAt: -1 })
AIReportSchema.index({ reportType: 1, generatedAt: -1 })

export const AIReportModel =
  mongoose.models.AIReport || mongoose.model<IAIReport>('AIReport', AIReportSchema)
