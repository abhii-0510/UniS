import { Router } from 'express'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { auditController } from './audit.controller'

export const adminAuditRouter = Router()

adminAuditRouter.use(authenticate, requireRole('admin'))

// Append-only for ordinary users; admins can query, export, and enforce retention policy
adminAuditRouter.get('/', auditController.list)
adminAuditRouter.get('/export', auditController.exportLogs)
adminAuditRouter.post('/purge', auditController.purgeExpired)
