import { SystemConfigurationModel } from '../../models/SystemConfiguration.model'
import { isDbConnected } from '../../config/db'
import { auditService } from '../audit/audit.service'

export interface SystemConfigData {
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
  updatedBy: string | null
  updatedAt: Date
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfigData = {
  configKey: 'unis-system-config',
  universityName: process.env.UNIVERSITY_NAME || 'Campus Portal',
  universityShortName: process.env.UNIVERSITY_SHORT_NAME || 'CAMPUS',
  brandTagline: process.env.UNIVERSITY_TAGLINE || 'Every Presence Verified. Every Campus Smarter.',
  campusLocation: process.env.CAMPUS_LOCATION || 'Main Campus',
  defaultCampusLatitude: Number(process.env.CAMPUS_LAT) || 30.3860,
  defaultCampusLongitude: Number(process.env.CAMPUS_LNG) || 77.9410,
  logoUrl: '',
  guardianPortalEnabled: true,
  requireStudentConsentForGuardian: true,
  requireAdminApprovalForGuardian: true,
  auditRetentionDays: 365,
  backupRetentionCount: 14,
  academicArchivePolicy: 'preserve_readonly',
  attendanceMinThreshold: 75,
  sessionTimeoutMinutes: 60,
  schedulerIntervals: {
    scheduledNotificationsSec: 30,
    scheduledReportsMin: 15,
    analyticsAggregationMin: 30,
    healthSnapshotMin: 5,
    expiredCleanupMin: 60,
  },
  updatedBy: null,
  updatedAt: new Date(),
}

export const systemConfigStore = {
  config: { ...DEFAULT_SYSTEM_CONFIG, schedulerIntervals: { ...DEFAULT_SYSTEM_CONFIG.schedulerIntervals } },
}

export const systemConfigService = {
  async getConfig(): Promise<SystemConfigData> {
    if (isDbConnected()) {
      try {
        let doc = await SystemConfigurationModel.findOne({ configKey: 'unis-system-config' }).lean()
        if (!doc) {
          const created = await SystemConfigurationModel.create({ ...DEFAULT_SYSTEM_CONFIG })
          doc = created.toJSON()
        }
        // Normalize legacy app-name-as-campus placeholders so UniS stays strictly app name
        if (doc && (doc as any).universityName === 'UniS Campus University') {
          ;(doc as any).universityName = DEFAULT_SYSTEM_CONFIG.universityName
          if ((doc as any).universityShortName === 'UNIS') {
            ;(doc as any).universityShortName = DEFAULT_SYSTEM_CONFIG.universityShortName
          }
        }
        return doc as any
      } catch (_e) {
        // Fallback smoothly
      }
    }
    return {
      ...systemConfigStore.config,
      schedulerIntervals: { ...systemConfigStore.config.schedulerIntervals },
    }
  },

  async getPublicConfig() {
    const cfg = await this.getConfig()
    return {
      universityName: cfg.universityName,
      universityShortName: cfg.universityShortName,
      brandTagline: cfg.brandTagline,
      campusLocation: cfg.campusLocation || 'Main Campus',
      defaultCampusLatitude: Number(cfg.defaultCampusLatitude) || 30.3860,
      defaultCampusLongitude: Number(cfg.defaultCampusLongitude) || 77.9410,
      logoUrl: cfg.logoUrl,
      guardianPortalEnabled: cfg.guardianPortalEnabled,
      attendanceMinThreshold: cfg.attendanceMinThreshold,
      googleClientId: process.env.GOOGLE_CLIENT_ID || '',
      googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
    }
  },

  async updateConfig(
    updates: Partial<SystemConfigData>,
    actor: { userId: string; role: string; name?: string },
    ipAddress?: string | null
  ): Promise<SystemConfigData> {
    const prev = await this.getConfig()

    const sanitizeText = (v: any, max = 160) =>
      typeof v === 'string' ? v.replace(/<[^>]+>/g, '').trim().slice(0, max) : undefined

    const cleanUpdates: Partial<SystemConfigData> = {
      updatedBy: actor.userId,
      updatedAt: new Date(),
    }

    if (updates.universityName !== undefined) cleanUpdates.universityName = sanitizeText(updates.universityName, 160) || prev.universityName
    if (updates.universityShortName !== undefined) cleanUpdates.universityShortName = sanitizeText(updates.universityShortName, 20) || prev.universityShortName
    if (updates.brandTagline !== undefined) cleanUpdates.brandTagline = sanitizeText(updates.brandTagline, 200) || prev.brandTagline
    if (updates.campusLocation !== undefined) cleanUpdates.campusLocation = sanitizeText(updates.campusLocation, 160) || prev.campusLocation
    if (updates.defaultCampusLatitude !== undefined && !Number.isNaN(Number(updates.defaultCampusLatitude))) {
      cleanUpdates.defaultCampusLatitude = Number(updates.defaultCampusLatitude)
    }
    if (updates.defaultCampusLongitude !== undefined && !Number.isNaN(Number(updates.defaultCampusLongitude))) {
      cleanUpdates.defaultCampusLongitude = Number(updates.defaultCampusLongitude)
    }
    if (updates.logoUrl !== undefined) cleanUpdates.logoUrl = sanitizeText(updates.logoUrl, 400) || ''
    if (typeof updates.guardianPortalEnabled === 'boolean') cleanUpdates.guardianPortalEnabled = updates.guardianPortalEnabled
    if (typeof updates.requireStudentConsentForGuardian === 'boolean') {
      cleanUpdates.requireStudentConsentForGuardian = updates.requireStudentConsentForGuardian
    }
    if (typeof updates.requireAdminApprovalForGuardian === 'boolean') {
      cleanUpdates.requireAdminApprovalForGuardian = updates.requireAdminApprovalForGuardian
    }
    if (updates.auditRetentionDays !== undefined) {
      cleanUpdates.auditRetentionDays = Math.min(3650, Math.max(30, Number(updates.auditRetentionDays) || 365))
    }
    if (updates.backupRetentionCount !== undefined) {
      cleanUpdates.backupRetentionCount = Math.min(100, Math.max(3, Number(updates.backupRetentionCount) || 14))
    }
    if (updates.academicArchivePolicy === 'preserve_readonly' || updates.academicArchivePolicy === 'soft_archive') {
      cleanUpdates.academicArchivePolicy = updates.academicArchivePolicy
    }
    if (updates.attendanceMinThreshold !== undefined) {
      cleanUpdates.attendanceMinThreshold = Math.min(95, Math.max(50, Number(updates.attendanceMinThreshold) || 75))
    }
    if (updates.sessionTimeoutMinutes !== undefined) {
      cleanUpdates.sessionTimeoutMinutes = Math.min(1440, Math.max(15, Number(updates.sessionTimeoutMinutes) || 60))
    }
    if (updates.schedulerIntervals && typeof updates.schedulerIntervals === 'object') {
      cleanUpdates.schedulerIntervals = {
        ...prev.schedulerIntervals,
        ...Object.fromEntries(
          Object.entries(updates.schedulerIntervals).map(([k, v]) => [k, Math.max(5, Number(v) || 30)])
        ),
      } as SystemConfigData['schedulerIntervals']
    }

    let nextConfig: SystemConfigData
    if (isDbConnected()) {
      const updated = await SystemConfigurationModel.findOneAndUpdate(
        { configKey: 'unis-system-config' },
        { $set: cleanUpdates },
        { upsert: true, new: true }
      ).lean()
      nextConfig = updated as any
    } else {
      systemConfigStore.config = {
        ...systemConfigStore.config,
        ...cleanUpdates,
        schedulerIntervals: cleanUpdates.schedulerIntervals || systemConfigStore.config.schedulerIntervals,
      }
      nextConfig = { ...systemConfigStore.config }
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'CONFIG_UPDATED',
      targetEntity: 'SystemConfiguration',
      targetId: 'unis-system-config',
      ipAddress,
      beforeValue: {
        guardianPortalEnabled: prev.guardianPortalEnabled,
        attendanceMinThreshold: prev.attendanceMinThreshold,
        auditRetentionDays: prev.auditRetentionDays,
        backupRetentionCount: prev.backupRetentionCount,
      },
      afterValue: {
        guardianPortalEnabled: nextConfig.guardianPortalEnabled,
        attendanceMinThreshold: nextConfig.attendanceMinThreshold,
        auditRetentionDays: nextConfig.auditRetentionDays,
        backupRetentionCount: nextConfig.backupRetentionCount,
      },
      outcome: 'success',
      reason: 'Institutional system configuration updated by administrator',
    })

    return nextConfig
  },
}
