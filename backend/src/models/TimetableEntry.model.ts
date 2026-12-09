import mongoose, { Schema, Document } from 'mongoose'

export type Weekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'

export interface ITimetableEntry extends Document {
  academicYear: mongoose.Types.ObjectId
  program: mongoose.Types.ObjectId
  semester: mongoose.Types.ObjectId
  section: string
  subject: mongoose.Types.ObjectId
  faculty: mongoose.Types.ObjectId
  classroom: mongoose.Types.ObjectId
  weekday: Weekday
  startTime: string // "09:00"
  endTime: string   // "10:00"
  status: 'active' | 'cancelled'
  createdAt: Date
  updatedAt: Date
}

const TimetableEntrySchema = new Schema<ITimetableEntry>(
  {
    academicYear: { type: Schema.Types.ObjectId, ref: 'AcademicYear', required: true },
    program: { type: Schema.Types.ObjectId, ref: 'Program', required: true },
    semester: { type: Schema.Types.ObjectId, ref: 'Semester', required: true },
    section: { type: String, required: true, uppercase: true, trim: true },
    subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    faculty: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    classroom: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true },
    weekday: {
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      required: true,
    },
    startTime: { type: String, required: true }, // "HH:MM" 24h format
    endTime: { type: String, required: true },
    status: { type: String, enum: ['active', 'cancelled'], default: 'active' },
  },
  { timestamps: true }
)

TimetableEntrySchema.index({ faculty: 1, weekday: 1, status: 1 })
TimetableEntrySchema.index({ classroom: 1, weekday: 1, status: 1 })
TimetableEntrySchema.index({ program: 1, semester: 1, section: 1, status: 1 })

export const TimetableEntryModel =
  mongoose.models.TimetableEntry ||
  mongoose.model<ITimetableEntry>('TimetableEntry', TimetableEntrySchema)
