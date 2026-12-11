import mongoose, { Schema, Document } from 'mongoose'

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused' | 'pending' | 'rejected'
export type VerificationStatus = 'normal' | 'needs_review' | 'suspicious'

export interface ICorrectionEntry {
  facultyId: mongoose.Types.ObjectId
  oldStatus: AttendanceStatus
  newStatus: AttendanceStatus
  reason: string
  correctedAt: Date
}

export interface IAttendanceRecord extends Document {
  studentId: mongoose.Types.ObjectId
  sessionId: mongoose.Types.ObjectId
  subjectId: mongoose.Types.ObjectId
  facultyId: mongoose.Types.ObjectId
  status: AttendanceStatus
  markedAt: Date
  location?: {
    lat: number
    lng: number
    timestamp?: Date
  } | null
  distanceFromClassroom?: number | null
  gpsAccuracy?: number | null
  qrVerification: {
    verified: boolean
    viaPrompt?: boolean
    tokenHash?: string
    verifiedAt?: Date
  }
  faceVerification?: {
    verified: boolean
    confidenceScore?: number | null
    method?: string
    verifiedAt?: Date | null
  }
  verificationStatus: VerificationStatus
  riskScore: number
  riskFlags: string[]
  deviceFingerprint?: string
  correctionHistory: ICorrectionEntry[]
  createdAt: Date
  updatedAt: Date
}

const AttendanceRecordSchema = new Schema<IAttendanceRecord>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: 'AttendanceSession', required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    facultyId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['present', 'late', 'absent', 'excused', 'pending', 'rejected'],
      required: true,
    },
    markedAt: { type: Date, default: Date.now },
    location: {
      lat: { type: Number },
      lng: { type: Number },
      timestamp: { type: Date },
    },
    distanceFromClassroom: { type: Number, default: null },
    gpsAccuracy: { type: Number, default: null },
    qrVerification: {
      verified: { type: Boolean, default: false },
      viaPrompt: { type: Boolean, default: false },
      tokenHash: { type: String, default: '' },
      verifiedAt: { type: Date },
    },
    faceVerification: {
      verified: { type: Boolean, default: false },
      confidenceScore: { type: Number, default: null },
      method: { type: String, default: '' },
      verifiedAt: { type: Date, default: null },
    },
    verificationStatus: {
      type: String,
      enum: ['normal', 'needs_review', 'suspicious'],
      default: 'normal',
    },
    riskScore: { type: Number, default: 0 },
    riskFlags: [{ type: String }],
    deviceFingerprint: { type: String, default: '' },
    correctionHistory: [
      {
        facultyId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        oldStatus: { type: String, required: true },
        newStatus: { type: String, required: true },
        reason: { type: String, required: true },
        correctedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
)

// Enforce duplicate attendance prevention at database level
AttendanceRecordSchema.index({ studentId: 1, sessionId: 1 }, { unique: true })
AttendanceRecordSchema.index({ sessionId: 1, status: 1 })
AttendanceRecordSchema.index({ studentId: 1, subjectId: 1 })
AttendanceRecordSchema.index({ studentId: 1, markedAt: -1 })

export const AttendanceRecordModel =
  mongoose.models.AttendanceRecord ||
  mongoose.model<IAttendanceRecord>('AttendanceRecord', AttendanceRecordSchema)
