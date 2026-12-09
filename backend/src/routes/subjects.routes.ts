import { Router } from 'express'
import { subjectsController } from '../controllers/subjects.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const subjectsRouter = Router()

subjectsRouter.get('/my', authenticate, requireRole('faculty', 'employee', 'admin'), subjectsController.getMy)
subjectsRouter.get('/', authenticate, subjectsController.list)
subjectsRouter.get('/:id', authenticate, subjectsController.getOne)
subjectsRouter.post('/', authenticate, requireRole('admin'), subjectsController.create)
subjectsRouter.put('/:id', authenticate, requireRole('admin'), subjectsController.update)
subjectsRouter.patch('/:id/assign-faculty', authenticate, requireRole('admin'), subjectsController.assignFaculty)
subjectsRouter.delete('/:id', authenticate, requireRole('admin'), subjectsController.remove)
