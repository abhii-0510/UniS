import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { reportingController as ctrl } from './reporting.controller'

export const reportingRouter = Router()

const exportLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  message: { success: false, message: 'Too many report export requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
})

reportingRouter.use(authenticate)

reportingRouter.get('/attendance', ctrl.getAttendance)
reportingRouter.get('/student/:studentId', ctrl.getStudentReport)
reportingRouter.get('/faculty/:facultyId', requireRole('faculty', 'employee', 'admin'), ctrl.getFacultyReport)
reportingRouter.get('/department/:departmentId', requireRole('admin'), ctrl.getDepartmentReport)
reportingRouter.get('/university', requireRole('admin'), ctrl.getUniversityReport)

reportingRouter.post('/export', exportLimiter, ctrl.exportReport)
reportingRouter.get('/history', ctrl.listHistory)
reportingRouter.get('/history/:id', ctrl.getReport)
reportingRouter.get('/history/:id/download', ctrl.downloadReport)

reportingRouter.get('/configs', ctrl.listConfigs)
reportingRouter.post('/configs', ctrl.createConfig)
reportingRouter.delete('/configs/:id', ctrl.deleteConfig)
