import { Router } from 'express'
import { academicYearsController } from '../controllers/academicYears.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const academicYearsRouter = Router()

academicYearsRouter.get('/', authenticate, academicYearsController.list)
academicYearsRouter.get('/:id', authenticate, academicYearsController.getOne)
academicYearsRouter.post('/', authenticate, requireRole('admin'), academicYearsController.create)
academicYearsRouter.put('/:id', authenticate, requireRole('admin'), academicYearsController.update)
academicYearsRouter.patch('/:id/activate', authenticate, requireRole('admin'), academicYearsController.activate)
academicYearsRouter.delete('/:id', authenticate, requireRole('admin'), academicYearsController.remove)
