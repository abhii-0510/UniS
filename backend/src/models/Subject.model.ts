import mongoose, { Schema, Document } from 'mongoose'

export type SubjectType = 'Theory' | 'Practical' | 'Laboratory' | 'Elective' | 'Project'

export interface ISubject extends Document {
  name: string
  code: string
  department: mongoose.Types.ObjectId
  program: mongoose.Types.ObjectId
  semester: mongoose.Types.ObjectId
  credits: number
  subjectType: SubjectType
  weeklyLectureHours: number
  practicalHours: number
  assignedFaculty?: mongoose.Types.ObjectId
  status: 'active' | 'inactive'
  createdAt: Date
  updatedAt: Date
}

const SubjectSchema = new Schema<ISubject>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    program: { type: Schema.Types.ObjectId, ref: 'Program', required: true },
    semester: { type: Schema.Types.ObjectId, ref: 'Semester', required: true },
    credits: { type: Number, default: 3, min: 1, max: 6 },
    subjectType: {
      type: String,
      enum: ['Theory', 'Practical', 'Laboratory', 'Elective', 'Project'],
      default: 'Theory',
    },
    weeklyLectureHours: { type: Number, default: 3 },
    practicalHours: { type: Number, default: 0 },
    assignedFaculty: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
)

SubjectSchema.index({ assignedFaculty: 1, status: 1 })
SubjectSchema.index({ program: 1, semester: 1, status: 1 })

export const SubjectModel =
  mongoose.models.Subject || mongoose.model<ISubject>('Subject', SubjectSchema)
