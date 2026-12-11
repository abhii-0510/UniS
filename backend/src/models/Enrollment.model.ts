import mongoose, { Schema, Document } from 'mongoose'

export interface ITransferRecord {
  fromSection: string
  toSection: string
  reason?: string
  transferredAt: Date
}

export interface IEnrollment extends Document {
  student: mongoose.Types.ObjectId
  program: mongoose.Types.ObjectId
  academicYear: mongoose.Types.ObjectId
  semester: mongoose.Types.ObjectId
  section: string
  enrollmentDate: Date
  status: 'active' | 'inactive' | 'transferred' | 'completed'
  transferHistory: ITransferRecord[]
  createdAt: Date
  updatedAt: Date
}

const EnrollmentSchema = new Schema<IEnrollment>(
  {
    student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    program: { type: Schema.Types.ObjectId, ref: 'Program', required: true },
    academicYear: { type: Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
    semester: { type: Schema.Types.ObjectId, ref: 'Semester', required: true },
    section: { type: String, required: true, uppercase: true, trim: true },
    enrollmentDate: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['active', 'inactive', 'transferred', 'completed'],
      default: 'active',
    },
    transferHistory: [
      {
        fromSection: { type: String, required: true },
        toSection: { type: String, required: true },
        reason: { type: String, default: '' },
        transferredAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
)

EnrollmentSchema.index({ student: 1, program: 1, semester: 1 }, { unique: true })
EnrollmentSchema.index({ student: 1, status: 1 })
EnrollmentSchema.index({ program: 1, semester: 1, section: 1, status: 1 })

export const EnrollmentModel =
  mongoose.models.Enrollment || mongoose.model<IEnrollment>('Enrollment', EnrollmentSchema)
