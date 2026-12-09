import { Router } from 'express'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { adminOpsController as ctrl } from './adminOps.controller'

export const publicSystemRouter = Router()
publicSystemRouter.get('/public-config', ctrl.getPublicConfig)
publicSystemRouter.get('/universities', ctrl.getUniversities)

export const adminSystemHealthRouter = Router()
adminSystemHealthRouter.use(authenticate, requireRole('admin'))
adminSystemHealthRouter.get('/', ctrl.getSystemHealth)

export const adminJobsRouter = Router()
adminJobsRouter.use(authenticate, requireRole('admin'))
adminJobsRouter.get('/', ctrl.listJobs)
adminJobsRouter.post('/:jobKey/run', ctrl.runJobNow)
adminJobsRouter.patch('/:jobKey', ctrl.updateJob)

export const adminBackupsRouter = Router()
adminBackupsRouter.use(authenticate, requireRole('admin'))
adminBackupsRouter.get('/', ctrl.listBackups)
adminBackupsRouter.post('/', ctrl.createBackup)
adminBackupsRouter.post('/:id/verify', ctrl.verifyBackup)
adminBackupsRouter.post('/:id/restore', ctrl.restoreBackup)
adminBackupsRouter.get('/consistency-check', ctrl.consistencyCheck)
adminBackupsRouter.get('/export-data', ctrl.exportCleanData)
adminBackupsRouter.post('/archive-academic-year/:yearId', ctrl.archiveAcademicYear)

export const adminConfigRouter = Router()
adminConfigRouter.use(authenticate, requireRole('admin'))
adminConfigRouter.get('/', ctrl.getSystemConfig)
adminConfigRouter.put('/', ctrl.updateSystemConfig)
