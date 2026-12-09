import mongoose, { Schema, Document } from 'mongoose'

export interface ISemester extends Document {
  name: string // e.g. "Odd Semester 2024"
  semesterNumber: number // 1-8
  academicYear: mongoose.Types.ObjectId
  program: mongoose.Types.ObjectId
  startDate: Date
  endDate: Date
  status: 'upcoming' | 'active' | 'completed'
  createdAt: Date
  updatedAt: Date
}

const SemesterSchema = new Schema<ISemester>(
  {
    name: { type: String, required: true, trim: true },
    semesterNumber: { type: Number, required: true, min: 1, max: 12 },
    academicYear: { type: Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
    program: { type: Schema.Types.ObjectId, ref: 'Program', required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ['upcoming', 'active', 'completed'], default: 'upcoming' },
  },
  { timestamps: true }
)

export const SemesterModel =
  mongoose.models.Semester || mongoose.model<ISemester>('Semester', SemesterSchema)
