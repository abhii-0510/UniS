import { Router } from 'express'
import { enrollmentsController } from '../controllers/enrollments.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const enrollmentsRouter = Router()

enrollmentsRouter.get('/my', authenticate, requireRole('student', 'admin'), enrollmentsController.getMy)
enrollmentsRouter.get('/students', authenticate, requireRole('admin', 'faculty', 'employee'), enrollmentsController.listStudents)
enrollmentsRouter.get('/', authenticate, requireRole('admin', 'faculty', 'employee'), enrollmentsController.list)
enrollmentsRouter.post('/', authenticate, requireRole('admin'), enrollmentsController.create)
enrollmentsRouter.put('/:id', authenticate, requireRole('admin'), enrollmentsController.update)
enrollmentsRouter.patch('/:id/transfer', authenticate, requireRole('admin'), enrollmentsController.transferSection)
enrollmentsRouter.delete('/:id', authenticate, requireRole('admin'), enrollmentsController.remove)
