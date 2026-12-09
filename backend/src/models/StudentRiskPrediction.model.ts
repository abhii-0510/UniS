import mongoose, { Schema, Document } from 'mongoose'

export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'

export interface IStudentRiskPrediction extends Document {
  studentId: mongoose.Types.ObjectId | string
  subjectId?: mongoose.Types.ObjectId | string | null
  semesterId?: mongoose.Types.ObjectId | string | null
  currentAttendance: number
  predictedAttendance: number
  riskScore: number
  riskLevel: RiskLevel
  contributingFactors: string[]
  recommendedActions: string[]
  predictionMethod: string
  modelVersion: string
  confidence: string
  generatedAt: Date
}

const StudentRiskPredictionSchema = new Schema<IStudentRiskPrediction>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', default: null },
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', default: null },
    currentAttendance: { type: Number, required: true },
    predictedAttendance: { type: Number, required: true },
    riskScore: { type: Number, required: true, min: 0, max: 100 },
    riskLevel: {
      type: String,
      enum: ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'],
      required: true,
    },
    contributingFactors: [{ type: String }],
    recommendedActions: [{ type: String }],
    predictionMethod: { type: String, required: true, default: 'deterministic-rule-baseline' },
    modelVersion: { type: String, required: true, default: 'baseline-rule-v1.0' },
    confidence: { type: String, required: true, default: 'medium' },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)

StudentRiskPredictionSchema.index({ studentId: 1, generatedAt: -1 })
StudentRiskPredictionSchema.index({ riskLevel: 1, riskScore: -1, generatedAt: -1 })
StudentRiskPredictionSchema.index({ semesterId: 1, subjectId: 1 })

export const StudentRiskPredictionModel =
  mongoose.models.StudentRiskPrediction ||
  mongoose.model<IStudentRiskPrediction>('StudentRiskPrediction', StudentRiskPredictionSchema)
