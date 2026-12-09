import { v4 as uuidv4 } from 'uuid'
import { NotificationModel } from '../../models/Notification.model'
import { AnnouncementModel } from '../../models/Announcement.model'
import { isDbConnected } from '../../config/db'
import { academicService, AppValidationError, refId } from '../../services/academicService'
import { userService } from '../../services/userService'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { emitNotificationRoom, phase5Store } from './notification.store'
import {
  AnnouncementTargetType,
  CreateNotificationInput,
  DeliveryChannel,
  DispatchTargetSpec,
  NotificationCategory,
  NotificationPriority,
  sanitizePlainText,
} from './notification.types'
import { notificationChannelsService } from './notificationChannels.service'
import { preferencesService } from './preferences.service'
import { auditService } from '../audit/audit.service'

function normalizeRole(role: string) {
  if (role === 'admin') return 'admin'
  if (role === 'faculty' || role === 'employee') return 'faculty'
  if (role === 'student') return 'student'
  return 'other'
}

export const notificationService = {
  async getUnreadCount(userId: string): Promise<number> {
    const now = new Date()
    if (isDbConnected()) {
      return await NotificationModel.countDocuments({
        recipientId: userId,
        readAt: null,
        archivedAt: null,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      })
    }

    return phase5Store.notifications.filter(
      (n) =>
        n.recipientId === userId &&
        !n.readAt &&
        !n.archivedAt &&
        (!n.expiresAt || new Date(n.expiresAt).getTime() > now.getTime())
    ).length
  },

  async _isDuplicate(recipientId: string, dedupeKey?: string | null): Promise<boolean> {
    if (!dedupeKey) return false
    if (isDbConnected()) {
      const existing = await NotificationModel.findOne({ recipientId, dedupeKey }).select('_id').lean()
      return !!existing
    }
    return phase5Store.notifications.some(
      (n) => n.recipientId === recipientId && n.dedupeKey === dedupeKey
    )
  },

  /**
   * Creates a single notification respecting dedupe keys, user preferences, quiet hours,
   * multi-channel delivery tracking, and live Socket.IO event emission.
   */
  async createAndDispatch(input: CreateNotificationInput) {
    const recipientId = String(input.recipientId)
    if (!recipientId) throw new AppValidationError('recipientId is required.', 400)

    const cleanTitle = sanitizePlainText(input.title, 180)
    const cleanMessage = sanitizePlainText(input.message, 2000)
    if (!cleanTitle || !cleanMessage) {
      throw new AppValidationError('Notification title and message cannot be empty.', 400)
    }

    // 1. Duplicate notification prevention
    if (await this._isDuplicate(recipientId, input.dedupeKey)) {
      return { skippedDuplicate: true, notification: null, deliveries: [] }
    }

    // 2. Evaluate user preferences & quiet hours
    const policy = await preferencesService.evaluateDeliveryPolicy(
      recipientId,
      input.category,
      Boolean(input.isMandatory)
    )
    if (policy.suppressAll) {
      return {
        skippedByPreference: true,
        reason: policy.reason || 'Suppressed by user notification settings',
        notification: null,
        deliveries: [],
      }
    }

    const notifDoc = {
      _id: `notif-${uuidv4().slice(0, 8)}`,
      id: '',
      recipientId,
      title: cleanTitle,
      message: cleanMessage,
      category: input.category,
      priority: input.priority || 'normal',
      relatedEntity: input.relatedEntity || null,
      actionUrl: input.actionUrl || null,
      dedupeKey: input.dedupeKey || null,
      isMandatory: Boolean(input.isMandatory),
      readAt: null as Date | null,
      archivedAt: null as Date | null,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      createdAt: new Date(),
    }
    notifDoc.id = notifDoc._id

    let saved: any = notifDoc
    if (isDbConnected()) {
      const created = await NotificationModel.create({
        recipientId: notifDoc.recipientId,
        title: notifDoc.title,
        message: notifDoc.message,
        category: notifDoc.category,
        priority: notifDoc.priority,
        relatedEntity: notifDoc.relatedEntity,
        actionUrl: notifDoc.actionUrl,
        dedupeKey: notifDoc.dedupeKey,
        isMandatory: notifDoc.isMandatory,
        expiresAt: notifDoc.expiresAt,
      })
      saved = created.toJSON()
      saved.id = String(saved._id)
    } else {
      phase5Store.notifications.unshift(notifDoc)
      if (phase5Store.notifications.length > 2000) phase5Store.notifications.length = 2000
    }

    // 3. Emit real-time Socket.IO events to user's private room
    const unreadCount = await this.getUnreadCount(recipientId)
    emitNotificationRoom(`user:${recipientId}`, 'notification:new', {
      notification: saved,
      unreadCount,
    })
    emitNotificationRoom(`user:${recipientId}`, 'notification:unread_count', {
      unreadCount,
    })

    // 4. Multi-channel dispatch & tracking
    const recipientUser = await userService.findById(recipientId)
    const targetChannels = input.requestedChannels
      ? Array.from(new Set<DeliveryChannel>(['in_app', ...input.requestedChannels]))
      : policy.channels

    const deliveries = await Promise.all(
      targetChannels.map((ch) =>
        notificationChannelsService.dispatchChannelWithRetry(ch, {
          notificationId: String(saved._id || saved.id),
          recipientId,
          toEmail: recipientUser?.email,
          toPhone: recipientUser?.phone,
          title: saved.title,
          message: saved.message,
          actionUrl: saved.actionUrl,
          subscriptions: policy.prefs?.pushSubscriptions || [],
        })
      )
    )

    return {
      skippedDuplicate: false,
      notification: saved,
      deliveries,
    }
  },

  /**
   * Resolves authorized recipient IDs based on target scope + role constraints.
   */
  async resolveTargetRecipients(
    spec: DispatchTargetSpec,
    actor: { userId: string; role: string }
  ): Promise<string[]> {
    const role = normalizeRole(actor.role)
    const [users, enrollments, subjects, programs, depts] = await Promise.all([
      userService.getAllUsersRaw(),
      academicService.listEnrollments({ status: 'active' }),
      academicService.listSubjects({}),
      academicService.listPrograms({}),
      academicService.listDepartments({}),
    ])

    const activeUsers = users.filter((u: any) => u.status === 'active')

    // Faculty authorization guard: strictly bound to subjects/sections they teach
    if (role === 'faculty') {
      if (spec.targetType !== 'subject' && spec.targetType !== 'class') {
        throw new AppValidationError(
          'Forbidden: Faculty can only notify students enrolled in their assigned subjects or classes.',
          403
        )
      }

      const timetable = await academicService.listTimetable({ faculty: actor.userId, status: 'active' })
      const mySubIds = new Set<string>([
        ...subjects.filter((s: any) => refId(s.assignedFaculty) === actor.userId).map((s: any) => refId(s)),
        ...timetable.map((t: any) => refId(t.subject)),
      ])

      if (spec.targetType === 'subject') {
        const reqIds = spec.targetIds || []
        if (reqIds.length === 0 || reqIds.some((id) => !mySubIds.has(id))) {
          throw new AppValidationError(
            'Forbidden: You are not assigned to one or more of the selected subjects.',
            403
          )
        }
      }

      if (spec.targetType === 'class') {
        const mySections = new Set<string>([
          ...timetable.map((t: any) => String(t.section || '').toUpperCase()),
        ])
        if (spec.targetSection && mySections.size > 0 && !mySections.has(spec.targetSection.toUpperCase())) {
          // Also check if faculty created sessions for that section
          const facSessions = await attendanceEngine.listSessionsRaw({ facultyId: actor.userId })
          const hasSessSection = facSessions.some(
            (s: any) => String(s.section || '').toUpperCase() === spec.targetSection!.toUpperCase()
          )
          if (!hasSessSection) {
            throw new AppValidationError(
              `Forbidden: Section ${spec.targetSection} is not assigned to your timetable.`,
              403
            )
          }
        }
      }
    }

    const recipients = new Set<string>()
    const targets = spec.targetIds || []

    if (spec.targetType === 'user') {
      for (const uid of targets) {
        if (activeUsers.some((u: any) => refId(u) === uid)) recipients.add(uid)
      }
      return Array.from(recipients)
    }

    if (spec.targetType === 'university') {
      for (const u of activeUsers) {
        const uRole = normalizeRole(u.role)
        if (spec.recipientRoleFilter === 'student' && uRole !== 'student') continue
        if (spec.recipientRoleFilter === 'faculty' && uRole !== 'faculty') continue
        recipients.add(refId(u))
      }
      return Array.from(recipients)
    }

    if (spec.targetType === 'role') {
      const wanted = new Set(targets.map((t) => normalizeRole(t)))
      for (const u of activeUsers) {
        if (wanted.has(normalizeRole(u.role))) recipients.add(refId(u))
      }
      return Array.from(recipients)
    }

    if (spec.targetType === 'department') {
      const progIdsInDept = new Set(
        programs.filter((p: any) => targets.includes(refId(p.department))).map((p: any) => refId(p))
      )
      const deptNames = new Set(
        depts.filter((d: any) => targets.includes(refId(d))).map((d: any) => String(d.name).toLowerCase())
      )

      for (const enr of enrollments) {
        if (progIdsInDept.has(refId(enr.program))) recipients.add(refId(enr.student))
      }
      for (const u of activeUsers) {
        if (
          spec.recipientRoleFilter !== 'student' &&
          deptNames.has(String(u.department || '').toLowerCase())
        ) {
          recipients.add(refId(u))
        }
      }
      return Array.from(recipients)
    }

    if (spec.targetType === 'program') {
      for (const enr of enrollments) {
        if (targets.includes(refId(enr.program))) recipients.add(refId(enr.student))
      }
      return Array.from(recipients)
    }

    if (spec.targetType === 'semester') {
      for (const enr of enrollments) {
        if (targets.includes(refId(enr.semester))) recipients.add(refId(enr.student))
      }
      return Array.from(recipients)
    }

    if (spec.targetType === 'class') {
      const secUpper = spec.targetSection ? spec.targetSection.toUpperCase() : ''
      for (const enr of enrollments) {
        const progMatch = targets.length === 0 || targets.includes(refId(enr.program))
        const secMatch = !secUpper || String(enr.section || '').toUpperCase() === secUpper
        if (progMatch && secMatch) recipients.add(refId(enr.student))
      }
      return Array.from(recipients)
    }

    if (spec.targetType === 'subject') {
      for (const subId of targets) {
        const sub = subjects.find((s: any) => refId(s) === subId)
        if (!sub) continue
        const secFilter = spec.targetSection ? spec.targetSection.toUpperCase() : null
        for (const enr of enrollments) {
          if (refId(enr.program) === refId(sub.program) && refId(enr.semester) === refId(sub.semester)) {
            if (!secFilter || String(enr.section || '').toUpperCase() === secFilter) {
              recipients.add(refId(enr.student))
            }
          }
        }
      }
      return Array.from(recipients)
    }

    return []
  },

  async sendTargetedBatch(params: {
    actor: { userId: string; role: string }
    title: string
    message: string
    category: NotificationCategory
    priority?: NotificationPriority
    targetType: AnnouncementTargetType | 'user'
    targetIds?: string[]
    targetSection?: string | null
    recipientRoleFilter?: 'all' | 'student' | 'faculty'
    actionUrl?: string | null
    dedupePrefix?: string | null
    confirmUniversityWide?: boolean
    requestedChannels?: DeliveryChannel[]
  }) {
    const role = normalizeRole(params.actor.role)
    if (role !== 'admin' && role !== 'faculty') {
      throw new AppValidationError('Forbidden: Only faculty or admins can dispatch batch notifications.', 403)
    }

    if (params.targetType === 'university' && !params.confirmUniversityWide) {
      throw new AppValidationError(
        'Confirmation is required before broadcasting a university-wide notification.',
        400
      )
    }

    const recipientIds = await this.resolveTargetRecipients(
      {
        targetType: params.targetType,
        targetIds: params.targetIds,
        targetSection: params.targetSection,
        recipientRoleFilter: params.recipientRoleFilter,
      },
      params.actor
    )

    const results = []
    for (const rid of recipientIds) {
      const out = await this.createAndDispatch({
        recipientId: rid,
        title: params.title,
        message: params.message,
        category: params.category,
        priority: params.priority || 'normal',
        actionUrl: params.actionUrl || null,
        dedupeKey: params.dedupePrefix ? `${params.dedupePrefix}:${rid}` : null,
        requestedChannels: params.requestedChannels,
      })
      results.push(out)
    }

    await auditService.log({
      actorId: params.actor.userId,
      actorRole: params.actor.role,
      action: 'NOTIFICATION_BROADCAST',
      targetEntity: 'NotificationBatch',
      afterValue: {
        title: params.title,
        targetType: params.targetType,
        targetCount: recipientIds.length,
        sentCount: results.filter((r) => !r.skippedDuplicate && !r.skippedByPreference).length,
      },
      outcome: 'success',
      reason: `Batch notification broadcast to ${params.targetType}`,
    })

    await attendanceEngine.recordAudit({
      actorId: params.actor.userId,
      action: 'NOTIFICATION_BATCH_SENT',
      newValue: {
        title: params.title,
        targetType: params.targetType,
        targetCount: recipientIds.length,
        sentCount: results.filter((r) => !r.skippedDuplicate && !r.skippedByPreference).length,
      },
      reason: `Batch notification sent to ${params.targetType}`,
    })

    return {
      totalResolvedRecipients: recipientIds.length,
      dispatchedCount: results.filter((r) => r.notification !== null).length,
      skippedByPreference: results.filter((r) => (r as any).skippedByPreference).length,
      skippedDuplicates: results.filter((r) => r.skippedDuplicate).length,
    }
  },

  async listUserNotifications(
    userId: string,
    query: {
      category?: string
      read?: 'true' | 'false'
      archived?: 'true' | 'false'
      search?: string
      sort?: 'newest' | 'oldest'
      page?: number
      limit?: number
    } = {}
  ) {
    const page = Math.max(1, query.page || 1)
    const limit = Math.min(100, Math.max(1, query.limit || 25))
    const sortDir = query.sort === 'oldest' ? 1 : -1
    const showArchived = query.archived === 'true'
    const now = new Date()

    if (isDbConnected()) {
      const q: any = {
        recipientId: userId,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      }
      q.archivedAt = showArchived ? { $ne: null } : null
      if (query.category && query.category !== 'ALL') q.category = query.category
      if (query.read === 'true') q.readAt = { $ne: null }
      if (query.read === 'false') q.readAt = null
      if (query.search?.trim()) {
        const rx = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
        q.$and = [{ $or: [{ title: rx }, { message: rx }] }]
      }

      const [total, items] = await Promise.all([
        NotificationModel.countDocuments(q),
        NotificationModel.find(q)
          .sort({ createdAt: sortDir })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
      ])

      return {
        items,
        unreadCount: await this.getUnreadCount(userId),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      }
    }

    let items = phase5Store.notifications.filter(
      (n) =>
        n.recipientId === userId &&
        (!n.expiresAt || new Date(n.expiresAt).getTime() > now.getTime()) &&
        (showArchived ? Boolean(n.archivedAt) : !n.archivedAt)
    )

    if (query.category && query.category !== 'ALL') {
      items = items.filter((n) => n.category === query.category)
    }
    if (query.read === 'true') items = items.filter((n) => Boolean(n.readAt))
    if (query.read === 'false') items = items.filter((n) => !n.readAt)
    if (query.search?.trim()) {
      const s = query.search.trim().toLowerCase()
      items = items.filter(
        (n) => n.title.toLowerCase().includes(s) || n.message.toLowerCase().includes(s)
      )
    }

    items.sort((a, b) =>
      sortDir === 1
        ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )

    const total = items.length
    const paged = items.slice((page - 1) * limit, page * limit)

    return {
      items: paged,
      unreadCount: await this.getUnreadCount(userId),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    }
  },

  async getById(id: string, userId: string, role: string) {
    let doc: any = null
    if (isDbConnected()) doc = await NotificationModel.findById(id).lean()
    else doc = phase5Store.notifications.find((n) => n._id === id || n.id === id) || null

    if (!doc) throw new AppValidationError('Notification not found.', 404)
    if (String(doc.recipientId) !== userId && normalizeRole(role) !== 'admin') {
      throw new AppValidationError('Forbidden: You cannot inspect another user notification.', 403)
    }
    return doc
  },

  async markAsRead(id: string, userId: string) {
    const readAt = new Date()
    if (isDbConnected()) {
      const found = await NotificationModel.findById(id)
      if (!found) throw new AppValidationError('Notification not found.', 404)
      if (String(found.recipientId) !== userId) {
        throw new AppValidationError('Forbidden: Cannot update another user notification.', 403)
      }
      found.readAt = found.readAt || readAt
      await found.save()
      const unreadCount = await this.getUnreadCount(userId)
      emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount })
      return { notification: found.toJSON(), unreadCount }
    }

    const idx = phase5Store.notifications.findIndex((n) => n._id === id || n.id === id)
    if (idx === -1) throw new AppValidationError('Notification not found.', 404)
    if (phase5Store.notifications[idx].recipientId !== userId) {
      throw new AppValidationError('Forbidden: Cannot update another user notification.', 403)
    }
    phase5Store.notifications[idx].readAt = phase5Store.notifications[idx].readAt || readAt
    const unreadCount = await this.getUnreadCount(userId)
    emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount })
    return { notification: phase5Store.notifications[idx], unreadCount }
  },

  async markAllRead(userId: string) {
    const now = new Date()
    if (isDbConnected()) {
      await NotificationModel.updateMany(
        { recipientId: userId, readAt: null, archivedAt: null },
        { $set: { readAt: now } }
      )
    } else {
      for (const n of phase5Store.notifications) {
        if (n.recipientId === userId && !n.readAt && !n.archivedAt) {
          n.readAt = now
        }
      }
    }

    emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount: 0 })
    return { unreadCount: 0 }
  },

  async archiveNotification(id: string, userId: string) {
    const now = new Date()
    if (isDbConnected()) {
      const found = await NotificationModel.findById(id)
      if (!found) throw new AppValidationError('Notification not found.', 404)
      if (String(found.recipientId) !== userId) {
        throw new AppValidationError('Forbidden: Cannot archive another user notification.', 403)
      }
      found.archivedAt = now
      await found.save()
      const unreadCount = await this.getUnreadCount(userId)
      emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount })
      return { archived: true, unreadCount }
    }

    const idx = phase5Store.notifications.findIndex((n) => n._id === id || n.id === id)
    if (idx === -1) throw new AppValidationError('Notification not found.', 404)
    if (phase5Store.notifications[idx].recipientId !== userId) {
      throw new AppValidationError('Forbidden: Cannot archive another user notification.', 403)
    }
    phase5Store.notifications[idx].archivedAt = now
    const unreadCount = await this.getUnreadCount(userId)
    emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount })
    return { archived: true, unreadCount }
  },

  async deleteNotification(id: string, userId: string) {
    if (isDbConnected()) {
      const found = await NotificationModel.findById(id)
      if (!found) throw new AppValidationError('Notification not found.', 404)
      if (String(found.recipientId) !== userId) {
        throw new AppValidationError('Forbidden: Cannot delete another user notification.', 403)
      }
      await NotificationModel.deleteOne({ _id: id })
      const unreadCount = await this.getUnreadCount(userId)
      emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount })
      return { deleted: true, unreadCount }
    }

    const idx = phase5Store.notifications.findIndex((n) => n._id === id || n.id === id)
    if (idx === -1) throw new AppValidationError('Notification not found.', 404)
    if (phase5Store.notifications[idx].recipientId !== userId) {
      throw new AppValidationError('Forbidden: Cannot delete another user notification.', 403)
    }
    phase5Store.notifications.splice(idx, 1)
    const unreadCount = await this.getUnreadCount(userId)
    emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount })
    return { deleted: true, unreadCount }
  },

  async clearUserHistory(userId: string) {
    if (isDbConnected()) {
      await NotificationModel.deleteMany({ recipientId: userId })
    } else {
      phase5Store.notifications = phase5Store.notifications.filter((n) => n.recipientId !== userId)
    }
    emitNotificationRoom(`user:${userId}`, 'notification:unread_count', { unreadCount: 0 })
    return { cleared: true, unreadCount: 0 }
  },

  // ─── Scheduled Notification Batch Queue ─────────────────────────────────────
  async scheduleBatch(params: {
    actor: { userId: string; role: string }
    title: string
    message: string
    category: NotificationCategory
    priority?: NotificationPriority
    targetType: AnnouncementTargetType
    targetIds?: string[]
    targetSection?: string | null
    actionUrl?: string | null
    scheduledFor: string | Date
  }) {
    const dt = new Date(params.scheduledFor)
    if (Number.isNaN(dt.getTime())) {
      throw new AppValidationError('Invalid scheduledFor timestamp.', 400)
    }

    const job = {
      id: `sched-${uuidv4().slice(0, 8)}`,
      createdBy: params.actor.userId,
      title: sanitizePlainText(params.title, 180),
      message: sanitizePlainText(params.message, 2000),
      category: params.category,
      priority: params.priority || 'normal',
      targetType: params.targetType,
      targetIds: params.targetIds || [],
      targetSection: params.targetSection || null,
      actionUrl: params.actionUrl || null,
      scheduledFor: dt,
      status: 'scheduled' as const,
      createdAt: new Date(),
      sentAt: null,
    }

    phase5Store.scheduledBatches.unshift(job)
    await auditService.log({
      actorId: params.actor.userId,
      actorRole: params.actor.role,
      action: 'NOTIFICATION_SCHEDULED',
      targetEntity: 'NotificationBatch',
      targetId: job.id,
      afterValue: { title: job.title, targetType: job.targetType, scheduledFor: dt.toISOString() },
      outcome: 'success',
      reason: `Scheduled notification batch for ${job.targetType}`,
    })

    await attendanceEngine.recordAudit({
      actorId: params.actor.userId,
      action: 'NOTIFICATION_SCHEDULED',
      newValue: { jobId: job.id, title: job.title, scheduledFor: dt.toISOString() },
      reason: `Scheduled batch notification for ${job.targetType}`,
    })
    return job
  },

  async listScheduledBatches() {
    return phase5Store.scheduledBatches
  },

  async updateScheduledBatch(
    id: string,
    updates: Partial<{ title: string; message: string; scheduledFor: string; priority: NotificationPriority; status: 'scheduled' | 'cancelled' }>
  ) {
    const idx = phase5Store.scheduledBatches.findIndex((j) => j.id === id)
    if (idx === -1) throw new AppValidationError('Scheduled notification not found.', 404)
    const job = phase5Store.scheduledBatches[idx]
    if (job.status === 'sent') {
      throw new AppValidationError('Cannot modify a scheduled notification that has already been sent.', 400)
    }
    if (updates.title) job.title = sanitizePlainText(updates.title, 180)
    if (updates.message) job.message = sanitizePlainText(updates.message, 2000)
    if (updates.scheduledFor) {
      const dt = new Date(updates.scheduledFor)
      if (Number.isNaN(dt.getTime())) throw new AppValidationError('Invalid scheduledFor date.', 400)
      job.scheduledFor = dt
    }
    if (updates.priority) job.priority = updates.priority
    if (updates.status) job.status = updates.status
    return job
  },

  async cancelScheduledBatch(id: string) {
    return await this.updateScheduledBatch(id, { status: 'cancelled' })
  },

  async processDueScheduledJobs() {
    const now = Date.now()
    let dispatchedJobs = 0

    for (const job of phase5Store.scheduledBatches) {
      if (job.status === 'scheduled' && new Date(job.scheduledFor).getTime() <= now) {
        job.status = 'sent'
        job.sentAt = new Date()
        await this.sendTargetedBatch({
          actor: { userId: job.createdBy, role: 'admin' },
          title: job.title,
          message: job.message,
          category: job.category as NotificationCategory,
          priority: job.priority,
          targetType: job.targetType as AnnouncementTargetType,
          targetIds: job.targetIds,
          targetSection: job.targetSection,
          actionUrl: job.actionUrl,
          confirmUniversityWide: true,
          dedupePrefix: `schedjob:${job.id}`,
        })
        dispatchedJobs++
      }
    }

    // Also promote due scheduled Announcements to published
    const dueAnns = isDbConnected()
      ? await AnnouncementModel.find({ status: 'scheduled', publishAt: { $lte: new Date() } }).lean()
      : phase5Store.announcements.filter(
          (a) => a.status === 'scheduled' && new Date(a.publishAt).getTime() <= now
        )

    for (const ann of dueAnns) {
      const aid = refId(ann)
      if (isDbConnected()) {
        await AnnouncementModel.findByIdAndUpdate(aid, { $set: { status: 'published' } })
      } else {
        ann.status = 'published'
        ann.updatedAt = new Date()
      }
      await this.sendTargetedBatch({
        actor: { userId: refId(ann.createdBy), role: 'admin' },
        title: `Announcement: ${ann.title}`,
        message: sanitizePlainText(ann.content, 240),
        category: 'university_announcement',
        priority: ann.priority || 'normal',
        targetType: ann.targetType,
        targetIds: ann.targetIds || [],
        targetSection: ann.targetSection,
        actionUrl: `/student/announcements`,
        confirmUniversityWide: true,
        dedupePrefix: `ann:${aid}`,
      })
      dispatchedJobs++
    }

    return { processedJobs: dispatchedJobs }
  },

  // ─── Admin Delivery & Engagement Analytics (Real Data Only) ─────────────────
  async getAdminAnalytics() {
    const [notifs, deliveries, announcements, users, enrollments, progs, depts] = await Promise.all([
      isDbConnected() ? NotificationModel.find().lean() : Promise.resolve([...phase5Store.notifications]),
      notificationChannelsService.listDeliveries({ limit: 500 }),
      isDbConnected() ? AnnouncementModel.find().lean() : Promise.resolve([...phase5Store.announcements]),
      userService.getAllUsersRaw(),
      academicService.listEnrollments({ status: 'active' }),
      academicService.listPrograms({}),
      academicService.listDepartments({}),
    ])

    const totalNotifications = notifs.length
    const readCount = notifs.filter((n: any) => Boolean(n.readAt)).length
    const unreadCount = totalNotifications - readCount
    const readRate = totalNotifications > 0 ? Number(((readCount / totalNotifications) * 100).toFixed(1)) : 0

    const deliveredCount = deliveries.filter((d: any) => d.status === 'delivered' || d.status === 'sent').length
    const failedCount = deliveries.filter((d: any) => d.status === 'failed').length
    const retriedCount = deliveries.filter((d: any) => d.status === 'retried' || d.attempts > 1).length
    const successRate =
      deliveries.length > 0 ? Number(((deliveredCount / deliveries.length) * 100).toFixed(1)) : 100

    // Active categories breakdown
    const catMap = new Map<string, number>()
    for (const n of notifs) {
      catMap.set(n.category, (catMap.get(n.category) || 0) + 1)
    }
    const categoryBreakdown = Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)

    // Daily & Weekly trends (derived from actual notification timestamps)
    const dayMap = new Map<string, { date: string; sent: number; read: number }>()
    const weekMap = new Map<string, { week: string; sent: number; read: number }>()
    for (const n of notifs) {
      const dt = new Date(n.createdAt)
      const dKey = dt.toISOString().slice(0, 10)
      if (!dayMap.has(dKey)) dayMap.set(dKey, { date: dKey, sent: 0, read: 0 })
      const entry = dayMap.get(dKey)!
      entry.sent++
      if (n.readAt) entry.read++

      // ISO week bucket YYYY-Www
      const jan4 = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4))
      const dayNum = Math.floor((dt.getTime() - jan4.getTime()) / 86400000) + 1
      const weekNum = Math.max(1, Math.ceil((dayNum + jan4.getUTCDay()) / 7))
      const wKey = `${dt.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`
      if (!weekMap.has(wKey)) weekMap.set(wKey, { week: wKey, sent: 0, read: 0 })
      const wEntry = weekMap.get(wKey)!
      wEntry.sent++
      if (n.readAt) wEntry.read++
    }
    const dailyTrends = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date))
    const weeklyTrends = Array.from(weekMap.values()).sort((a, b) => a.week.localeCompare(b.week))

    // Department engagement
    const userDeptMap = new Map<string, string>()
    const progDeptMap = new Map(progs.map((p: any) => [refId(p), refId(p.department)]))
    const deptNameMap = new Map(depts.map((d: any) => [refId(d), d.name]))
    for (const enr of enrollments) {
      const did = progDeptMap.get(refId(enr.program))
      if (did) userDeptMap.set(refId(enr.student), deptNameMap.get(did) || did)
    }
    for (const u of users) {
      if (!userDeptMap.has(refId(u)) && u.department) userDeptMap.set(refId(u), u.department)
    }

    const deptEngagementMap = new Map<string, { department: string; sent: number; read: number }>()
    for (const n of notifs) {
      const dName = userDeptMap.get(String(n.recipientId)) || 'Campus Wide / Other'
      if (!deptEngagementMap.has(dName)) deptEngagementMap.set(dName, { department: dName, sent: 0, read: 0 })
      const de = deptEngagementMap.get(dName)!
      de.sent++
      if (n.readAt) de.read++
    }
    const departmentEngagement = Array.from(deptEngagementMap.values()).map((d) => ({
      ...d,
      readRate: d.sent > 0 ? Number(((d.read / d.sent) * 100).toFixed(1)) : 0,
    }))

    // Announcement engagement
    const publishedAnns = announcements.filter((a: any) => a.status === 'published')
    const announcementEngagement = publishedAnns.map((a: any) => ({
      announcementId: refId(a),
      title: a.title,
      targetType: a.targetType,
      acknowledgements: (a.acknowledgedBy || []).length,
    }))

    return {
      kpis: {
        totalNotificationsSent: totalNotifications,
        deliveryLogsCount: deliveries.length,
        successfulDeliveryRate: successRate,
        failedDeliveryCount: failedCount,
        retriedCount,
        readCount,
        unreadCount,
        readRate,
        publishedAnnouncements: publishedAnns.length,
        scheduledCount: phase5Store.scheduledBatches.filter((j) => j.status === 'scheduled').length,
      },
      providerStatus: notificationChannelsService.getProviderConfigStatus(),
      categoryBreakdown,
      dailyTrends,
      weeklyTrends,
      departmentEngagement,
      announcementEngagement,
      recentDeliveries: deliveries.slice(0, 20),
    }
  },
}
