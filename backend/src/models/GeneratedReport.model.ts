import mongoose, { Schema, Document } from 'mongoose'

export type GeneratedReportScope =
  | 'student'
  | 'faculty'
  | 'department'
  | 'program'
  | 'university'
  | 'report_card'
  | 'custom'

export type ReportExportFormat = 'pdf' | 'xlsx' | 'csv' | 'html' | 'json'

export interface IGeneratedReport extends Document {
  reportCode: string
  generatedBy: string
  generatedByRole: string
  scope: GeneratedReportScope
  title: string
  format: ReportExportFormat
  filters: Record<string, any>
  summaryStats: Record<string, any>
  payload: any
  rowCount: number
  generatedAt: Date
  expiresAt?: Date | null
}

const GeneratedReportSchema = new Schema<IGeneratedReport>(
  {
    reportCode: { type: String, required: true, unique: true, index: true },
    generatedBy: { type: String, required: true, index: true },
    generatedByRole: { type: String, required: true },
    scope: {
      type: String,
      enum: ['student', 'faculty', 'department', 'program', 'university', 'report_card', 'custom'],
      default: 'university',
    },
    title: { type: String, required: true, trim: true, maxlength: 220 },
    format: { type: String, enum: ['pdf', 'xlsx', 'csv', 'html', 'json'], default: 'pdf' },
    filters: { type: Schema.Types.Mixed, default: {} },
    summaryStats: { type: Schema.Types.Mixed, default: {} },
    payload: { type: Schema.Types.Mixed, required: true },
    rowCount: { type: Number, default: 0 },
    generatedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

GeneratedReportSchema.index({ generatedBy: 1, generatedAt: -1 })
GeneratedReportSchema.index({ scope: 1, generatedAt: -1 })
GeneratedReportSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { expiresAt: { $type: 'date' } } }
)

export const GeneratedReportModel =
  mongoose.models.GeneratedReport ||
  mongoose.model<IGeneratedReport>('GeneratedReport', GeneratedReportSchema)
