import mongoose, { Schema, Document } from 'mongoose'

export interface IAcademicYear extends Document {
  name: string // e.g. "2024-25"
  startDate: Date
  endDate: Date
  isActive: boolean
  status: 'upcoming' | 'active' | 'completed'
  createdAt: Date
  updatedAt: Date
}

const AcademicYearSchema = new Schema<IAcademicYear>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isActive: { type: Boolean, default: false },
    status: { type: String, enum: ['upcoming', 'active', 'completed'], default: 'upcoming' },
  },
  { timestamps: true }
)

export const AcademicYearModel =
  mongoose.models.AcademicYear || mongoose.model<IAcademicYear>('AcademicYear', AcademicYearSchema)
