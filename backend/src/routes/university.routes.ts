import { Router } from 'express'
import { universityController } from '../controllers/university.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const universityRouter = Router()
universityRouter.get('/overview', authenticate, universityController.getOverview)

export const facultyRouter = Router()
facultyRouter.get('/my/workload', authenticate, requireRole('faculty', 'employee', 'admin'), universityController.getMyWorkload)
facultyRouter.get('/', authenticate, universityController.listFaculty)
facultyRouter.get('/:id', authenticate, requireRole('admin', 'faculty', 'employee'), universityController.getFacultyDetail)
