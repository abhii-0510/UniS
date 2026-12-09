import mongoose, { Schema, Document } from 'mongoose'

export type GuardianLinkStatus = 'pending_consent' | 'pending_admin' | 'active' | 'revoked'
export type StudentConsentState = 'pending' | 'granted' | 'revoked'

export interface IGuardianStudentLink extends Document {
  guardianUserId: string
  guardianId: string
  studentId: string
  relationship: string
  studentConsent: StudentConsentState
  studentConsentAt?: Date | null
  adminAuthorized: boolean
  authorizedBy?: string | null
  authorizedAt?: Date | null
  status: GuardianLinkStatus
  revokedAt?: Date | null
  revokedBy?: string | null
  revokeReason?: string | null
  lastAccessedAt?: Date | null
  accessCount: number
  createdAt: Date
  updatedAt: Date
}

const GuardianStudentLinkSchema = new Schema<IGuardianStudentLink>(
  {
    guardianUserId: { type: String, required: true, index: true },
    guardianId: { type: String, required: true },
    studentId: { type: String, required: true, index: true },
    relationship: { type: String, default: 'Parent / Guardian' },
    studentConsent: { type: String, enum: ['pending', 'granted', 'revoked'], default: 'pending' },
    studentConsentAt: { type: Date, default: null },
    adminAuthorized: { type: Boolean, default: false },
    authorizedBy: { type: String, default: null },
    authorizedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['pending_consent', 'pending_admin', 'active', 'revoked'],
      default: 'pending_consent',
    },
    revokedAt: { type: Date, default: null },
    revokedBy: { type: String, default: null },
    revokeReason: { type: String, default: null },
    lastAccessedAt: { type: Date, default: null },
    accessCount: { type: Number, default: 0 },
  },
  { timestamps: true }
)

GuardianStudentLinkSchema.index({ guardianUserId: 1, studentId: 1 }, { unique: true })
GuardianStudentLinkSchema.index({ studentId: 1, status: 1 })

export const GuardianStudentLinkModel =
  mongoose.models.GuardianStudentLink ||
  mongoose.model<IGuardianStudentLink>('GuardianStudentLink', GuardianStudentLinkSchema)
