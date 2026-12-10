import mongoose, { Schema, Document } from 'mongoose'

export type SessionStatus = 'scheduled' | 'active' | 'paused' | 'completed' | 'cancelled'

export interface IAttendanceSession extends Document {
  sessionCode: string
  subjectId: mongoose.Types.ObjectId
  facultyId: mongoose.Types.ObjectId
  classroomId: mongoose.Types.ObjectId
  programId: mongoose.Types.ObjectId
  semesterId: mongoose.Types.ObjectId
  section: string
  timetableEntryId?: mongoose.Types.ObjectId | null
  startTime: Date
  endTime: Date
  lateWindowEnd: Date
  status: SessionStatus
  geofenceEnabled: boolean
  qrEnabled: boolean
  faceVerificationEnabled: boolean
  quickPromptEnabled: boolean
  geofenceRadius: number
  sessionLatitude?: number | null
  sessionLongitude?: number | null
  qrRotationInterval: number // seconds
  maxGpsAccuracyMeters: number
  maxLocationAgeMs: number
  startedAt?: Date | null
  endedAt?: Date | null
  createdAt: Date
  updatedAt: Date
}

const AttendanceSessionSchema = new Schema<IAttendanceSession>(
  {
    sessionCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    facultyId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true },
    programId: { type: Schema.Types.ObjectId, ref: 'Program', required: true },
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true },
    section: { type: String, required: true, uppercase: true, trim: true },
    timetableEntryId: { type: Schema.Types.ObjectId, ref: 'TimetableEntry', default: null },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    lateWindowEnd: { type: Date, required: true },
    status: {
      type: String,
      enum: ['scheduled', 'active', 'paused', 'completed', 'cancelled'],
      default: 'scheduled',
    },
    geofenceEnabled: { type: Boolean, default: true },
    qrEnabled: { type: Boolean, default: true },
    faceVerificationEnabled: { type: Boolean, default: false },
    quickPromptEnabled: { type: Boolean, default: false },
    geofenceRadius: { type: Number, default: 40, min: 5, max: 40 },
    sessionLatitude: { type: Number, default: null },
    sessionLongitude: { type: Number, default: null },
    qrRotationInterval: { type: Number, default: 30, min: 10, max: 300 },
    maxGpsAccuracyMeters: { type: Number, default: 100, min: 5, max: 5000 },
    maxLocationAgeMs: { type: Number, default: 120000, min: 5000 },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true }
)

AttendanceSessionSchema.index({ facultyId: 1, status: 1 })
AttendanceSessionSchema.index({ classroomId: 1, status: 1 })
AttendanceSessionSchema.index({ programId: 1, semesterId: 1, section: 1, status: 1 })

export const AttendanceSessionModel =
  mongoose.models.AttendanceSession ||
  mongoose.model<IAttendanceSession>('AttendanceSession', AttendanceSessionSchema)
