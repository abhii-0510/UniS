import { Response } from 'express'
import { z } from 'zod'
import { AuthenticatedRequest } from '../../middleware/auth.middleware'
import { AnalyticsFilters } from './ai.types'
import { analyticsAggregationService, normalizeRole } from './analyticsAggregation.service'
import { riskPredictionService } from './riskPrediction.service'
import { forecastingService } from './forecasting.service'
import { absenteeismDetectionService } from './absenteeismDetection.service'
import { copilotService } from './copilot.service'
import { recommendationService } from './recommendation.service'
import { reportGeneratorService } from './reportGenerator.service'
import { mlModelEngineService } from './mlModelEngine.service'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { AppValidationError } from '../../services/academicService'

function getActor(req: AuthenticatedRequest) {
  return {
    userId: req.user!.userId,
    role: req.user!.role,
  }
}

function parseFilters(q: AuthenticatedRequest['query']): AnalyticsFilters {
  const filters: AnalyticsFilters = {}
  if (typeof q.academicYearId === 'string' && q.academicYearId.trim()) filters.academicYearId = q.academicYearId.trim()
  if (typeof q.semesterId === 'string' && q.semesterId.trim()) filters.semesterId = q.semesterId.trim()
  if (typeof q.departmentId === 'string' && q.departmentId.trim()) filters.departmentId = q.departmentId.trim()
  if (typeof q.programId === 'string' && q.programId.trim()) filters.programId = q.programId.trim()
  if (typeof q.subjectId === 'string' && q.subjectId.trim()) filters.subjectId = q.subjectId.trim()
  if (typeof q.section === 'string' && q.section.trim()) filters.section = q.section.trim()
  if (typeof q.from === 'string' && q.from.trim()) {
    if (Number.isNaN(new Date(q.from).getTime())) throw new AppValidationError('Invalid from date filter.', 400)
    filters.from = q.from.trim()
  }
  if (typeof q.to === 'string' && q.to.trim()) {
    if (Number.isNaN(new Date(q.to).getTime())) throw new AppValidationError('Invalid to date filter.', 400)
    filters.to = q.to.trim()
  }
  return filters
}

function paginate<T>(items: T[], q: AuthenticatedRequest['query']) {
  const page = Math.max(1, parseInt(String(q.page || '1'), 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(String(q.limit || '50'), 10) || 50))
  const start = (page - 1) * limit
  return {
    items: items.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / limit)),
    },
  }
}

function handleErr(res: Response, err: any) {
  const status = err instanceof AppValidationError ? err.statusCode : 500
  return res.status(status).json({
    success: false,
    message: err?.message || 'Internal AI analytics error',
  })
}

export const aiController = {
  // ─── Analytics Endpoints (/api/analytics/*) ─────────────────────────────────
  async getOverview(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = getActor(req)
      const filters = parseFilters(req.query)
      const [agg, riskRes, patternsRes, recRes] = await Promise.all([
        analyticsAggregationService.computeAggregates(actor, filters),
        riskPredictionService.listRiskStudents(actor, filters),
        absenteeismDetectionService.detectPatterns(actor, filters),
        recommendationService.generateInsightsAndRecommendations(actor, filters),
      ])

      const withData = riskRes.students.filter((s) => !s.hasInsufficientData)
      const avgProjected =
        withData.length > 0
          ? Number(
              (withData.reduce((s, x) => s + (x.predictedAttendance || 0), 0) / withData.length).toFixed(1)
            )
          : 0
      const predictedDecline =
        withData.length > 0 ? Number((avgProjected - agg.averageAttendance).toFixed(1)) : 0
      const studentsAtRisk = riskRes.distribution.HIGH + riskRes.distribution.CRITICAL
      const studentsRequiringIntervention = withData.filter(
        (s) => s.riskCategory === 'HIGH' || s.riskCategory === 'CRITICAL' || s.riskCategory === 'MODERATE'
      ).length

      const mostImprovedDepartments = [...agg.departments]
        .filter((d) => d.conductedInstances > 0)
        .sort((a, b) => b.avgImprovementDelta - a.avgImprovementDelta)
        .slice(0, 4)

      const decliningSubjects = agg.subjects
        .filter((s) => s.conductedInstances > 0 && (s.trendDelta < 0 || (s.averageAttendance ?? 100) < 75))
        .slice(0, 6)

      return res.json({
        success: true,
        data: {
          kpis: {
            totalStudentsAnalyzed: agg.totalStudentsAnalyzed,
            studentsWithDataCount: agg.studentsWithDataCount,
            studentsAtRisk,
            averageUniversityAttendance: agg.averageAttendance,
            predictedEndAttendance: avgProjected,
            predictedAttendanceDecline: predictedDecline,
            studentsRequiringIntervention,
            activePredictionModels: 1,
            modelName: 'baseline-rule-v1.0',
            totalConductedSessions: agg.totalConductedSessions,
          },
          riskDistribution: riskRes.distribution,
          thresholds: riskRes.thresholds,
          weeklyPatterns: agg.weeklyPatterns,
          dailyTrends: agg.dailyTrends,
          monthlyTrends: agg.monthlyTrends,
          historicalVsPredicted: agg.historicalVsPredicted,
          departments: agg.departments,
          programs: agg.programs,
          subjects: agg.subjects,
          mostImprovedDepartments,
          decliningSubjects,
          studentsRequiringAttention: riskRes.students.filter((s) => !s.hasInsufficientData).slice(0, 8),
          unusualPatterns: patternsRes.patterns.slice(0, 8),
          insights: recRes.insights.slice(0, 6),
          dataSource: agg.dataSource,
          includesSeedData: agg.includesSeedData,
          methodologyDisclaimer:
            'All KPIs and charts compute directly from recorded AttendanceSession & AttendanceRecord rows. Forecast trajectory uses baseline-rule-v1.0 statistical simulation.',
        },
      })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getAttendanceTrends(req: AuthenticatedRequest, res: Response) {
    try {
      const agg = await analyticsAggregationService.computeAggregates(getActor(req), parseFilters(req.query))
      return res.json({
        success: true,
        data: {
          weeklyPatterns: agg.weeklyPatterns,
          dailyTrends: agg.dailyTrends,
          monthlyTrends: agg.monthlyTrends,
          historicalVsPredicted: agg.historicalVsPredicted,
          dataSource: agg.dataSource,
          includesSeedData: agg.includesSeedData,
        },
      })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getDepartmentsComparison(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = getActor(req)
      if (normalizeRole(actor.role) === 'student') {
        throw new AppValidationError('Forbidden: Students cannot view institutional department metrics.', 403)
      }
      const agg = await analyticsAggregationService.computeAggregates(actor, parseFilters(req.query))
      return res.json({
        success: true,
        data: {
          departments: agg.departments,
          programs: agg.programs,
          dataSource: agg.dataSource,
          includesSeedData: agg.includesSeedData,
        },
      })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getSubjectsAnalysis(req: AuthenticatedRequest, res: Response) {
    try {
      const agg = await analyticsAggregationService.computeAggregates(getActor(req), parseFilters(req.query))
      return res.json({
        success: true,
        data: {
          subjects: agg.subjects,
          dataSource: agg.dataSource,
          includesSeedData: agg.includesSeedData,
        },
      })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getRiskDistribution(req: AuthenticatedRequest, res: Response) {
    try {
      const riskRes = await riskPredictionService.listRiskStudents(getActor(req), parseFilters(req.query))
      return res.json({
        success: true,
        data: {
          distribution: riskRes.distribution,
          totalAnalyzed: riskRes.students.length,
          thresholds: riskRes.thresholds,
          dataSource: riskRes.dataSource,
        },
      })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getAbsenteeismPatterns(req: AuthenticatedRequest, res: Response) {
    try {
      const resData = await absenteeismDetectionService.detectPatterns(getActor(req), parseFilters(req.query))
      const paged = paginate(resData.patterns, req.query)
      return res.json({
        success: true,
        data: paged.items,
        summary: resData.summary,
        disclaimer: resData.disclaimer,
        pagination: paged.pagination,
        dataSource: resData.dataSource,
        includesSeedData: resData.includesSeedData,
      })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getThresholds(_req: AuthenticatedRequest, res: Response) {
    return res.json({ success: true, data: analyticsAggregationService.getThresholds() })
  },

  async updateThresholds(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        requiredPercentage: z.number().min(40).max(95).optional(),
        moderateBufferPercentage: z.number().min(50).max(98).optional(),
        highRiskPercentage: z.number().min(45).max(95).optional(),
        criticalPercentage: z.number().min(30).max(90).optional(),
        consecutiveAbsenceAlert: z.number().min(2).max(10).optional(),
        lateRateAlertPercentage: z.number().min(5).max(90).optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid institutional threshold values.', 400, parsed.error.flatten())
      }
      const prev = analyticsAggregationService.getThresholds()
      const updated = analyticsAggregationService.updateThresholds(parsed.data)
      await attendanceEngine.recordAudit({
        actorId: req.user!.userId,
        action: 'AI_THRESHOLD_UPDATED',
        oldValue: prev,
        newValue: updated,
        reason: 'Institutional attendance risk thresholds configured by administrator',
      })
      return res.json({ success: true, data: updated })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  // ─── Risk Prediction Endpoints (/api/ai/*) ──────────────────────────────────
  async getRiskStudents(req: AuthenticatedRequest, res: Response) {
    try {
      const filters = parseFilters(req.query)
      const riskLevel = typeof req.query.riskLevel === 'string' ? req.query.riskLevel : undefined
      const result = await riskPredictionService.listRiskStudents(getActor(req), { ...filters, riskLevel })
      const paged = paginate(result.students, req.query)
      return res.json({
        success: true,
        data: paged.items,
        distribution: result.distribution,
        thresholds: result.thresholds,
        pagination: paged.pagination,
        dataSource: result.dataSource,
        includesSeedData: result.includesSeedData,
      })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getStudentRisk(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await riskPredictionService.getStudentRisk(req.params.studentId, getActor(req), parseFilters(req.query))
      return res.json({ success: true, data })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async runBatchPredict(req: AuthenticatedRequest, res: Response) {
    try {
      const result = await riskPredictionService.runAndPersistPredictions(getActor(req), parseFilters(req.query))
      await attendanceEngine.recordAudit({
        actorId: req.user!.userId,
        action: 'AI_BATCH_PREDICT',
        newValue: {
          generatedCount: result.generatedCount,
          distribution: result.distribution,
          modelVersion: result.modelVersion,
        },
        reason: 'Executed batch student attendance risk evaluation',
      })
      return res.json({ success: true, data: result })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getPredictionHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined
      const limit = parseInt(String(req.query.limit || '30'), 10) || 30
      const items = await riskPredictionService.getPredictionHistory(getActor(req), { studentId, limit })
      return res.json({ success: true, data: items })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getModelStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const actor = getActor(req)
      if (normalizeRole(actor.role) === 'student') {
        throw new AppValidationError('Forbidden: Model evaluation metrics are restricted to staff.', 403)
      }
      const includeBenchmark = req.query.benchmark === 'true'
      const data = await mlModelEngineService.getModelStatusAndEvaluation(actor, {
        includeSyntheticBenchmark: includeBenchmark,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  // ─── Forecasting Endpoints ──────────────────────────────────────────────────
  async getForecast(req: AuthenticatedRequest, res: Response) {
    try {
      const filters = parseFilters(req.query)
      const rem =
        typeof req.query.remainingClasses === 'string' ? Number(req.query.remainingClasses) : undefined
      const data = await forecastingService.getStudentForecast(req.params.studentId, getActor(req), {
        ...filters,
        remainingClasses: rem,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async simulateAttendance(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        studentId: z.string().min(1).optional(),
        subjectId: z.string().optional(),
        remainingClassesOverride: z.number().min(0).max(200).optional(),
        mode: z.enum(['attend_all', 'miss_next', 'miss_n', 'target_rate']),
        missedFutureClasses: z.number().min(0).max(200).optional(),
        futureAttendancePercentage: z.number().min(0).max(100).optional(),
        requiredThreshold: z.number().min(40).max(95).optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid simulation parameters.', 400, parsed.error.flatten())
      }

      const actor = getActor(req)
      const targetStudentId = parsed.data.studentId || actor.userId
      const data = await forecastingService.simulateScenario(
        { ...parsed.data, studentId: targetStudentId },
        actor
      )
      return res.json({ success: true, data })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  // ─── AI Copilot Endpoints ───────────────────────────────────────────────────
  async chat(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        question: z.string().min(1).max(600),
        conversationId: z.string().optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Valid question (1-600 chars) is required.', 400, parsed.error.flatten())
      }

      const result = await copilotService.askQuestion(getActor(req), parsed.data)
      await attendanceEngine.recordAudit({
        actorId: req.user!.userId,
        action: 'AI_COPILOT_QUERY',
        newValue: { intent: result.intent, conversationId: result.conversationId },
        reason: `UniS Intelligence query within ${result.provenance.scope} scope`,
      })
      return res.json({ success: true, data: result })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async listConversations(req: AuthenticatedRequest, res: Response) {
    try {
      const items = await copilotService.listConversations(getActor(req))
      return res.json({ success: true, data: items })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getConversation(req: AuthenticatedRequest, res: Response) {
    try {
      const item = await copilotService.getConversation(req.params.id, getActor(req))
      return res.json({ success: true, data: item })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async deleteConversation(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await copilotService.deleteConversation(req.params.id, getActor(req))
      return res.json({ success: true, data: out })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  // ─── Reports & Exports ──────────────────────────────────────────────────────
  async generateReport(req: AuthenticatedRequest, res: Response) {
    try {
      const schema = z.object({
        reportType: z.enum([
          'university',
          'department',
          'program',
          'subject',
          'student_risk',
          'faculty_overview',
          'monthly',
          'semester_prediction',
        ]),
        format: z.enum(['json', 'csv', 'xlsx', 'pdf']).optional(),
        filters: z
          .object({
            academicYearId: z.string().optional(),
            semesterId: z.string().optional(),
            departmentId: z.string().optional(),
            programId: z.string().optional(),
            subjectId: z.string().optional(),
            section: z.string().optional(),
            from: z.string().optional(),
            to: z.string().optional(),
          })
          .optional(),
      })
      const parsed = schema.safeParse(req.body)
      if (!parsed.success) {
        throw new AppValidationError('Invalid report request payload.', 400, parsed.error.flatten())
      }

      const rep = await reportGeneratorService.generateReport(getActor(req), parsed.data)
      await attendanceEngine.recordAudit({
        actorId: req.user!.userId,
        action: 'AI_REPORT_GENERATED',
        newValue: { reportId: rep._id || rep.id, reportType: rep.reportType, format: rep.format },
        reason: `Generated ${rep.title}`,
      })
      return res.status(201).json({ success: true, data: rep })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async listReports(req: AuthenticatedRequest, res: Response) {
    try {
      const items = await reportGeneratorService.listReports(getActor(req))
      return res.json({ success: true, data: items })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getReport(req: AuthenticatedRequest, res: Response) {
    try {
      const rep = await reportGeneratorService.getReportById(req.params.id, getActor(req))
      return res.json({ success: true, data: rep })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async downloadReport(req: AuthenticatedRequest, res: Response) {
    try {
      const rawFmt = String(req.query.format || 'pdf').toLowerCase()
      const fmt = (['pdf', 'xlsx', 'csv', 'json'].includes(rawFmt) ? rawFmt : 'pdf') as
        | 'pdf'
        | 'xlsx'
        | 'csv'
        | 'json'
      const out = await reportGeneratorService.renderReportBinary(req.params.id, fmt, getActor(req))
      res.setHeader('Content-Type', out.mimeType)
      res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`)
      return res.send(out.buffer)
    } catch (err) {
      return handleErr(res, err)
    }
  },

  // ─── Recommendations & Insights ─────────────────────────────────────────────
  async getRecommendations(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await recommendationService.generateInsightsAndRecommendations(
        getActor(req),
        parseFilters(req.query)
      )
      return res.json({ success: true, data: data.recommendations, summary: data.summary, dataSource: data.dataSource })
    } catch (err) {
      return handleErr(res, err)
    }
  },

  async getInsights(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await recommendationService.generateInsightsAndRecommendations(
        getActor(req),
        parseFilters(req.query)
      )
      return res.json({ success: true, data: data.insights, summary: data.summary, dataSource: data.dataSource })
    } catch (err) {
      return handleErr(res, err)
    }
  },
}
