import { Router } from 'express'
import { semestersController } from '../controllers/semesters.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const semestersRouter = Router()

semestersRouter.get('/', authenticate, semestersController.list)
semestersRouter.get('/:id', authenticate, semestersController.getOne)
semestersRouter.post('/', authenticate, requireRole('admin'), semestersController.create)
semestersRouter.put('/:id', authenticate, requireRole('admin'), semestersController.update)
semestersRouter.delete('/:id', authenticate, requireRole('admin'), semestersController.remove)
