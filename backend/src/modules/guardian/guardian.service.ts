import { v4 as uuidv4 } from 'uuid'
import { GuardianModel, GuardianVerificationStatus } from '../../models/Guardian.model'
import { GuardianStudentLinkModel } from '../../models/GuardianStudentLink.model'
import { isDbConnected } from '../../config/db'
import { academicService, AppValidationError, refId } from '../../services/academicService'
import { userService } from '../../services/userService'
import { reportingService } from '../reporting/reporting.service'
import { notificationService } from '../notifications/notification.service'
import { announcementService } from '../notifications/announcement.service'
import { systemConfigService } from '../adminOps/systemConfig.service'
import { auditService } from '../audit/audit.service'
import { guardianStore } from './guardian.store'

export const guardianService = {
  async ensurePortalEnabled() {
    const cfg = await systemConfigService.getConfig()
    if (!cfg.guardianPortalEnabled) {
      throw new AppValidationError(
        'Guardian portal module is currently disabled by university administration.',
        403
      )
    }
    return cfg
  },

  async ensureGuardianProfile(userId: string) {
    if (isDbConnected()) {
      let profile = await GuardianModel.findOne({ userId }).lean()
      if (profile) return profile
      const u = await userService.findById(userId)
      if (!u) return null
      const created = await GuardianModel.create({
        userId,
        fullName: u.name,
        email: u.email,
        phone: u.phone || '',
        relationship: 'Parent / Guardian',
        verificationStatus: 'pending',
      })
      return created.toJSON()
    }

    let profile = guardianStore.guardians.find((g) => g.userId === userId)
    if (!profile) {
      const u = await userService.findById(userId)
      if (!u) return null
      profile = {
        _id: `grd-${userId}`,
        id: `grd-${userId}`,
        userId,
        fullName: u.name,
        email: u.email,
        phone: u.phone || '',
        relationship: 'Parent / Guardian',
        verificationStatus: 'pending' as GuardianVerificationStatus,
        verifiedAt: null,
        verifiedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      guardianStore.guardians.push(profile)
    }
    return profile
  },

  async requestLinkByExactStudentMatch(
    actor: { userId: string; role: string; name?: string },
    params: { studentErpId: string; studentEmail: string; relationship?: string },
    ipAddress?: string | null
  ) {
    const cfg = await this.ensurePortalEnabled()
    const profile = await this.ensureGuardianProfile(actor.userId)
    if (!profile) throw new AppValidationError('Guardian profile not found.', 404)

    const erp = String(params.studentErpId || '').trim().toUpperCase()
    const email = String(params.studentEmail || '').trim().toLowerCase()
    if (!erp || !email) {
      throw new AppValidationError('Exact student ERP ID and registered student email are required.', 400)
    }

    // Security requirement: never allow partial/unrestricted search. Require exact ERP ID + Email match.
    const allUsers = await userService.getAllUsersRaw()
    const student = allUsers.find(
      (u: any) => u.role === 'student' && u.erpId?.toUpperCase() === erp && u.email?.toLowerCase() === email
    )

    if (!student) {
      await auditService.log({
        actorId: actor.userId,
        actorRole: actor.role,
        actorName: actor.name,
        action: 'GUARDIAN_LINK_REQUEST_REJECTED',
        targetEntity: 'GuardianStudentLink',
        ipAddress,
        outcome: 'denied',
        reason: 'Provided student ERP ID & email pair did not match an active student record',
      })
      throw new AppValidationError(
        'No student record matched the exact ERP ID and university email provided.',
        400
      )
    }

    const studentId = refId(student)
    const guardianId = refId(profile)
    const rel = String(params.relationship || profile.relationship || 'Parent / Guardian').slice(0, 60)

    const existing = isDbConnected()
      ? await GuardianStudentLinkModel.findOne({ guardianUserId: actor.userId, studentId }).lean()
      : guardianStore.links.find((l) => l.guardianUserId === actor.userId && l.studentId === studentId)

    if (existing && (existing as any).status === 'active') {
      return existing
    }

    const initialStatus = cfg.requireStudentConsentForGuardian ? 'pending_consent' : 'pending_admin'
    const doc = {
      _id: existing ? refId(existing) : `glink-${uuidv4().slice(0, 8)}`,
      id: existing ? refId(existing) : '',
      guardianUserId: actor.userId,
      guardianId,
      studentId,
      relationship: rel,
      studentConsent: cfg.requireStudentConsentForGuardian ? 'pending' : 'granted',
      studentConsentAt: null,
      adminAuthorized: false,
      authorizedBy: null,
      authorizedAt: null,
      status: initialStatus,
      revokedAt: null,
      revokedBy: null,
      revokeReason: null,
      lastAccessedAt: null,
      accessCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    doc.id = doc._id

    let saved: any = doc
    if (isDbConnected()) {
      if (existing) {
        const upd = await GuardianStudentLinkModel.findByIdAndUpdate(
          refId(existing),
          {
            $set: {
              relationship: rel,
              studentConsent: doc.studentConsent,
              adminAuthorized: false,
              status: initialStatus,
              revokedAt: null,
              revokedBy: null,
              revokeReason: null,
            },
          },
          { new: true }
        ).lean()
        saved = upd
      } else {
        const { _id: _omitId, id: _omitStrId, ...dbDoc } = doc
        const created = await GuardianStudentLinkModel.create(dbDoc)
        saved = created.toJSON()
      }
    } else {
      if (existing) {
        Object.assign(existing, doc)
        saved = existing
      } else {
        guardianStore.links.unshift(doc)
      }
    }

    // Notify student for consent approval
    await notificationService.createAndDispatch({
      recipientId: studentId,
      title: 'Guardian Link Verification Request',
      message: `${actor.name || profile.fullName} requested guardian access as "${rel}". Review and grant or decline consent in your settings.`,
      category: 'system_security_alert',
      priority: 'high',
      isMandatory: true,
      actionUrl: '/student/settings',
      dedupeKey: `grd_req:${actor.userId}:${studentId}:${Date.now()}`,
    })

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'GUARDIAN_LINK_CHANGED',
      targetEntity: 'GuardianStudentLink',
      targetId: refId(saved),
      ipAddress,
      afterValue: { studentId, status: initialStatus, relationship: rel },
      outcome: 'success',
      reason: 'Guardian requested student verification link',
    })

    return saved
  },

  async studentConsentDecision(
    linkId: string,
    studentUserId: string,
    consent: 'granted' | 'revoked',
    ipAddress?: string | null
  ) {
    const cfg = await this.ensurePortalEnabled()
    let link: any = isDbConnected()
      ? await GuardianStudentLinkModel.findById(linkId)
      : guardianStore.links.find((l) => l._id === linkId || l.id === linkId)

    if (!link) throw new AppValidationError('Guardian link not found.', 404)
    if (String(link.studentId) !== studentUserId) {
      throw new AppValidationError('Forbidden: Only the linked student can grant or revoke consent.', 403)
    }

    const beforeStatus = link.status
    const now = new Date()

    if (consent === 'revoked') {
      if (isDbConnected()) {
        link.studentConsent = 'revoked'
        link.status = 'revoked'
        link.revokedAt = now
        link.revokedBy = studentUserId
        link.revokeReason = 'Revoked by student consent control'
        await link.save()
        link = link.toJSON()
      } else {
        link.studentConsent = 'revoked'
        link.status = 'revoked'
        link.revokedAt = now
        link.revokedBy = studentUserId
        link.revokeReason = 'Revoked by student consent control'
      }
    } else {
      const nextStatus =
        !cfg.requireAdminApprovalForGuardian || link.adminAuthorized ? 'active' : 'pending_admin'
      if (isDbConnected()) {
        link.studentConsent = 'granted'
        link.studentConsentAt = now
        link.status = nextStatus
        link.revokedAt = null
        link.revokedBy = null
        link.revokeReason = null
        await link.save()
        link = link.toJSON()
      } else {
        link.studentConsent = 'granted'
        link.studentConsentAt = now
        link.status = nextStatus
        link.revokedAt = null
        link.revokedBy = null
        link.revokeReason = null
      }
    }

    await auditService.log({
      actorId: studentUserId,
      actorRole: 'student',
      action: 'GUARDIAN_LINK_CHANGED',
      targetEntity: 'GuardianStudentLink',
      targetId: linkId,
      ipAddress,
      beforeValue: { status: beforeStatus },
      afterValue: { status: link.status, studentConsent: link.studentConsent },
      outcome: 'success',
      reason: `Student updated guardian consent to ${consent}`,
    })

    return link
  },

  async listStudentLinks(studentUserId: string) {
    const [links, users] = await Promise.all([
      isDbConnected()
        ? GuardianStudentLinkModel.find({ studentId: studentUserId }).lean()
        : Promise.resolve(guardianStore.links.filter((l) => l.studentId === studentUserId)),
      userService.getAllUsersRaw(),
    ])
    const uMap = new Map(users.map((u: any) => [refId(u), u]))
    return links.map((l: any) => {
      const gUser = uMap.get(l.guardianUserId)
      return {
        ...l,
        id: refId(l),
        guardianName: gUser?.name || 'Guardian',
        guardianEmail: gUser?.email || '',
        guardianErpId: gUser?.erpId || '',
      }
    })
  },

  async getActiveAuthorizedLink(guardianUserId: string, studentId: string) {
    const cfg = await this.ensurePortalEnabled()
    const profile = await this.ensureGuardianProfile(guardianUserId)
    if (!profile || profile.verificationStatus !== 'verified') {
      throw new AppValidationError(
        'Forbidden: Guardian identity must be verified by university administration before accessing records.',
        403
      )
    }

    const link: any = isDbConnected()
      ? await GuardianStudentLinkModel.findOne({ guardianUserId, studentId }).lean()
      : guardianStore.links.find((l) => l.guardianUserId === guardianUserId && l.studentId === studentId)

    if (!link || link.status !== 'active') {
      throw new AppValidationError('Forbidden: No active link exists for this student.', 403)
    }
    if (cfg.requireStudentConsentForGuardian && link.studentConsent !== 'granted') {
      throw new AppValidationError('Forbidden: Student consent has not been granted for this link.', 403)
    }
    if (cfg.requireAdminApprovalForGuardian && !link.adminAuthorized) {
      throw new AppValidationError('Forbidden: University administration authorization is pending.', 403)
    }
    return link
  },

  async listLinkedStudents(actor: { userId: string; role: string }) {
    const cfg = await this.ensurePortalEnabled()
    const profile = await this.ensureGuardianProfile(actor.userId)
    const users = await userService.getAllUsersRaw()
    const uMap = new Map(users.map((u: any) => [refId(u), u]))

    const rawLinks = isDbConnected()
      ? await GuardianStudentLinkModel.find({ guardianUserId: actor.userId }).lean()
      : guardianStore.links.filter((l) => l.guardianUserId === actor.userId)

    const visibleLinks = rawLinks.map((l: any) => {
      const stu = uMap.get(l.studentId)
      const isAuthorized =
        profile?.verificationStatus === 'verified' &&
        l.status === 'active' &&
        (!cfg.requireStudentConsentForGuardian || l.studentConsent === 'granted') &&
        (!cfg.requireAdminApprovalForGuardian || l.adminAuthorized)

      return {
        linkId: refId(l),
        studentId: l.studentId,
        relationship: l.relationship,
        status: l.status,
        studentConsent: l.studentConsent,
        adminAuthorized: l.adminAuthorized,
        isAuthorized,
        // Never leak details of unverified/revoked students beyond minimal reference
        student: isAuthorized && stu
          ? {
              id: refId(stu),
              name: stu.name,
              erpId: stu.erpId,
              department: stu.department,
              semester: stu.semester,
            }
          : {
              id: l.studentId,
              name: 'Pending Verification',
              erpId: stu?.erpId || 'RESTRICTED',
            },
      }
    })

    return {
      portalEnabled: cfg.guardianPortalEnabled,
      guardianProfile: profile,
      links: visibleLinks,
    }
  },

  async getLinkedStudentAttendance(
    actor: { userId: string; role: string; name?: string },
    studentId: string,
    ipAddress?: string | null
  ) {
    await this.getActiveAuthorizedLink(actor.userId, studentId)

    // Record link access count + immutable audit log
    if (isDbConnected()) {
      await GuardianStudentLinkModel.updateOne(
        { guardianUserId: actor.userId, studentId },
        { $set: { lastAccessedAt: new Date() }, $inc: { accessCount: 1 } }
      )
    } else {
      const local = guardianStore.links.find((l) => l.guardianUserId === actor.userId && l.studentId === studentId)
      if (local) {
        local.lastAccessedAt = new Date()
        local.accessCount = (local.accessCount || 0) + 1
      }
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'GUARDIAN_ACCESS_STUDENT_ATTENDANCE',
      targetEntity: 'User',
      targetId: studentId,
      ipAddress,
      outcome: 'success',
      reason: 'Verified guardian inspected linked student attendance overview',
    })

    const reportCard = await reportingService.getStudentReportCard(studentId, actor)
    const warnings = reportCard.subjects
      .filter((s: any) => s.shortageWarning)
      .map((s: any) => ({
        subjectCode: s.code,
        subjectName: s.name,
        percentage: s.percentage,
        message: `${s.code} (${s.name}) is at ${s.percentage}%, below the ${reportCard.summary.requiredThreshold}% threshold.`,
      }))

    return {
      ...reportCard,
      shortageAlerts: warnings,
    }
  },

  async getLinkedStudentTimetable(
    actor: { userId: string; role: string; name?: string },
    studentId: string,
    ipAddress?: string | null
  ) {
    await this.getActiveAuthorizedLink(actor.userId, studentId)
    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'GUARDIAN_ACCESS_TIMETABLE',
      targetEntity: 'TimetableEntry',
      targetId: studentId,
      ipAddress,
      outcome: 'success',
      reason: 'Verified guardian inspected linked student timetable',
    })
    return await academicService.getMyTimetable(studentId, 'student')
  },

  async getGuardianAnnouncements(actor: { userId: string; role: string }) {
    const { links } = await this.listLinkedStudents(actor)
    const activeLinks = links.filter((l) => l.isAuthorized)
    if (activeLinks.length === 0) return []

    // Fetch announcements scoped to the first active linked student (read-only published feed)
    const seen = new Map<string, any>()
    for (const l of activeLinks) {
      const anns = await announcementService.listAnnouncements({ userId: l.studentId, role: 'student' })
      for (const a of anns) {
        seen.set(refId(a), a)
      }
    }
    return Array.from(seen.values())
  },

  // ─── Admin Guardian Governance ──────────────────────────────────────────────
  async adminOverview() {
    const cfg = await systemConfigService.getConfig()
    const [guardians, links, users] = await Promise.all([
      isDbConnected() ? GuardianModel.find().lean() : Promise.resolve([...guardianStore.guardians]),
      isDbConnected() ? GuardianStudentLinkModel.find().lean() : Promise.resolve([...guardianStore.links]),
      userService.getAllUsersRaw(),
    ])
    const uMap = new Map(users.map((u: any) => [refId(u), u]))
    return {
      guardianPortalEnabled: cfg.guardianPortalEnabled,
      guardians: guardians.map((g: any) => ({ ...g, id: refId(g) })),
      links: links.map((l: any) => {
        const stu = uMap.get(l.studentId)
        const grd = uMap.get(l.guardianUserId)
        return {
          ...l,
          id: refId(l),
          studentName: stu?.name || l.studentId,
          studentErpId: stu?.erpId || '',
          guardianName: grd?.name || l.guardianUserId,
          guardianEmail: grd?.email || '',
        }
      }),
    }
  },

  async adminVerifyGuardian(
    guardianIdOrUserId: string,
    status: GuardianVerificationStatus,
    actor: { userId: string; role: string; name?: string },
    ipAddress?: string | null
  ) {
    const now = new Date()
    let updated: any = null
    if (isDbConnected()) {
      updated = await GuardianModel.findOneAndUpdate(
        { $or: [{ userId: guardianIdOrUserId }, ...(guardianIdOrUserId.length === 24 ? [{ _id: guardianIdOrUserId }] : [])] },
        {
          $set: {
            verificationStatus: status,
            verifiedAt: status === 'verified' ? now : null,
            verifiedBy: actor.userId,
          },
        },
        { new: true }
      ).lean()
    } else {
      const g = guardianStore.guardians.find(
        (x) => x.userId === guardianIdOrUserId || x._id === guardianIdOrUserId || x.id === guardianIdOrUserId
      )
      if (g) {
        g.verificationStatus = status
        g.verifiedAt = status === 'verified' ? now : null
        g.verifiedBy = actor.userId
        updated = g
      }
    }
    if (!updated) throw new AppValidationError('Guardian profile not found.', 404)

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'GUARDIAN_LINK_CHANGED',
      targetEntity: 'Guardian',
      targetId: refId(updated),
      ipAddress,
      afterValue: { verificationStatus: status, guardianUserId: updated.userId },
      outcome: 'success',
      reason: `Administrator set guardian verification status to ${status}`,
    })
    return updated
  },

  async adminAuthorizeOrRevokeLink(
    linkId: string,
    decision: 'authorize' | 'revoke',
    actor: { userId: string; role: string; name?: string },
    reason = '',
    ipAddress?: string | null
  ) {
    const cfg = await systemConfigService.getConfig()
    let link: any = isDbConnected()
      ? await GuardianStudentLinkModel.findById(linkId)
      : guardianStore.links.find((l) => l._id === linkId || l.id === linkId)
    if (!link) throw new AppValidationError('Guardian-student link not found.', 404)

    const beforeStatus = link.status
    const now = new Date()

    if (decision === 'authorize') {
      // Ensure guardian is marked verified as well when admin authorizes the link
      await this.adminVerifyGuardian(link.guardianUserId, 'verified', actor, ipAddress).catch(() => {})
      const canActivate = !cfg.requireStudentConsentForGuardian || link.studentConsent === 'granted'
      const nextStatus = canActivate ? 'active' : 'pending_consent'
      if (isDbConnected()) {
        link.adminAuthorized = true
        link.authorizedBy = actor.userId
        link.authorizedAt = now
        link.status = nextStatus
        link.revokedAt = null
        link.revokedBy = null
        link.revokeReason = null
        await link.save()
        link = link.toJSON()
      } else {
        link.adminAuthorized = true
        link.authorizedBy = actor.userId
        link.authorizedAt = now
        link.status = nextStatus
        link.revokedAt = null
        link.revokedBy = null
        link.revokeReason = null
      }
    } else {
      if (isDbConnected()) {
        link.adminAuthorized = false
        link.status = 'revoked'
        link.revokedAt = now
        link.revokedBy = actor.userId
        link.revokeReason = reason || 'Revoked by administrator'
        await link.save()
        link = link.toJSON()
      } else {
        link.adminAuthorized = false
        link.status = 'revoked'
        link.revokedAt = now
        link.revokedBy = actor.userId
        link.revokeReason = reason || 'Revoked by administrator'
      }
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      actorName: actor.name,
      action: 'GUARDIAN_LINK_CHANGED',
      targetEntity: 'GuardianStudentLink',
      targetId: linkId,
      ipAddress,
      beforeValue: { status: beforeStatus },
      afterValue: { status: link.status, adminAuthorized: link.adminAuthorized },
      outcome: 'success',
      reason: reason || `Admin ${decision}d guardian link`,
    })

    return link
  },
}
