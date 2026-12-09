import mongoose, { Schema, Document } from 'mongoose'

export interface IAttendanceForecast extends Document {
  studentId: mongoose.Types.ObjectId | string
  subjectId?: mongoose.Types.ObjectId | string | null
  currentAttendance: number
  remainingClasses: number
  bestCase: number
  expectedCase: number
  worstCase: number
  assumptions: string[]
  generatedAt: Date
}

const AttendanceForecastSchema = new Schema<IAttendanceForecast>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', default: null },
    currentAttendance: { type: Number, required: true },
    remainingClasses: { type: Number, required: true },
    bestCase: { type: Number, required: true },
    expectedCase: { type: Number, required: true },
    worstCase: { type: Number, required: true },
    assumptions: [{ type: String }],
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)

AttendanceForecastSchema.index({ studentId: 1, subjectId: 1, generatedAt: -1 })

export const AttendanceForecastModel =
  mongoose.models.AttendanceForecast ||
  mongoose.model<IAttendanceForecast>('AttendanceForecast', AttendanceForecastSchema)
