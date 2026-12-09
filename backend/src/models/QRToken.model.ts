import mongoose, { Schema, Document } from 'mongoose'

export type QRTokenStatus = 'active' | 'expired' | 'invalidated'

export interface IQRToken extends Document {
  sessionId: mongoose.Types.ObjectId
  tokenHash: string
  sequence: number
  expiresAt: Date
  consumedBy: mongoose.Types.ObjectId[]
  status: QRTokenStatus
  createdAt: Date
}

const QRTokenSchema = new Schema<IQRToken>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'AttendanceSession', required: true },
    tokenHash: { type: String, required: true, unique: true },
    sequence: { type: Number, default: 1 },
    expiresAt: { type: Date, required: true },
    consumedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    status: {
      type: String,
      enum: ['active', 'expired', 'invalidated'],
      default: 'active',
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

QRTokenSchema.index({ sessionId: 1, status: 1 })
QRTokenSchema.index({ expiresAt: 1 })

export const QRTokenModel =
  mongoose.models.QRToken || mongoose.model<IQRToken>('QRToken', QRTokenSchema)
