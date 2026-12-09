import { Router } from 'express'
import { departmentsController } from '../controllers/departments.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const departmentsRouter = Router()

departmentsRouter.get('/', authenticate, departmentsController.list)
departmentsRouter.get('/:id', authenticate, departmentsController.getOne)
departmentsRouter.post('/', authenticate, requireRole('admin'), departmentsController.create)
departmentsRouter.put('/:id', authenticate, requireRole('admin'), departmentsController.update)
departmentsRouter.patch('/:id/status', authenticate, requireRole('admin'), departmentsController.toggleStatus)
departmentsRouter.delete('/:id', authenticate, requireRole('admin'), departmentsController.remove)
