import { Router } from 'express'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { aiController as ctrl } from './ai.controller'

export const analyticsRouter = Router()

analyticsRouter.use(authenticate)

analyticsRouter.get('/overview', requireRole('admin', 'faculty', 'employee'), ctrl.getOverview)
analyticsRouter.get('/attendance-trends', ctrl.getAttendanceTrends)
analyticsRouter.get('/departments', requireRole('admin', 'faculty', 'employee'), ctrl.getDepartmentsComparison)
analyticsRouter.get('/subjects', ctrl.getSubjectsAnalysis)
analyticsRouter.get('/risk-distribution', ctrl.getRiskDistribution)
analyticsRouter.get('/absenteeism-patterns', ctrl.getAbsenteeismPatterns)
analyticsRouter.get('/thresholds', ctrl.getThresholds)
analyticsRouter.put('/thresholds', requireRole('admin'), ctrl.updateThresholds)
