import bcrypt from 'bcryptjs'
import { isDbConnected } from '../config/db'
import { userService } from './userService'
import { refId } from './academicService'
import { GuardianModel } from '../models/Guardian.model'
import { GuardianStudentLinkModel } from '../models/GuardianStudentLink.model'
import { guardianStore } from '../modules/guardian/guardian.store'
import { systemConfigService } from '../modules/adminOps/systemConfig.service'
import { backgroundJobsService } from '../modules/adminOps/backgroundJobs.service'
import { reportingService } from '../modules/reporting/reporting.service'
import { auditService } from '../modules/audit/audit.service'

let seededPhase6Memory = false

/**
 * Initializes Phase 6 system configuration, background job registry,
 * verified guardian demo portal account, and baseline audit entry cleanly.
 */
export async function seedPhase6Data(): Promise<void> {
  try {
    if (!isDbConnected() && seededPhase6Memory) return

    await systemConfigService.getConfig()
    await backgroundJobsService.initJobs()

    const [adminUser, studentAbhinav] = await Promise.all([
      userService.findByEmailOrErpId('admin@dbuu.ac.in'),
      userService.findByEmailOrErpId('student@dbuu.ac.in'),
    ])

    let guardianUser = await userService.findByEmailOrErpId('guardian@dbuu.ac.in')
    if (!guardianUser) {
      const passwordHash = await bcrypt.hash('Guardian@123', 10)
      guardianUser = await userService.createUser({
        name: 'Mr. Suresh Chaudhary',
        erpId: 'DBUU-GRD-001',
        email: 'guardian@dbuu.ac.in',
        passwordHash,
        role: 'guardian',
        department: 'Guardian Portal',
        semester: 0,
        phone: '+91 98110 77442',
        status: 'active',
      })
    }

    const guardianUserId = refId(guardianUser)
    const adminId = adminUser ? refId(adminUser) : 'user-admin-1'
    const abhinavId = studentAbhinav ? refId(studentAbhinav) : null

    if (guardianUserId) {
      if (isDbConnected()) {
        const gDoc = await GuardianModel.findOneAndUpdate(
          { userId: guardianUserId },
          {
            $setOnInsert: {
              userId: guardianUserId,
              fullName: guardianUser.name,
              email: guardianUser.email,
              phone: guardianUser.phone || '+91 98110 77442',
              relationship: 'Father',
              verificationStatus: 'verified',
              verifiedAt: new Date(),
              verifiedBy: adminId,
            },
          },
          { upsert: true, new: true }
        ).lean()

        if (abhinavId) {
          await GuardianStudentLinkModel.findOneAndUpdate(
            { guardianUserId, studentId: abhinavId },
            {
              $setOnInsert: {
                guardianUserId,
                guardianId: refId(gDoc),
                studentId: abhinavId,
                relationship: 'Father',
                studentConsent: 'granted',
                studentConsentAt: new Date(),
                adminAuthorized: true,
                authorizedBy: adminId,
                authorizedAt: new Date(),
                status: 'active',
                accessCount: 0,
              },
            },
            { upsert: true }
          )
        }
      } else {
        let g = guardianStore.guardians.find((x) => x.userId === guardianUserId)
        if (!g) {
          g = {
            _id: 'grd-seed-1',
            id: 'grd-seed-1',
            userId: guardianUserId,
            fullName: guardianUser.name,
            email: guardianUser.email,
            phone: guardianUser.phone || '+91 98110 77442',
            relationship: 'Father',
            verificationStatus: 'verified',
            verifiedAt: new Date(),
            verifiedBy: adminId,
            createdAt: new Date(),
            updatedAt: new Date(),
          }
          guardianStore.guardians.push(g)
        }

        if (abhinavId && !guardianStore.links.some((l) => l.guardianUserId === guardianUserId && l.studentId === abhinavId)) {
          guardianStore.links.push({
            _id: 'glink-seed-1',
            id: 'glink-seed-1',
            guardianUserId,
            guardianId: g._id,
            studentId: abhinavId,
            relationship: 'Father',
            studentConsent: 'granted',
            studentConsentAt: new Date(),
            adminAuthorized: true,
            authorizedBy: adminId,
            authorizedAt: new Date(),
            status: 'active',
            revokedAt: null,
            revokedBy: null,
            revokeReason: null,
            lastAccessedAt: null,
            accessCount: 0,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
        }
      }
    }

    // Seed one starter shared report configuration cleanly if empty
    const existingConfigs = await reportingService.listConfigs({ userId: adminId, role: 'admin' })
    if (existingConfigs.length === 0) {
      await reportingService.createConfig(
        { userId: adminId, role: 'admin' },
        {
          name: 'University Weekly Attendance Overview',
          reportScope: 'university',
          filters: {},
          defaultFormat: 'pdf',
          isShared: true,
          scheduleFrequency: 'weekly',
        }
      )
    }

    await auditService.log({
      actorId: adminId,
      actorRole: 'admin',
      actorName: 'System Bootstrap',
      action: 'PHASE6_SYSTEM_READY',
      targetEntity: 'SystemConfiguration',
      targetId: 'unis-system-config',
      outcome: 'success',
      reason: 'UniS Phase 6 Reporting, Audit, Guardian & Production Ops initialized',
    })

    if (!isDbConnected()) seededPhase6Memory = true
  } catch (err: any) {
    console.warn('Phase 6 seed warning:', err?.message || err)
  }
}
