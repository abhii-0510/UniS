import { Response } from 'express'
import { z } from 'zod'
import { AuthenticatedRequest } from '../../middleware/auth.middleware'
import { AppValidationError } from '../../services/academicService'
import { notificationService } from './notification.service'
import { announcementService } from './announcement.service'
import { preferencesService } from './preferences.service'
import { notificationChannelsService } from './notificationChannels.service'
import { smartReminderService } from './smartReminder.service'
import { correctionRequestService } from './correctionRequest.service'

function actorOf(req: AuthenticatedRequest) {
  return { userId: req.user!.userId, role: req.user!.role }
}

function sendErr(res: Response, err: any) {
  const status = err instanceof AppValidationError ? err.statusCode : 500
  return res.status(status).json({
    success: false,
    message: err?.message || 'Notification operation failed',
  })
}

export const notificationController = {
  // ─── User Notifications ─────────────────────────────────────────────────────
  async listMyNotifications(req: AuthenticatedRequest, res: Response) {
    try {
      const q = req.query
      const result = await notificationService.listUserNotifications(req.user!.userId, {
        category: typeof q.category === 'string' ? q.category : undefined,
        read: q.read === 'true' || q.read === 'false' ? q.read : undefined,
        archived: q.archived === 'true' || q.archived === 'false' ? q.archived : undefined,
        search: typeof q.search === 'string' ? q.search : undefined,
        sort: q.sort === 'oldest' ? 'oldest' : 'newest',
        page: q.page ? parseInt(String(q.page), 10) : 1,
        limit: q.limit ? parseInt(String(q.limit), 10) : 25,
      })
      return res.json({ success: true, data: result.items, unreadCount: result.unreadCount, pagination: result.pagination })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async getUnreadCount(req: AuthenticatedRequest, res: Response) {
    try {
      const unreadCount = await notificationService.getUnreadCount(req.user!.userId)
      return res.json({ success: true, data: { unreadCount } })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async getNotificationById(req: AuthenticatedRequest, res: Response) {
    try {
      const doc = await notificationService.getById(req.params.id, req.user!.userId, req.user!.role)
      return res.json({ success: true, data: doc })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async markRead(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await notificationService.markAsRead(req.params.id, req.user!.userId)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async markAllRead(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await notificationService.markAllRead(req.user!.userId)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async archiveNotification(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await notificationService.archiveNotification(req.params.id, req.user!.userId)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async deleteNotification(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await notificationService.deleteNotification(req.params.id, req.user!.userId)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async clearHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await notificationService.clearUserHistory(req.user!.userId)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  // ─── Faculty Class Notification Send ────────────────────────────────────────
  async facultySendToClass(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        title: z.string().min(2).max(180),
        message: z.string().min(2).max(2000),
        targetType: z.enum(['subject', 'class']),
        targetIds: z.array(z.string()).optional(),
        targetSection: z.string().optional(),
        priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
        category: z
          .enum([
            'academic_reminder',
            'class_starting_soon',
            'class_cancelled_rescheduled',
            'low_attendance_warning',
            'admin_update',
          ])
          .optional(),
        actionUrl: z.string().optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid faculty notification payload.', 400, parsed.error.flatten())
      }

      const out = await notificationService.sendTargetedBatch({
        actor: actorOf(req),
        title: parsed.data.title,
        message: parsed.data.message,
        category: parsed.data.category || 'academic_reminder',
        priority: parsed.data.priority || 'normal',
        targetType: parsed.data.targetType,
        targetIds: parsed.data.targetIds || [],
        targetSection: parsed.data.targetSection || null,
        actionUrl: parsed.data.actionUrl || '/student/notifications',
      })
      return res.status(201).json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  // ─── Correction Requests ────────────────────────────────────────────────────
  async submitCorrectionRequest(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        sessionId: z.string().min(1),
        requestedStatus: z.enum(['present', 'late', 'excused']).optional(),
        reason: z.string().min(3).max(500),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('sessionId and reason (min 3 chars) are required.', 400)
      }
      const created = await correctionRequestService.submitRequest({
        studentId: req.user!.userId,
        sessionId: parsed.data.sessionId,
        requestedStatus: parsed.data.requestedStatus,
        reason: parsed.data.reason,
      })
      return res.status(201).json({ success: true, data: created })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async listCorrectionRequests(req: AuthenticatedRequest, res: Response) {
    try {
      const items = await correctionRequestService.listRequests(actorOf(req))
      return res.json({ success: true, data: items })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async resolveCorrectionRequest(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        decision: z.enum(['approved', 'rejected']),
        resolutionNote: z.string().max(300).optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) throw new AppValidationError('Invalid resolution decision.', 400)
      const updated = await correctionRequestService.resolveRequest({
        requestId: req.params.id,
        decision: parsed.data.decision,
        resolutionNote: parsed.data.resolutionNote,
        actor: actorOf(req),
      })
      return res.json({ success: true, data: updated })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  // ─── Announcements ──────────────────────────────────────────────────────────
  async listAnnouncements(req: AuthenticatedRequest, res: Response) {
    try {
      const q = req.query
      const list = await announcementService.listAnnouncements(actorOf(req), {
        search: typeof q.search === 'string' ? q.search : undefined,
        targetType: typeof q.targetType === 'string' ? q.targetType : undefined,
        status: typeof q.status === 'string' ? q.status : undefined,
        pinnedOnly: q.pinned === 'true',
      })
      return res.json({ success: true, data: list })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async getAnnouncement(req: AuthenticatedRequest, res: Response) {
    try {
      const doc = await announcementService.getAnnouncementById(req.params.id, actorOf(req))
      return res.json({ success: true, data: doc })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async createAnnouncement(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        title: z.string().min(2).max(200),
        content: z.string().min(2).max(8000),
        targetType: z.enum(['university', 'department', 'program', 'semester', 'class', 'subject', 'role']),
        targetIds: z.array(z.string()).optional(),
        targetSection: z.string().nullable().optional(),
        priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
        category: z.string().optional(),
        pinned: z.boolean().optional(),
        attachments: z.array(z.object({ name: z.string(), url: z.string(), mimeType: z.string().optional() })).optional(),
        publishAt: z.string().optional(),
        expiresAt: z.string().nullable().optional(),
        status: z.enum(['draft', 'scheduled', 'published', 'cancelled']).optional(),
        confirmUniversityWide: z.boolean().optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid announcement data.', 400, parsed.error.flatten())
      }
      const created = await announcementService.createAnnouncement(actorOf(req), parsed.data)
      return res.status(201).json({ success: true, data: created })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async updateAnnouncement(req: AuthenticatedRequest, res: Response) {
    try {
      const updated = await announcementService.updateAnnouncement(req.params.id, actorOf(req), req.body)
      return res.json({ success: true, data: updated })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async deleteAnnouncement(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await announcementService.deleteAnnouncement(req.params.id, actorOf(req))
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async acknowledgeAnnouncement(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await announcementService.acknowledgeAnnouncement(req.params.id, req.user!.userId)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  // ─── Preferences & Browser Push Subscription ────────────────────────────────
  async getPreferences(req: AuthenticatedRequest, res: Response) {
    try {
      const prefs = await preferencesService.getSanitizedPreferences(req.user!.userId)
      return res.json({
        success: true,
        data: prefs,
        providerStatus: notificationChannelsService.getProviderConfigStatus(),
      })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async updatePreferences(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        categoryPreferences: z
          .object({
            attendance: z.boolean().optional(),
            academic: z.boolean().optional(),
            timetable: z.boolean().optional(),
            announcements: z.boolean().optional(),
            aiReminders: z.boolean().optional(),
          })
          .optional(),
        channelPreferences: z
          .object({
            inApp: z.boolean().optional(),
            email: z.boolean().optional(),
            push: z.boolean().optional(),
            sms: z.boolean().optional(),
          })
          .optional(),
        quietHours: z
          .object({
            enabled: z.boolean().optional(),
            start: z.string().optional(),
            end: z.string().optional(),
          })
          .optional(),
        digestFrequency: z.enum(['immediate', 'daily', 'weekly', 'disabled_optional']).optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid notification preference payload.', 400, parsed.error.flatten())
      }
      const updated = await preferencesService.updatePreferences(req.user!.userId, parsed.data)
      return res.json({ success: true, data: updated })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async subscribePush(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await preferencesService.registerPushSubscription(req.user!.userId, req.body)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async unsubscribePush(req: AuthenticatedRequest, res: Response) {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : undefined
      const out = await preferencesService.removePushSubscription(req.user!.userId, endpoint)
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  // ─── Admin Notification Management & Analytics ──────────────────────────────
  async getAdminAnalytics(_req: AuthenticatedRequest, res: Response) {
    try {
      const analytics = await notificationService.getAdminAnalytics()
      return res.json({ success: true, data: analytics })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async adminSendNotification(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        title: z.string().min(2).max(180),
        message: z.string().min(2).max(2000),
        category: z.enum([
          'university_announcement',
          'examination_notice',
          'admin_update',
          'academic_reminder',
          'system_security_alert',
          'low_attendance_warning',
          'shortage_prediction',
          'timetable_changed',
        ]),
        priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
        targetType: z.enum(['university', 'department', 'program', 'semester', 'class', 'subject', 'role', 'user']),
        targetIds: z.array(z.string()).optional(),
        targetSection: z.string().nullable().optional(),
        recipientRoleFilter: z.enum(['all', 'student', 'faculty']).optional(),
        actionUrl: z.string().optional(),
        confirmUniversityWide: z.boolean().optional(),
        requestedChannels: z.array(z.enum(['in_app', 'email', 'push', 'sms'])).optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid admin notification request.', 400, parsed.error.flatten())
      }
      const out = await notificationService.sendTargetedBatch({
        actor: actorOf(req),
        ...parsed.data,
      })
      return res.status(201).json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async adminScheduleNotification(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        title: z.string().min(2).max(180),
        message: z.string().min(2).max(2000),
        category: z.enum([
          'university_announcement',
          'examination_notice',
          'admin_update',
          'academic_reminder',
          'timetable_changed',
        ]),
        priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
        targetType: z.enum(['university', 'department', 'program', 'semester', 'class', 'subject', 'role']),
        targetIds: z.array(z.string()).optional(),
        targetSection: z.string().nullable().optional(),
        actionUrl: z.string().optional(),
        scheduledFor: z.string().min(1),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid schedule notification request.', 400, parsed.error.flatten())
      }
      const job = await notificationService.scheduleBatch({
        actor: actorOf(req),
        ...parsed.data,
      })
      return res.status(201).json({ success: true, data: job })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async listScheduled(_req: AuthenticatedRequest, res: Response) {
    try {
      return res.json({ success: true, data: await notificationService.listScheduledBatches() })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async updateScheduled(req: AuthenticatedRequest, res: Response) {
    try {
      const job = await notificationService.updateScheduledBatch(req.params.id, req.body)
      return res.json({ success: true, data: job })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async cancelScheduled(req: AuthenticatedRequest, res: Response) {
    try {
      const job = await notificationService.cancelScheduledBatch(req.params.id)
      return res.json({ success: true, data: job })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async processScheduled(_req: AuthenticatedRequest, res: Response) {
    try {
      const out = await notificationService.processDueScheduledJobs()
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async runSmartReminders(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await smartReminderService.runSmartReminders(actorOf(req))
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },

  async getSmartSuggestions(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await smartReminderService.getSmartSuggestions(actorOf(req))
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendErr(res, err)
    }
  },
}
