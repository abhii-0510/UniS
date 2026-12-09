import mongoose, { Schema, Document } from 'mongoose'

export interface IAttendanceAnalytics extends Document {
  academicYearId?: mongoose.Types.ObjectId | string | null
  semesterId?: mongoose.Types.ObjectId | string | null
  departmentId?: mongoose.Types.ObjectId | string | null
  programId?: mongoose.Types.ObjectId | string | null
  subjectId?: mongoose.Types.ObjectId | string | null
  totalStudents: number
  averageAttendance: number
  riskDistribution: {
    low: number
    moderate: number
    high: number
    critical: number
  }
  generatedAt: Date
}

const AttendanceAnalyticsSchema = new Schema<IAttendanceAnalytics>(
  {
    academicYearId: { type: Schema.Types.Mixed, default: null },
    semesterId: { type: Schema.Types.Mixed, default: null },
    departmentId: { type: Schema.Types.Mixed, default: null },
    programId: { type: Schema.Types.Mixed, default: null },
    subjectId: { type: Schema.Types.Mixed, default: null },
    totalStudents: { type: Number, required: true, default: 0 },
    averageAttendance: { type: Number, required: true, default: 0 },
    riskDistribution: {
      low: { type: Number, default: 0 },
      moderate: { type: Number, default: 0 },
      high: { type: Number, default: 0 },
      critical: { type: Number, default: 0 },
    },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)

AttendanceAnalyticsSchema.index({ academicYearId: 1, semesterId: 1, departmentId: 1, generatedAt: -1 })
AttendanceAnalyticsSchema.index({ generatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 })

export const AttendanceAnalyticsModel =
  mongoose.models.AttendanceAnalytics ||
  mongoose.model<IAttendanceAnalytics>('AttendanceAnalytics', AttendanceAnalyticsSchema)
