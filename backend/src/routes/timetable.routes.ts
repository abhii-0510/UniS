import { Router } from 'express'
import { timetableController } from '../controllers/timetable.controller'
import { authenticate, requireRole } from '../middleware/auth.middleware'

export const timetableRouter = Router()

timetableRouter.get('/my', authenticate, timetableController.getMy)
timetableRouter.get('/conflicts', authenticate, requireRole('admin'), timetableController.scanConflicts)
timetableRouter.post('/check-conflicts', authenticate, requireRole('admin'), timetableController.checkConflicts)
timetableRouter.get('/', authenticate, timetableController.list)
timetableRouter.post('/', authenticate, requireRole('admin'), timetableController.create)
timetableRouter.put('/:id', authenticate, requireRole('admin'), timetableController.update)
timetableRouter.delete('/:id', authenticate, requireRole('admin'), timetableController.remove)
