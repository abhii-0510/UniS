import mongoose, { Schema, Document } from 'mongoose'

export type GuardianVerificationStatus = 'pending' | 'verified' | 'rejected'

export interface IGuardian extends Document {
  userId: string
  fullName: string
  email: string
  phone?: string
  relationship: string
  verificationStatus: GuardianVerificationStatus
  verifiedAt?: Date | null
  verifiedBy?: string | null
  createdAt: Date
  updatedAt: Date
}

const GuardianSchema = new Schema<IGuardian>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    relationship: { type: String, default: 'Parent / Guardian', trim: true },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: String, default: null },
  },
  { timestamps: true }
)

export const GuardianModel =
  mongoose.models.Guardian || mongoose.model<IGuardian>('Guardian', GuardianSchema)
