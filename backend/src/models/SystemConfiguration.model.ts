import mongoose, { Schema, Document } from 'mongoose'

export interface ISystemConfiguration extends Document {
  configKey: string
  universityName: string
  universityShortName: string
  brandTagline: string
  campusLocation: string
  defaultCampusLatitude: number
  defaultCampusLongitude: number
  logoUrl: string
  guardianPortalEnabled: boolean
  requireStudentConsentForGuardian: boolean
  requireAdminApprovalForGuardian: boolean
  auditRetentionDays: number
  backupRetentionCount: number
  academicArchivePolicy: 'preserve_readonly' | 'soft_archive'
  attendanceMinThreshold: number
  sessionTimeoutMinutes: number
  schedulerIntervals: {
    scheduledNotificationsSec: number
    scheduledReportsMin: number
    analyticsAggregationMin: number
    healthSnapshotMin: number
    expiredCleanupMin: number
  }
  updatedBy?: string | null
  updatedAt: Date
}

const SystemConfigurationSchema = new Schema<ISystemConfiguration>(
  {
    configKey: { type: String, required: true, unique: true, default: 'unis-system-config' },
    universityName: { type: String, default: 'Campus Portal', trim: true },
    universityShortName: { type: String, default: 'CAMPUS', trim: true },
    brandTagline: { type: String, default: 'Every Presence Verified. Every Campus Smarter.', trim: true },
    campusLocation: { type: String, default: 'Main Campus', trim: true },
    defaultCampusLatitude: { type: Number, default: 30.3860 },
    defaultCampusLongitude: { type: Number, default: 77.9410 },
    logoUrl: { type: String, default: '' },
    guardianPortalEnabled: { type: Boolean, default: true },
    requireStudentConsentForGuardian: { type: Boolean, default: true },
    requireAdminApprovalForGuardian: { type: Boolean, default: true },
    auditRetentionDays: { type: Number, default: 365, min: 30, max: 3650 },
    backupRetentionCount: { type: Number, default: 14, min: 3, max: 100 },
    academicArchivePolicy: {
      type: String,
      enum: ['preserve_readonly', 'soft_archive'],
      default: 'preserve_readonly',
    },
    attendanceMinThreshold: { type: Number, default: 75, min: 50, max: 95 },
    sessionTimeoutMinutes: { type: Number, default: 60, min: 15, max: 1440 },
    schedulerIntervals: {
      scheduledNotificationsSec: { type: Number, default: 30 },
      scheduledReportsMin: { type: Number, default: 15 },
      analyticsAggregationMin: { type: Number, default: 30 },
      healthSnapshotMin: { type: Number, default: 5 },
      expiredCleanupMin: { type: Number, default: 60 },
    },
    updatedBy: { type: String, default: null },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
)

export const SystemConfigurationModel =
  mongoose.models.SystemConfiguration ||
  mongoose.model<ISystemConfiguration>('SystemConfiguration', SystemConfigurationSchema)
