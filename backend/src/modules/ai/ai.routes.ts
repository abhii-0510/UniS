import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authenticate, requireRole } from '../../middleware/auth.middleware'
import { aiController as ctrl } from './ai.controller'

export const aiRouter = Router()

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { success: false, message: 'Too many AI requests. Please wait a moment.' },
  standardHeaders: true,
  legacyHeaders: false,
})

aiRouter.use(authenticate)

// Risk Prediction
aiRouter.get('/risk-students', ctrl.getRiskStudents)
aiRouter.get('/student-risk/:studentId', ctrl.getStudentRisk)
aiRouter.post('/predict', requireRole('admin', 'faculty', 'employee'), aiRateLimiter, ctrl.runBatchPredict)
aiRouter.get('/prediction-history', ctrl.getPredictionHistory)
aiRouter.get('/model-status', requireRole('admin', 'faculty', 'employee'), ctrl.getModelStatus)

// Forecasting & Scenario Simulation
aiRouter.get('/forecast/:studentId', ctrl.getForecast)
aiRouter.post('/simulate-attendance', aiRateLimiter, ctrl.simulateAttendance)

// AI Copilot (UniS Intelligence)
aiRouter.post('/chat', aiRateLimiter, ctrl.chat)
aiRouter.get('/conversations', ctrl.listConversations)
aiRouter.get('/conversations/:id', ctrl.getConversation)
aiRouter.delete('/conversations/:id', ctrl.deleteConversation)

// Reports & Multi-Format Exports
aiRouter.post('/reports/generate', requireRole('admin', 'faculty', 'employee'), aiRateLimiter, ctrl.generateReport)
aiRouter.get('/reports', requireRole('admin', 'faculty', 'employee'), ctrl.listReports)
aiRouter.get('/reports/:id', requireRole('admin', 'faculty', 'employee'), ctrl.getReport)
aiRouter.get('/reports/:id/download', requireRole('admin', 'faculty', 'employee'), ctrl.downloadReport)

// Smart Recommendations & Insights
aiRouter.get('/recommendations', ctrl.getRecommendations)
aiRouter.get('/insights', ctrl.getInsights)
