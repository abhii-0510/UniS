import { Router } from 'express'
import { programsController } from '../controllers/programs.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const programsRouter = Router()

programsRouter.get('/', authenticate, programsController.list)
programsRouter.get('/:id', authenticate, programsController.getOne)
programsRouter.post('/', authenticate, requireRole('admin'), programsController.create)
programsRouter.put('/:id', authenticate, requireRole('admin'), programsController.update)
programsRouter.delete('/:id', authenticate, requireRole('admin'), programsController.remove)
