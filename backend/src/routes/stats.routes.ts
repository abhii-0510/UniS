import { Router } from 'express'
import { statsController } from '../controllers/stats.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const statsRouter = Router()

statsRouter.get('/admin', authenticate, requireRole('admin'), statsController.getAdminStats)
statsRouter.get('/faculty', authenticate, requireRole('faculty', 'employee', 'admin'), statsController.getFacultyStats)
statsRouter.get('/student', authenticate, requireRole('student', 'admin'), statsController.getStudentStats)
