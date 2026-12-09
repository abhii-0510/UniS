import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { attendanceEngineController as ctrl } from './attendanceEngine.controller'

export const attendanceRouter = Router()

const verificationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: { success: false, message: 'Too many verification requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
})

attendanceRouter.use(authenticate)

// Sessions
attendanceRouter.post('/sessions', requireRole('faculty', 'employee', 'admin'), ctrl.createSession)
attendanceRouter.get('/sessions', ctrl.listSessions)
attendanceRouter.get('/sessions/:id', ctrl.getSession)
attendanceRouter.post('/sessions/:id/start', requireRole('faculty', 'employee', 'admin'), ctrl.startSession)
attendanceRouter.post('/sessions/:id/pause', requireRole('faculty', 'employee', 'admin'), ctrl.pauseSession)
attendanceRouter.post('/sessions/:id/resume', requireRole('faculty', 'employee', 'admin'), ctrl.resumeSession)
attendanceRouter.post('/sessions/:id/end', requireRole('faculty', 'employee', 'admin'), ctrl.endSession)

// Dynamic QR
attendanceRouter.get('/sessions/:id/qr', requireRole('faculty', 'employee', 'admin'), ctrl.getQR)
attendanceRouter.post('/verify-qr', requireRole('student', 'admin'), verificationLimiter, ctrl.verifyQR)

// Student Verification & History
attendanceRouter.get('/face-status', requireRole('student', 'admin'), ctrl.getFaceStatus)
attendanceRouter.post('/face-enroll', requireRole('student', 'admin'), verificationLimiter, ctrl.enrollFace)
attendanceRouter.post('/verify-face', requireRole('student', 'admin'), verificationLimiter, ctrl.verifyFace)
attendanceRouter.post('/verify-location', requireRole('student', 'admin'), verificationLimiter, ctrl.verifyLocation)
attendanceRouter.post('/mark', requireRole('student', 'admin'), verificationLimiter, ctrl.markAttendance)
attendanceRouter.get('/my-records', requireRole('student', 'admin'), ctrl.getMyRecords)
attendanceRouter.get('/my-summary', requireRole('student', 'admin'), ctrl.getMySummary)

// Faculty Live Monitoring & Corrections
attendanceRouter.get('/sessions/:id/records', requireRole('faculty', 'employee', 'admin'), ctrl.getSessionRecords)
attendanceRouter.post('/manual-mark', requireRole('faculty', 'employee', 'admin'), ctrl.manualMark)
attendanceRouter.patch('/records/:id/correction', requireRole('faculty', 'employee', 'admin'), ctrl.correctRecord)
attendanceRouter.get('/faculty/history', requireRole('faculty', 'employee', 'admin'), ctrl.getFacultyHistory)

// Admin Overview, Reports, Face Management & Audit Logs
attendanceRouter.get('/admin/overview', requireRole('admin'), ctrl.getAdminOverview)
attendanceRouter.get('/admin/reports', requireRole('admin'), ctrl.getAdminReports)
attendanceRouter.get('/admin/audit-logs', requireRole('admin'), ctrl.getAuditLogs)
attendanceRouter.get('/admin/faces/:studentId', requireRole('admin'), ctrl.adminGetStudentFaceStatus)
attendanceRouter.put('/admin/faces/:studentId', requireRole('admin'), ctrl.adminUpdateStudentFace)
attendanceRouter.delete('/admin/faces/:studentId', requireRole('admin'), ctrl.adminResetStudentFace)

// Geofence Policy compatibility
attendanceRouter.get('/geofence', ctrl.getGeofence)
attendanceRouter.put('/geofence', requireRole('admin'), ctrl.updateGeofence)
