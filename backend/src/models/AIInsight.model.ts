import mongoose, { Schema, Document } from 'mongoose'

export type AIInsightSeverity = 'info' | 'positive' | 'warning' | 'high' | 'critical'

export interface IAIInsight extends Document {
  title: string
  description: string
  category: string
  severity: AIInsightSeverity
  relatedEntity: {
    type: string
    id: string
    name: string
  }
  supportingMetrics: Record<string, any>
  recommendation: string
  generatedAt: Date
}

const AIInsightSchema = new Schema<IAIInsight>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, required: true, trim: true },
    severity: {
      type: String,
      enum: ['info', 'positive', 'warning', 'high', 'critical'],
      default: 'info',
    },
    relatedEntity: {
      type: { type: String, default: 'university' },
      id: { type: String, default: '' },
      name: { type: String, default: '' },
    },
    supportingMetrics: { type: Schema.Types.Mixed, default: {} },
    recommendation: { type: String, required: true },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)

AIInsightSchema.index({ category: 1, severity: 1, generatedAt: -1 })

export const AIInsightModel =
  mongoose.models.AIInsight || mongoose.model<IAIInsight>('AIInsight', AIInsightSchema)
