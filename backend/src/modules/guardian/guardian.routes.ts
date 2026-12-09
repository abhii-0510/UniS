import { Router } from 'express'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { guardianController as ctrl } from './guardian.controller'

export const guardianRouter = Router()
guardianRouter.use(authenticate, requireRole('guardian', 'admin'))
guardianRouter.get('/students', ctrl.listLinkedStudents)
guardianRouter.post('/links/request', requireRole('guardian'), ctrl.requestLink)
guardianRouter.get('/students/:studentId/attendance', ctrl.getStudentAttendance)
guardianRouter.get('/students/:studentId/timetable', ctrl.getStudentTimetable)
guardianRouter.get('/announcements', ctrl.getAnnouncements)

export const studentGuardianRouter = Router()
studentGuardianRouter.use(authenticate, requireRole('student'))
studentGuardianRouter.get('/', ctrl.listStudentLinks)
studentGuardianRouter.post('/:id/consent', ctrl.studentConsentDecision)

export const adminGuardianRouter = Router()
adminGuardianRouter.use(authenticate, requireRole('admin'))
adminGuardianRouter.get('/', ctrl.adminOverview)
adminGuardianRouter.patch('/:id/verify', ctrl.adminVerifyGuardian)
adminGuardianRouter.patch('/links/:id/authorize', ctrl.adminAuthorizeLink)
adminGuardianRouter.post('/links/:id/revoke', ctrl.adminRevokeLink)
