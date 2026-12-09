import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { notificationController as ctrl } from './notification.controller'

const sendLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  message: { success: false, message: 'Too many notification dispatch requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
})

// ─── /api/notifications ───────────────────────────────────────────────────────
export const notificationsRouter = Router()
notificationsRouter.use(authenticate)
notificationsRouter.get('/', ctrl.listMyNotifications)
notificationsRouter.get('/unread-count', ctrl.getUnreadCount)
notificationsRouter.patch('/read-all', ctrl.markAllRead)
notificationsRouter.delete('/clear', ctrl.clearHistory)
notificationsRouter.get('/:id', ctrl.getNotificationById)
notificationsRouter.patch('/:id/read', ctrl.markRead)
notificationsRouter.patch('/:id/archive', ctrl.archiveNotification)
notificationsRouter.delete('/:id', ctrl.deleteNotification)

// ─── /api/announcements ───────────────────────────────────────────────────────
export const announcementsRouter = Router()
announcementsRouter.use(authenticate)
announcementsRouter.get('/', ctrl.listAnnouncements)
announcementsRouter.get('/:id', ctrl.getAnnouncement)
announcementsRouter.post('/', requireRole('admin', 'faculty', 'employee'), sendLimiter, ctrl.createAnnouncement)
announcementsRouter.put('/:id', requireRole('admin', 'faculty', 'employee'), ctrl.updateAnnouncement)
announcementsRouter.delete('/:id', requireRole('admin', 'faculty', 'employee'), ctrl.deleteAnnouncement)
announcementsRouter.post('/:id/acknowledge', ctrl.acknowledgeAnnouncement)

// ─── /api/notification-preferences ────────────────────────────────────────────
export const notificationPreferencesRouter = Router()
notificationPreferencesRouter.use(authenticate)
notificationPreferencesRouter.get('/', ctrl.getPreferences)
notificationPreferencesRouter.put('/', ctrl.updatePreferences)
notificationPreferencesRouter.post('/push-subscribe', ctrl.subscribePush)
notificationPreferencesRouter.delete('/push-unsubscribe', ctrl.unsubscribePush)

// ─── /api/faculty/notifications ───────────────────────────────────────────────
export const facultyNotificationsRouter = Router()
facultyNotificationsRouter.use(authenticate, requireRole('faculty', 'employee', 'admin'))
facultyNotificationsRouter.post('/send', sendLimiter, ctrl.facultySendToClass)

// ─── /api/admin/notifications ─────────────────────────────────────────────────
export const adminNotificationsRouter = Router()
adminNotificationsRouter.use(authenticate, requireRole('admin'))
adminNotificationsRouter.get('/analytics', ctrl.getAdminAnalytics)
adminNotificationsRouter.post('/send', sendLimiter, ctrl.adminSendNotification)
adminNotificationsRouter.post('/schedule', sendLimiter, ctrl.adminScheduleNotification)
adminNotificationsRouter.get('/scheduled', ctrl.listScheduled)
adminNotificationsRouter.put('/scheduled/:id', ctrl.updateScheduled)
adminNotificationsRouter.delete('/scheduled/:id', ctrl.cancelScheduled)
adminNotificationsRouter.post('/process-scheduled', ctrl.processScheduled)
adminNotificationsRouter.post('/run-smart-reminders', ctrl.runSmartReminders)
adminNotificationsRouter.get('/smart-suggestions', ctrl.getSmartSuggestions)

// ─── Correction Requests (/api/attendance/correction-requests) ────────────────
export const correctionRequestsRouter = Router()
correctionRequestsRouter.use(authenticate)
correctionRequestsRouter.get('/', ctrl.listCorrectionRequests)
correctionRequestsRouter.post('/', requireRole('student', 'admin'), ctrl.submitCorrectionRequest)
correctionRequestsRouter.patch('/:id/resolve', requireRole('faculty', 'employee', 'admin'), ctrl.resolveCorrectionRequest)
