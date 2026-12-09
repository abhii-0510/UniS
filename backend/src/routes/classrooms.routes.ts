import { Router } from 'express'
import { classroomsController } from '../controllers/classrooms.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const classroomsRouter = Router()

classroomsRouter.get('/', authenticate, classroomsController.list)
classroomsRouter.get('/:id', authenticate, classroomsController.getOne)
classroomsRouter.post('/', authenticate, requireRole('admin'), classroomsController.create)
classroomsRouter.put('/:id', authenticate, requireRole('admin'), classroomsController.update)
classroomsRouter.delete('/:id', authenticate, requireRole('admin'), classroomsController.remove)
