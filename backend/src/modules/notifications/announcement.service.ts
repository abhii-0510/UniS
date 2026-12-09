import { v4 as uuidv4 } from 'uuid'
import { AnnouncementModel, AnnouncementStatus, AnnouncementTargetType } from '../../models/Announcement.model'
import { isDbConnected } from '../../config/db'
import { academicService, AppValidationError, refId } from '../../services/academicService'
import { userService } from '../../services/userService'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { emitNotificationRoom, phase5Store } from './notification.store'
import { auditService } from '../audit/audit.service'
import {
  NotificationCategory,
  sanitizePlainText,
  sanitizeRichAnnouncementContent,
} from './notification.types'
import { notificationService } from './notification.service'

function normalizeRole(role: string) {
  if (role === 'admin') return 'admin'
  if (role === 'faculty' || role === 'employee') return 'faculty'
  if (role === 'student') return 'student'
  return 'other'
}

export const announcementService = {
  async _hydrateAnnouncements(list: any[]) {
    const users = await userService.getAllUsersRaw()
    const uMap = new Map(
      users.map((u: any) => [refId(u), { _id: refId(u), name: u.name, role: u.role, erpId: u.erpId }])
    )
    return list.map((a) => ({
      ...a,
      id: refId(a),
      createdBy:
        typeof a.createdBy === 'object' ? a.createdBy : uMap.get(String(a.createdBy)) || { _id: a.createdBy, name: 'UniS Staff' },
    }))
  },

  async listAnnouncements(
    actor: { userId: string; role: string },
    filters: { search?: string; targetType?: string; status?: string; pinnedOnly?: boolean } = {}
  ) {
    const role = normalizeRole(actor.role)
    const now = new Date()

    let raw: any[] = []
    if (isDbConnected()) {
      raw = await AnnouncementModel.find().sort({ pinned: -1, publishAt: -1 }).lean()
    } else {
      raw = [...phase5Store.announcements].sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
        return new Date(b.publishAt).getTime() - new Date(a.publishAt).getTime()
      })
    }

    // Strict student/faculty target visibility filtering
    if (role === 'student') {
      const [enrollments, subjects, progs] = await Promise.all([
        academicService.listEnrollments({ student: actor.userId, status: 'active' }),
        academicService.listSubjects({}),
        academicService.listPrograms({}),
      ])
      const enrProgIds = new Set(enrollments.map((e: any) => refId(e.program)))
      const enrSemIds = new Set(enrollments.map((e: any) => refId(e.semester)))
      const enrSections = new Set(enrollments.map((e: any) => String(e.section || '').toUpperCase()))
      const enrDeptIds = new Set(
        progs.filter((p: any) => enrProgIds.has(refId(p))).map((p: any) => refId(p.department))
      )
      const enrSubjectIds = new Set(
        subjects
          .filter((s: any) => enrProgIds.has(refId(s.program)) && enrSemIds.has(refId(s.semester)))
          .map((s: any) => refId(s))
      )

      raw = raw.filter((a) => {
        if (a.status !== 'published') return false
        if (a.expiresAt && new Date(a.expiresAt).getTime() <= now.getTime()) return false

        const targets: string[] = (a.targetIds || []).map(String)
        if (a.targetType === 'university') return true
        if (a.targetType === 'role') return targets.some((t) => normalizeRole(t) === 'student')
        if (a.targetType === 'department') return targets.some((id) => enrDeptIds.has(id))
        if (a.targetType === 'program') return targets.some((id) => enrProgIds.has(id))
        if (a.targetType === 'semester') return targets.some((id) => enrSemIds.has(id))
        if (a.targetType === 'class') {
          const progMatch = targets.length === 0 || targets.some((id) => enrProgIds.has(id))
          const secMatch = !a.targetSection || enrSections.has(String(a.targetSection).toUpperCase())
          return progMatch && secMatch
        }
        if (a.targetType === 'subject') return targets.some((id) => enrSubjectIds.has(id))
        return false
      })
    } else if (role === 'faculty') {
      raw = raw.filter((a) => {
        if (refId(a.createdBy) === actor.userId) return true
        if (a.status !== 'published') return false
        if (a.expiresAt && new Date(a.expiresAt).getTime() <= now.getTime()) return false
        if (a.targetType === 'university') return true
        if (a.targetType === 'role') return (a.targetIds || []).some((t: string) => normalizeRole(t) === 'faculty')
        return a.targetType === 'department' || a.targetType === 'subject' || a.targetType === 'class'
      })
    }

    if (filters.targetType && filters.targetType !== 'ALL') {
      raw = raw.filter((a) => a.targetType === filters.targetType)
    }
    if (filters.status && filters.status !== 'ALL') {
      raw = raw.filter((a) => a.status === filters.status)
    }
    if (filters.pinnedOnly) {
      raw = raw.filter((a) => Boolean(a.pinned))
    }
    if (filters.search?.trim()) {
      const s = filters.search.trim().toLowerCase()
      raw = raw.filter(
        (a) => a.title.toLowerCase().includes(s) || a.content.toLowerCase().includes(s)
      )
    }

    const hydrated = await this._hydrateAnnouncements(raw)
    return hydrated.map((a) => ({
      ...a,
      acknowledgedByMe: (a.acknowledgedBy || []).some((ack: any) => String(ack.userId) === actor.userId),
      acknowledgementCount: (a.acknowledgedBy || []).length,
    }))
  },

  async getAnnouncementById(id: string, actor: { userId: string; role: string }) {
    const visible = await this.listAnnouncements(actor, {})
    const found = visible.find((a) => refId(a) === id)
    if (!found) {
      throw new AppValidationError('Announcement not found or outside your authorized scope.', 404)
    }
    return found
  },

  async createAnnouncement(
    actor: { userId: string; role: string },
    data: {
      title: string
      content: string
      targetType: AnnouncementTargetType
      targetIds?: string[]
      targetSection?: string | null
      priority?: 'low' | 'normal' | 'high' | 'urgent'
      category?: string
      pinned?: boolean
      attachments?: Array<{ name: string; url: string; mimeType?: string }>
      publishAt?: string | Date
      expiresAt?: string | Date | null
      status?: AnnouncementStatus
      confirmUniversityWide?: boolean
    }
  ) {
    const role = normalizeRole(actor.role)
    if (role !== 'admin' && role !== 'faculty') {
      throw new AppValidationError('Forbidden: Only faculty and administrators can publish announcements.', 403)
    }

    if (role === 'faculty' && data.targetType !== 'subject' && data.targetType !== 'class') {
      throw new AppValidationError(
        'Forbidden: Faculty can only create class-specific or subject-specific announcements.',
        403
      )
    }

    if (data.targetType === 'university' && !data.confirmUniversityWide && data.status !== 'scheduled' && data.status !== 'draft') {
      throw new AppValidationError(
        'Please confirm before publishing a university-wide announcement.',
        400
      )
    }

    // Verify faculty ownership on targeted subject/class before creating announcement
    if (role === 'faculty') {
      await notificationService.resolveTargetRecipients(
        {
          targetType: data.targetType,
          targetIds: data.targetIds || [],
          targetSection: data.targetSection,
        },
        actor
      )
    }

    const cleanTitle = sanitizePlainText(data.title, 200)
    const cleanContent = sanitizeRichAnnouncementContent(data.content, 8000)
    if (!cleanTitle || !cleanContent) {
      throw new AppValidationError('Announcement title and content are required.', 400)
    }

    const publishDt = data.publishAt ? new Date(data.publishAt) : new Date()
    if (Number.isNaN(publishDt.getTime())) {
      throw new AppValidationError('Invalid publishAt timestamp.', 400)
    }
    const expiresDt = data.expiresAt ? new Date(data.expiresAt) : null
    if (expiresDt && Number.isNaN(expiresDt.getTime())) {
      throw new AppValidationError('Invalid expiresAt timestamp.', 400)
    }

    let status: AnnouncementStatus = data.status || 'published'
    if (!data.status && publishDt.getTime() > Date.now() + 60000) {
      status = 'scheduled'
    }

    const safeAttachments = (data.attachments || [])
      .filter((att) => att?.name && att?.url && /^(\/|https?:\/\/)/i.test(att.url))
      .map((att) => ({
        name: sanitizePlainText(att.name, 120),
        url: att.url.trim(),
        mimeType: att.mimeType || 'application/octet-stream',
      }))

    const doc = {
      _id: `ann-${uuidv4().slice(0, 8)}`,
      id: '',
      title: cleanTitle,
      content: cleanContent,
      createdBy: actor.userId,
      targetType: data.targetType,
      targetIds: data.targetIds || [],
      targetSection: data.targetSection ? data.targetSection.toUpperCase() : null,
      priority: data.priority || 'normal',
      category: data.category || 'university_announcement',
      pinned: Boolean(data.pinned),
      attachments: safeAttachments,
      publishAt: publishDt,
      expiresAt: expiresDt,
      status,
      acknowledgedBy: [] as Array<{ userId: string; readAt: Date }>,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    doc.id = doc._id

    let saved: any = doc
    if (isDbConnected()) {
      const created = await AnnouncementModel.create({
        title: doc.title,
        content: doc.content,
        createdBy: doc.createdBy,
        targetType: doc.targetType,
        targetIds: doc.targetIds,
        targetSection: doc.targetSection,
        priority: doc.priority,
        category: doc.category,
        pinned: doc.pinned,
        attachments: doc.attachments,
        publishAt: doc.publishAt,
        expiresAt: doc.expiresAt,
        status: doc.status,
      })
      saved = created.toJSON()
      saved.id = String(saved._id)
    } else {
      phase5Store.announcements.unshift(doc)
    }

    await auditService.log({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'ANNOUNCEMENT_PUBLISHED',
      targetEntity: 'Announcement',
      targetId: saved.id || saved._id?.toString(),
      afterValue: { title: doc.title, targetType: doc.targetType, priority: doc.priority, status: doc.status },
      outcome: 'success',
      reason: `Announcement ${doc.status} (${doc.targetType})`,
    })

    await attendanceEngine.recordAudit({
      actorId: actor.userId,
      action: status === 'scheduled' ? 'ANNOUNCEMENT_SCHEDULED' : 'ANNOUNCEMENT_PUBLISHED',
      newValue: { announcementId: refId(saved), title: saved.title, targetType: saved.targetType },
      reason: `Announcement ${status} for ${saved.targetType}`,
    })

    // Fan out real-time announcement notifications immediately if published
    if (status === 'published') {
      await notificationService.sendTargetedBatch({
        actor,
        title: `Announcement: ${saved.title}`,
        message: sanitizePlainText(saved.content, 240),
        category: (data.category as NotificationCategory) || 'university_announcement',
        priority: saved.priority,
        targetType: saved.targetType,
        targetIds: saved.targetIds,
        targetSection: saved.targetSection,
        actionUrl: `/student/announcements`,
        confirmUniversityWide: true,
        dedupePrefix: `ann:${refId(saved)}`,
      })

      emitNotificationRoom('role:student', 'announcement:published', { announcement: saved })
      emitNotificationRoom('role:faculty', 'announcement:published', { announcement: saved })
      emitNotificationRoom('role:admin', 'announcement:published', { announcement: saved })
    }

    return saved
  },

  async updateAnnouncement(id: string, actor: { userId: string; role: string }, updates: any) {
    const role = normalizeRole(actor.role)
    let current: any = null
    if (isDbConnected()) current = await AnnouncementModel.findById(id).lean()
    else current = phase5Store.announcements.find((a) => refId(a) === id) || null

    if (!current) throw new AppValidationError('Announcement not found.', 404)
    if (role !== 'admin' && refId(current.createdBy) !== actor.userId) {
      throw new AppValidationError('Forbidden: You can only edit announcements you created.', 403)
    }

    const patch: any = { updatedAt: new Date() }
    if (updates.title) patch.title = sanitizePlainText(updates.title, 200)
    if (updates.content) patch.content = sanitizeRichAnnouncementContent(updates.content, 8000)
    if (updates.priority) patch.priority = updates.priority
    if (typeof updates.pinned === 'boolean') patch.pinned = updates.pinned
    if (updates.status) patch.status = updates.status
    if (updates.publishAt) patch.publishAt = new Date(updates.publishAt)
    if ('expiresAt' in updates) patch.expiresAt = updates.expiresAt ? new Date(updates.expiresAt) : null

    if (isDbConnected()) {
      const updated = await AnnouncementModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean()
      return updated
    }

    const idx = phase5Store.announcements.findIndex((a) => refId(a) === id)
    phase5Store.announcements[idx] = { ...phase5Store.announcements[idx], ...patch }
    return phase5Store.announcements[idx]
  },

  async deleteAnnouncement(id: string, actor: { userId: string; role: string }) {
    const role = normalizeRole(actor.role)
    let current: any = null
    if (isDbConnected()) current = await AnnouncementModel.findById(id).lean()
    else current = phase5Store.announcements.find((a) => refId(a) === id) || null

    if (!current) throw new AppValidationError('Announcement not found.', 404)
    if (role !== 'admin' && refId(current.createdBy) !== actor.userId) {
      throw new AppValidationError('Forbidden: You can only delete announcements you created.', 403)
    }

    if (isDbConnected()) {
      await AnnouncementModel.deleteOne({ _id: id })
    } else {
      const idx = phase5Store.announcements.findIndex((a) => refId(a) === id)
      phase5Store.announcements.splice(idx, 1)
    }

    await attendanceEngine.recordAudit({
      actorId: actor.userId,
      action: 'ANNOUNCEMENT_DELETED',
      oldValue: { announcementId: id, title: current.title },
      reason: 'Announcement deleted by authorized user',
    })
    return { deleted: true }
  },

  async acknowledgeAnnouncement(id: string, userId: string) {
    const entry = { userId, readAt: new Date() }
    if (isDbConnected()) {
      const found = await AnnouncementModel.findById(id)
      if (!found) throw new AppValidationError('Announcement not found.', 404)
      const exists = (found.acknowledgedBy || []).some((a: any) => String(a.userId) === userId)
      if (!exists) {
        found.acknowledgedBy.push(entry)
        await found.save()
      }
      return { acknowledged: true, acknowledgementCount: found.acknowledgedBy.length }
    }

    const found = phase5Store.announcements.find((a) => refId(a) === id)
    if (!found) throw new AppValidationError('Announcement not found.', 404)
    if (!found.acknowledgedBy.some((a: any) => a.userId === userId)) {
      found.acknowledgedBy.push(entry)
    }
    return { acknowledged: true, acknowledgementCount: found.acknowledgedBy.length }
  },
}
