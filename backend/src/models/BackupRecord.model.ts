import mongoose, { Schema, Document } from 'mongoose'

export type BackupStatus = 'completed' | 'verified' | 'failed' | 'restored'
export type BackupScope = 'full' | 'academic' | 'attendance_audit'

export interface IBackupRecord extends Document {
  backupCode: string
  createdBy: string
  scope: BackupScope
  status: BackupStatus
  checksumSha256: string
  sizeBytes: number
  collectionCounts: Record<string, number>
  filePath?: string | null
  note?: string
  verifiedAt?: Date | null
  restoredAt?: Date | null
  restoredBy?: string | null
  createdAt: Date
}

const BackupRecordSchema = new Schema<IBackupRecord>(
  {
    backupCode: { type: String, required: true, unique: true, index: true },
    createdBy: { type: String, required: true },
    scope: { type: String, enum: ['full', 'academic', 'attendance_audit'], default: 'full' },
    status: { type: String, enum: ['completed', 'verified', 'failed', 'restored'], default: 'completed' },
    checksumSha256: { type: String, required: true },
    sizeBytes: { type: Number, default: 0 },
    collectionCounts: { type: Schema.Types.Mixed, default: {} },
    filePath: { type: String, default: null },
    note: { type: String, default: '' },
    verifiedAt: { type: Date, default: null },
    restoredAt: { type: Date, default: null },
    restoredBy: { type: String, default: null },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
)

export const BackupRecordModel =
  mongoose.models.BackupRecord ||
  mongoose.model<IBackupRecord>('BackupRecord', BackupRecordSchema)
