import { StudentRiskPredictionModel } from '../../models/StudentRiskPrediction.model'
import { isDbConnected } from '../../config/db'
import { AppValidationError } from '../../services/academicService'
import {
  ActorContext,
  AnalyticsFilters,
  PredictionProvenance,
  RiskCategory,
  StudentAttendanceProfile,
} from './ai.types'
import { analyticsAggregationService, normalizeRole, phase4Store } from './analyticsAggregation.service'

const MODEL_VERSION = 'baseline-rule-v1.0'

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function round1(v: number): number {
  return Number(v.toFixed(1))
}

export interface EvaluatedStudentRisk {
  studentId: string
  studentName: string
  erpId: string
  departmentId: string
  departmentName: string
  programId: string
  programCode: string
  semesterId: string
  semesterName: string
  section: string
  conductedClasses: number
  attendedClasses: number
  missedClasses: number
  lateCount: number
  currentAttendance: number | null
  predictedAttendance: number | null
  riskCategory: RiskCategory
  riskScore: number
  contributingFactors: string[]
  recommendedActions: string[]
  predictionMethod: string
  modelVersion: string
  confidence: 'insufficient_data' | 'low' | 'medium' | 'high'
  uncertaintyMargin: number | null
  predictionTimestamp: string
  disclaimer: string
  hasInsufficientData: boolean
  subjectBreakdown: Array<{
    subjectId: string
    subjectCode: string
    subjectName: string
    conductedClasses: number
    attendedClasses: number
    missedClasses: number
    attendancePercentage: number | null
    riskCategory: RiskCategory
    remainingClasses: number
  }>
  provenance: PredictionProvenance
}

export function evaluateProfileRisk(
  profile: StudentAttendanceProfile,
  dataSource: 'mongodb' | 'hybrid-memory-store',
  includesSeedData: boolean
): EvaluatedStudentRisk {
  const thresholds = analyticsAggregationService.getThresholds()
  const nowIso = new Date().toISOString()
  const provenance: PredictionProvenance = {
    modelVersion: MODEL_VERSION,
    predictionMethod: 'deterministic-rule-baseline',
    trainingDatasetSize: profile.conductedClasses,
    dataSource,
    includesSeedData,
    disclaimer:
      'Priority support signal derived strictly from recorded attendance history. Not an automated disciplinary decision.',
  }

  // Handle missing / insufficient attendance records cleanly without inventing numbers
  if (profile.conductedClasses === 0) {
    return {
      studentId: profile.studentId,
      studentName: profile.studentName,
      erpId: profile.erpId,
      departmentId: profile.departmentId,
      departmentName: profile.departmentName,
      programId: profile.programId,
      programCode: profile.programCode,
      semesterId: profile.semesterId,
      semesterName: profile.semesterName,
      section: profile.section,
      conductedClasses: 0,
      attendedClasses: 0,
      missedClasses: 0,
      lateCount: 0,
      currentAttendance: null,
      predictedAttendance: null,
      riskCategory: 'LOW',
      riskScore: 0,
      contributingFactors: [
        'No completed attendance sessions recorded yet for this student in the selected scope.',
      ],
      recommendedActions: [
        'Await at least 2–3 conducted sessions before generating attendance risk projections.',
      ],
      predictionMethod: 'deterministic-rule-baseline',
      modelVersion: MODEL_VERSION,
      confidence: 'insufficient_data',
      uncertaintyMargin: null,
      predictionTimestamp: nowIso,
      disclaimer: provenance.disclaimer,
      hasInsufficientData: true,
      subjectBreakdown: profile.subjectBreakdown.map((s) => ({
        subjectId: s.subjectId,
        subjectCode: s.subjectCode,
        subjectName: s.subjectName,
        conductedClasses: 0,
        attendedClasses: 0,
        missedClasses: 0,
        attendancePercentage: null,
        riskCategory: 'LOW',
        remainingClasses: s.remainingClasses,
      })),
      provenance,
    }
  }

  // Expected end-of-semester rate: blend historical rate (65%) + recent window (35%) when available
  const histRate = profile.currentAttendance / 100
  const recRate = profile.recentAttendance !== null ? profile.recentAttendance / 100 : histRate
  const expectedFutureRate = clamp(0.65 * histRate + 0.35 * recRate, 0, 1)
  const rem = Math.max(0, profile.remainingScheduledClasses)
  const projectedEnd =
    rem > 0
      ? round1(((profile.attendedClasses + rem * expectedFutureRate) / (profile.conductedClasses + rem)) * 100)
      : profile.currentAttendance

  // Risk score 0-100 based strictly on attendance metrics (zero demographic features)
  let score = 0
  const factors: string[] = []
  const actions: string[] = []

  const deficit = thresholds.requiredPercentage - profile.currentAttendance
  if (deficit > 0) {
    score += Math.min(52, 24 + deficit * 1.6)
    factors.push(
      `Current attendance (${profile.currentAttendance}%) is ${round1(deficit)}% below institutional threshold (${thresholds.requiredPercentage}%).`
    )
  } else if (profile.currentAttendance < thresholds.moderateBufferPercentage) {
    const cushion = profile.currentAttendance - thresholds.requiredPercentage
    score += Math.max(12, Math.round((thresholds.moderateBufferPercentage - profile.currentAttendance) * 2.5))
    factors.push(
      `Attendance margin above requirement (${thresholds.requiredPercentage}%) is narrow (+${round1(cushion)}%).`
    )
  } else {
    factors.push(
      `Current attendance (${profile.currentAttendance}%) stands comfortably above ${thresholds.requiredPercentage}%.`
    )
  }

  if (profile.trendDelta !== null && profile.trendDelta <= -5) {
    const dropPts = Math.abs(profile.trendDelta)
    score += Math.min(24, Math.round(dropPts * 0.9))
    factors.push(`Recent attendance trajectory declined by ${round1(dropPts)} percentage points.`)
  } else if (profile.trendDelta !== null && profile.trendDelta >= 5) {
    score = Math.max(0, score - 6)
    factors.push(`Positive recent attendance trend (+${profile.trendDelta}%).`)
  }

  if (profile.consecutiveAbsences >= thresholds.consecutiveAbsenceAlert) {
    score += Math.min(24, profile.consecutiveAbsences * 8)
    factors.push(`Currently absent for ${profile.consecutiveAbsences} consecutive conducted classes.`)
  } else if (profile.maxConsecutiveAbsences >= 2) {
    score += 8
    factors.push(`Recorded an earlier streak of ${profile.maxConsecutiveAbsences} consecutive absences.`)
  }

  const lateRate = (profile.lateCount / profile.conductedClasses) * 100
  if (profile.lateCount >= 2 && lateRate >= thresholds.lateRateAlertPercentage) {
    score += 8
    factors.push(`Frequent late arrivals (${profile.lateCount} of ${profile.conductedClasses} sessions).`)
  }

  const weakSubjects = profile.subjectBreakdown.filter(
    (s) => s.conductedClasses > 0 && s.attendancePercentage < thresholds.requiredPercentage
  )
  if (weakSubjects.length > 0) {
    score += Math.min(14, weakSubjects.length * 6)
    factors.push(
      `Below threshold in ${weakSubjects.map((s) => `${s.subjectCode} (${s.attendancePercentage}%)`).join(', ')}.`
    )
  }

  score = clamp(Math.round(score), 0, 100)

  // Deterministic institutional threshold classification
  let riskCategory: RiskCategory = 'LOW'
  if (
    profile.currentAttendance < thresholds.criticalPercentage ||
    (projectedEnd < thresholds.requiredPercentage - 3 && profile.consecutiveAbsences >= 2) ||
    score >= 70
  ) {
    riskCategory = 'CRITICAL'
  } else if (
    projectedEnd < thresholds.requiredPercentage ||
    profile.currentAttendance < thresholds.highRiskPercentage ||
    (profile.consecutiveAbsences >= 2 && profile.currentAttendance < thresholds.moderateBufferPercentage) ||
    score >= 48
  ) {
    riskCategory = 'HIGH'
  } else if (
    profile.currentAttendance < thresholds.moderateBufferPercentage ||
    (profile.trendDelta !== null && profile.trendDelta <= -6) ||
    profile.consecutiveAbsences >= 2 ||
    score >= 22
  ) {
    riskCategory = 'MODERATE'
  }

  // Actionable, evidence-backed recommendations
  if (riskCategory === 'CRITICAL') {
    actions.push(
      `Schedule faculty advisor check-in and review ${weakSubjects.map((s) => s.subjectCode).join(', ') || 'overall'} missed classes.`
    )
    const reqRate = thresholds.requiredPercentage / 100
    const needed = Math.ceil((reqRate * profile.conductedClasses - profile.attendedClasses) / Math.max(0.01, 1 - reqRate))
    if (needed > 0) {
      actions.push(
        needed <= rem
          ? `Student must attend the next ${needed} consecutive classes (out of ${rem} estimated remaining) to reach ${thresholds.requiredPercentage}%.`
          : `Attending all ${rem} estimated remaining classes reaches ${round1(((profile.attendedClasses + rem) / (profile.conductedClasses + rem)) * 100)}%; consider documented academic review.`
      )
    }
  } else if (riskCategory === 'HIGH') {
    actions.push('Send early preventive attendance reminder to student and alert subject faculty.')
    if (weakSubjects.length > 0) {
      actions.push(`Prioritize attendance recovery in ${weakSubjects[0].subjectCode}.`)
    }
  } else if (riskCategory === 'MODERATE') {
    actions.push('Monitor upcoming two weeks of sessions to prevent crossing below 75%.')
  } else {
    actions.push('Continue current attendance cadence; no intervention needed.')
  }

  // Confidence scales transparently with sample size
  const confidence: EvaluatedStudentRisk['confidence'] =
    profile.conductedClasses >= 8 ? 'high' : profile.conductedClasses >= 4 ? 'medium' : 'low'
  const uncertaintyMargin =
    profile.conductedClasses >= 8 ? 4.5 : profile.conductedClasses >= 4 ? 8.5 : 14.0

  if (confidence === 'low') {
    factors.push(
      `Low sample size (${profile.conductedClasses} sessions); projection carries wider ±${uncertaintyMargin}% uncertainty.`
    )
  }

  const subjectBreakdown = profile.subjectBreakdown.map((s) => {
    let subRisk: RiskCategory = 'LOW'
    if (s.conductedClasses > 0) {
      if (s.attendancePercentage < thresholds.criticalPercentage) subRisk = 'CRITICAL'
      else if (s.attendancePercentage < thresholds.highRiskPercentage) subRisk = 'HIGH'
      else if (s.attendancePercentage < thresholds.moderateBufferPercentage) subRisk = 'MODERATE'
    }
    return {
      subjectId: s.subjectId,
      subjectCode: s.subjectCode,
      subjectName: s.subjectName,
      conductedClasses: s.conductedClasses,
      attendedClasses: s.attendedClasses,
      missedClasses: s.missedClasses,
      attendancePercentage: s.conductedClasses > 0 ? s.attendancePercentage : null,
      riskCategory: subRisk,
      remainingClasses: s.remainingClasses,
    }
  })

  return {
    studentId: profile.studentId,
    studentName: profile.studentName,
    erpId: profile.erpId,
    departmentId: profile.departmentId,
    departmentName: profile.departmentName,
    programId: profile.programId,
    programCode: profile.programCode,
    semesterId: profile.semesterId,
    semesterName: profile.semesterName,
    section: profile.section,
    conductedClasses: profile.conductedClasses,
    attendedClasses: profile.attendedClasses,
    missedClasses: profile.missedClasses,
    lateCount: profile.lateCount,
    currentAttendance: profile.currentAttendance,
    predictedAttendance: projectedEnd,
    riskCategory,
    riskScore: score,
    contributingFactors: factors,
    recommendedActions: actions,
    predictionMethod: 'deterministic-rule-baseline',
    modelVersion: MODEL_VERSION,
    confidence,
    uncertaintyMargin,
    predictionTimestamp: nowIso,
    disclaimer: provenance.disclaimer,
    hasInsufficientData: false,
    subjectBreakdown,
    provenance,
  }
}

export const riskPredictionService = {
  async listRiskStudents(actor: ActorContext, filters: AnalyticsFilters & { riskLevel?: string } = {}) {
    const role = normalizeRole(actor.role)
    if (role === 'student') {
      // Student privacy isolation: only their own risk evaluation
      const ctx = await analyticsAggregationService.buildAuthorizedContext(actor, filters)
      const mine = ctx.profiles.map((p) =>
        evaluateProfileRisk(p, ctx.dataset.dataSource, ctx.dataset.includesSeedData)
      )
      return {
        students: mine,
        distribution: this.computeDistribution(mine),
        thresholds: analyticsAggregationService.getThresholds(),
        dataSource: ctx.dataset.dataSource,
        includesSeedData: ctx.dataset.includesSeedData,
      }
    }

    const ctx = await analyticsAggregationService.buildAuthorizedContext(actor, filters)
    let evaluated = ctx.profiles.map((p) =>
      evaluateProfileRisk(p, ctx.dataset.dataSource, ctx.dataset.includesSeedData)
    )

    const distribution = this.computeDistribution(evaluated)

    if (filters.riskLevel && filters.riskLevel !== 'ALL') {
      const target = filters.riskLevel.toUpperCase()
      evaluated = evaluated.filter((s) => s.riskCategory === target)
    }

    evaluated.sort((a, b) => b.riskScore - a.riskScore)

    return {
      students: evaluated,
      distribution,
      thresholds: analyticsAggregationService.getThresholds(),
      dataSource: ctx.dataset.dataSource,
      includesSeedData: ctx.dataset.includesSeedData,
    }
  },

  async getStudentRisk(studentId: string, actor: ActorContext, filters: AnalyticsFilters = {}) {
    const role = normalizeRole(actor.role)
    if (role === 'student' && studentId !== actor.userId) {
      throw new AppValidationError('Forbidden: Students can only access their own risk profile.', 403)
    }

    const ctx = await analyticsAggregationService.buildAuthorizedContext(actor, filters)
    const profile = ctx.profiles.find((p) => p.studentId === studentId)
    if (!profile) {
      throw new AppValidationError('Student record not found within your authorized scope.', 404)
    }

    return evaluateProfileRisk(profile, ctx.dataset.dataSource, ctx.dataset.includesSeedData)
  },

  async runAndPersistPredictions(actor: ActorContext, filters: AnalyticsFilters = {}) {
    const role = normalizeRole(actor.role)
    if (role !== 'admin' && role !== 'faculty') {
      throw new AppValidationError('Forbidden: Only faculty or admins can run batch predictions.', 403)
    }

    const res = await this.listRiskStudents(actor, filters)
    const timestamp = new Date()

    const recordsToSave = res.students.map((s) => ({
      studentId: s.studentId,
      subjectId: filters.subjectId || null,
      semesterId: s.semesterId || null,
      currentAttendance: s.currentAttendance ?? 0,
      predictedAttendance: s.predictedAttendance ?? 0,
      riskScore: s.riskScore,
      riskLevel: s.riskCategory,
      contributingFactors: s.contributingFactors,
      recommendedActions: s.recommendedActions,
      predictionMethod: s.predictionMethod,
      modelVersion: s.modelVersion,
      confidence: s.confidence,
      generatedAt: timestamp,
    }))

    if (isDbConnected() && recordsToSave.length > 0) {
      try {
        await StudentRiskPredictionModel.insertMany(recordsToSave)
      } catch (_e) {
        // Fallback if any custom id format fails ObjectId cast
        for (const r of recordsToSave) {
          phase4Store.riskPredictions.unshift({ ...r, _id: `pred-${Date.now()}-${r.studentId}` })
        }
      }
    } else {
      for (const r of recordsToSave) {
        phase4Store.riskPredictions.unshift({ ...r, _id: `pred-${Date.now()}-${r.studentId}` })
      }
      if (phase4Store.riskPredictions.length > 200) phase4Store.riskPredictions.length = 200
    }

    // Persist aggregate snapshot too
    const active = res.students.filter((s) => !s.hasInsufficientData)
    const avg =
      active.length > 0
        ? Number((active.reduce((sum, x) => sum + (x.currentAttendance || 0), 0) / active.length).toFixed(1))
        : 0

    await analyticsAggregationService.persistAnalyticsSnapshot({
      filters,
      totalStudents: res.students.length,
      averageAttendance: avg,
      riskDistribution: {
        low: res.distribution.LOW,
        moderate: res.distribution.MODERATE,
        high: res.distribution.HIGH,
        critical: res.distribution.CRITICAL,
      },
    })

    return {
      generatedCount: res.students.length,
      distribution: res.distribution,
      modelVersion: MODEL_VERSION,
      generatedAt: timestamp.toISOString(),
      predictions: res.students,
    }
  },

  async getPredictionHistory(actor: ActorContext, filters: { studentId?: string; limit?: number } = {}) {
    const role = normalizeRole(actor.role)
    const limit = Math.min(100, filters.limit || 30)

    if (role === 'student') {
      if (filters.studentId && filters.studentId !== actor.userId) {
        throw new AppValidationError('Forbidden: Cannot read other students prediction history.', 403)
      }
      filters.studentId = actor.userId
    }

    let items: any[] = []
    if (isDbConnected()) {
      const q: any = {}
      if (filters.studentId) q.studentId = filters.studentId
      items = await StudentRiskPredictionModel.find(q)
        .populate('studentId', 'name erpId department')
        .sort({ generatedAt: -1 })
        .limit(limit)
        .lean()
    } else {
      items = phase4Store.riskPredictions
        .filter((p) => !filters.studentId || String(p.studentId) === filters.studentId)
        .slice(0, limit)
    }

    if (role === 'faculty') {
      const ctx = await analyticsAggregationService.buildAuthorizedContext(actor, {})
      const allowedStudents = new Set(ctx.profiles.map((p) => p.studentId))
      items = items.filter((item) => {
        const sid = typeof item.studentId === 'object' ? String(item.studentId._id || item.studentId.id) : String(item.studentId)
        return allowedStudents.has(sid)
      })
    }

    return items
  },

  computeDistribution(students: EvaluatedStudentRisk[]) {
    return {
      LOW: students.filter((s) => s.riskCategory === 'LOW').length,
      MODERATE: students.filter((s) => s.riskCategory === 'MODERATE').length,
      HIGH: students.filter((s) => s.riskCategory === 'HIGH').length,
      CRITICAL: students.filter((s) => s.riskCategory === 'CRITICAL').length,
    }
  },
}
