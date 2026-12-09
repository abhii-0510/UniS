import { AttendanceForecastModel } from '../../models/AttendanceForecast.model'
import { isDbConnected } from '../../config/db'
import { AppValidationError } from '../../services/academicService'
import { ActorContext, AnalyticsFilters } from './ai.types'
import { analyticsAggregationService, normalizeRole, phase4Store } from './analyticsAggregation.service'

function round1(val: number): number {
  return Number(val.toFixed(1))
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export interface SimulationScenarioInput {
  studentId: string
  subjectId?: string
  remainingClassesOverride?: number
  mode: 'attend_all' | 'miss_next' | 'miss_n' | 'target_rate'
  missedFutureClasses?: number
  futureAttendancePercentage?: number
  requiredThreshold?: number
}

/**
 * Pure deterministic attendance math:
 * projected = ((attended + futureAttended) / (conducted + remaining)) * 100
 */
export function computeProjectedPercentage(
  attendedClasses: number,
  conductedClasses: number,
  remainingClasses: number,
  expectedFutureAttended: number
): number {
  const denom = conductedClasses + Math.max(0, remainingClasses)
  if (denom <= 0) return 0
  return round1(clamp(((attendedClasses + Math.max(0, expectedFutureAttended)) / denom) * 100, 0, 100))
}

/**
 * Solves (attended + x) / (conducted + x) >= threshold/100 for integer consecutive classes x >= 0
 */
export function computeClassesRequiredForTarget(
  attendedClasses: number,
  conductedClasses: number,
  targetPercentage = 75
): { classesNeeded: number; achievableWithRemaining: (remaining: number) => boolean } {
  const t = clamp(targetPercentage, 1, 99.9) / 100
  if (conductedClasses === 0) {
    return { classesNeeded: 1, achievableWithRemaining: (rem) => rem >= 1 }
  }
  const current = attendedClasses / conductedClasses
  if (current >= t) {
    return { classesNeeded: 0, achievableWithRemaining: () => true }
  }
  const rawNeeded = (t * conductedClasses - attendedClasses) / (1 - t)
  const classesNeeded = Math.max(0, Math.ceil(rawNeeded))
  return {
    classesNeeded,
    achievableWithRemaining: (remaining: number) => classesNeeded <= remaining,
  }
}

export const forecastingService = {
  async getStudentForecast(
    studentId: string,
    actor: ActorContext,
    filters: AnalyticsFilters & { remainingClasses?: number } = {}
  ) {
    const role = normalizeRole(actor.role)
    if (role === 'student' && studentId !== actor.userId) {
      throw new AppValidationError('Forbidden: Students can only view their own attendance forecast.', 403)
    }

    const ctx = await analyticsAggregationService.buildAuthorizedContext(actor, filters)
    const profile = ctx.profiles.find((p) => p.studentId === studentId)
    if (!profile) {
      throw new AppValidationError('Student attendance record not found within authorized scope.', 404)
    }

    const thresholds = analyticsAggregationService.getThresholds()
    const targetPct = thresholds.requiredPercentage

    let conducted = profile.conductedClasses
    let attended = profile.attendedClasses
    let remaining =
      filters.remainingClasses !== undefined
        ? Math.max(0, Number(filters.remainingClasses))
        : profile.remainingScheduledClasses
    let recentRate = profile.recentAttendance !== null ? profile.recentAttendance / 100 : null
    let subjectMeta: { subjectId: string; code: string; name: string } | null = null

    if (filters.subjectId) {
      const sub = profile.subjectBreakdown.find((s) => s.subjectId === filters.subjectId)
      if (!sub) {
        throw new AppValidationError('Subject not found in student enrollment scope.', 404)
      }
      conducted = sub.conductedClasses
      attended = sub.attendedClasses
      remaining = filters.remainingClasses !== undefined ? Math.max(0, Number(filters.remainingClasses)) : sub.remainingClasses
      recentRate = sub.recentAttendancePercentage !== null ? sub.recentAttendancePercentage / 100 : null
      subjectMeta = { subjectId: sub.subjectId, code: sub.subjectCode, name: sub.subjectName }
    }

    const currentAttendance = conducted > 0 ? round1((attended / conducted) * 100) : null
    const histRate = conducted > 0 ? attended / conducted : 0
    const blendedExpectedRate = recentRate !== null ? clamp(0.65 * histRate + 0.35 * recentRate, 0, 1) : histRate

    // Best, Expected, Worst projections
    const bestFutureAttend = remaining
    const expectedFutureAttend = conducted > 0 ? Math.round(remaining * blendedExpectedRate) : 0
    // Worst case models missing up to 60% of remaining sessions (or 100% if remaining <= 4)
    const worstFutureAttend =
      remaining <= 4 ? 0 : Math.floor(remaining * Math.max(0.25, blendedExpectedRate - 0.35))

    const bestCase = conducted + remaining > 0 ? computeProjectedPercentage(attended, conducted, remaining, bestFutureAttend) : null
    const expectedCase =
      conducted > 0 && remaining >= 0
        ? computeProjectedPercentage(attended, conducted, remaining, expectedFutureAttend)
        : null
    const worstCase = conducted + remaining > 0 ? computeProjectedPercentage(attended, conducted, remaining, worstFutureAttend) : null

    const req = computeClassesRequiredForTarget(attended, conducted, targetPct)
    const safeBunkAllowed =
      conducted + remaining > 0
        ? Math.max(0, Math.floor(attended + remaining - (targetPct / 100) * (conducted + remaining)))
        : 0

    // Weekly horizon trajectory points for area chart
    const horizonSteps = remaining > 0 ? Math.min(5, Math.max(2, Math.ceil(remaining / 4))) : 0
    const projectionSeries: Array<{
      step: string
      current: number | null
      bestCase: number | null
      expectedCase: number | null
      worstCase: number | null
    }> = [
      {
        step: 'Current',
        current: currentAttendance,
        bestCase: currentAttendance,
        expectedCase: currentAttendance,
        worstCase: currentAttendance,
      },
    ]

    for (let i = 1; i <= horizonSteps; i++) {
      const frac = i / horizonSteps
      const remSlice = Math.round(remaining * frac)
      projectionSeries.push({
        step: `Phase +${i}`,
        current: null,
        bestCase: computeProjectedPercentage(attended, conducted, remSlice, remSlice),
        expectedCase:
          conducted > 0
            ? computeProjectedPercentage(attended, conducted, remSlice, Math.round(remSlice * blendedExpectedRate))
            : null,
        worstCase: computeProjectedPercentage(
          attended,
          conducted,
          remSlice,
          remaining <= 4 ? 0 : Math.floor(remSlice * Math.max(0.25, blendedExpectedRate - 0.35))
        ),
      })
    }

    const assumptions = [
      `Formula: ((attended ${attended} + expectedFutureAttended) / (conducted ${conducted} + remaining ${remaining})) * 100.`,
      remaining > 0
        ? `Estimated ${remaining} remaining scheduled classes from active timetable & semester end date.`
        : '0 remaining classes scheduled; projection reflects current completed record.',
      conducted > 0
        ? `Expected-case assumes continuation at ${(blendedExpectedRate * 100).toFixed(1)}% (65% historical + 35% recent window).`
        : 'No conducted classes yet; expected-case cannot be extrapolated from past attendance.',
      'Scenario outputs are mathematical simulations under stated assumptions, not guaranteed future outcomes.',
    ]

    const result = {
      studentId: profile.studentId,
      studentName: profile.studentName,
      erpId: profile.erpId,
      section: profile.section,
      subject: subjectMeta,
      conductedClasses: conducted,
      attendedClasses: attended,
      missedClasses: conducted - attended,
      remainingClasses: remaining,
      requiredThreshold: targetPct,
      currentAttendance,
      bestCase,
      expectedCase,
      worstCase,
      classesRequiredToReachThreshold: req.classesNeeded,
      isRecoveryPossible: req.achievableWithRemaining(remaining),
      safeSkipsRemaining: safeBunkAllowed,
      projectionSeries,
      subjectForecasts: profile.subjectBreakdown.map((sub) => {
        const sReq = computeClassesRequiredForTarget(sub.attendedClasses, sub.conductedClasses, targetPct)
        const sHist = sub.conductedClasses > 0 ? sub.attendedClasses / sub.conductedClasses : 0
        const sRec = sub.recentAttendancePercentage !== null ? sub.recentAttendancePercentage / 100 : sHist
        const sBlend = clamp(0.65 * sHist + 0.35 * sRec, 0, 1)
        return {
          subjectId: sub.subjectId,
          subjectCode: sub.subjectCode,
          subjectName: sub.subjectName,
          conductedClasses: sub.conductedClasses,
          attendedClasses: sub.attendedClasses,
          remainingClasses: sub.remainingClasses,
          currentAttendance: sub.conductedClasses > 0 ? sub.attendancePercentage : null,
          bestCase:
            sub.conductedClasses + sub.remainingClasses > 0
              ? computeProjectedPercentage(sub.attendedClasses, sub.conductedClasses, sub.remainingClasses, sub.remainingClasses)
              : null,
          expectedCase:
            sub.conductedClasses > 0
              ? computeProjectedPercentage(
                  sub.attendedClasses,
                  sub.conductedClasses,
                  sub.remainingClasses,
                  Math.round(sub.remainingClasses * sBlend)
                )
              : null,
          worstCase:
            sub.conductedClasses + sub.remainingClasses > 0
              ? computeProjectedPercentage(
                  sub.attendedClasses,
                  sub.conductedClasses,
                  sub.remainingClasses,
                  Math.floor(sub.remainingClasses * Math.max(0.2, sBlend - 0.35))
                )
              : null,
          classesRequiredToReachThreshold: sReq.classesNeeded,
        }
      }),
      assumptions,
      isSimulation: true,
      predictionMethod: 'statistical-linear-projection',
      generatedAt: new Date().toISOString(),
    }

    // Persist forecast snapshot silently
    const doc = {
      studentId: profile.studentId,
      subjectId: filters.subjectId || null,
      currentAttendance: currentAttendance ?? 0,
      remainingClasses: remaining,
      bestCase: bestCase ?? 0,
      expectedCase: expectedCase ?? 0,
      worstCase: worstCase ?? 0,
      assumptions,
      generatedAt: new Date(),
    }
    if (isDbConnected()) {
      try {
        await AttendanceForecastModel.create(doc)
      } catch (_e) {}
    } else {
      phase4Store.forecasts.unshift(doc)
      if (phase4Store.forecasts.length > 50) phase4Store.forecasts.length = 50
    }

    return result
  },

  async simulateScenario(input: SimulationScenarioInput, actor: ActorContext) {
    const role = normalizeRole(actor.role)
    if (role === 'student' && input.studentId !== actor.userId) {
      throw new AppValidationError('Forbidden: Students can only run scenarios for their own attendance.', 403)
    }

    const base = await this.getStudentForecast(input.studentId, actor, {
      subjectId: input.subjectId,
      remainingClasses: input.remainingClassesOverride,
    })

    const conducted = base.conductedClasses
    const attended = base.attendedClasses
    const remaining = base.remainingClasses
    const threshold = input.requiredThreshold ?? base.requiredThreshold

    let simulatedFutureAttended = remaining
    let scenarioLabel = 'Attend all remaining classes'
    const scenarioAssumptions: string[] = []

    if (input.mode === 'attend_all') {
      simulatedFutureAttended = remaining
      scenarioLabel = `Attend all ${remaining} remaining classes`
      scenarioAssumptions.push(`Assumes 100% (${remaining}/${remaining}) attendance across remaining sessions.`)
    } else if (input.mode === 'miss_next') {
      const missCount = Math.min(remaining, 1)
      simulatedFutureAttended = Math.max(0, remaining - missCount)
      scenarioLabel = 'Miss the next 1 class, attend remainder'
      scenarioAssumptions.push(
        remaining > 0
          ? `Assumes 1 absence in the upcoming class followed by attending ${simulatedFutureAttended} remaining classes.`
          : '0 remaining classes scheduled; simulation equals current state.'
      )
    } else if (input.mode === 'miss_n') {
      const n = Math.max(0, Math.min(remaining, Math.round(input.missedFutureClasses ?? 1)))
      simulatedFutureAttended = Math.max(0, remaining - n)
      scenarioLabel = `Miss ${n} of ${remaining} remaining classes`
      scenarioAssumptions.push(`Assumes ${n} missed sessions and ${simulatedFutureAttended} attended sessions ahead.`)
    } else if (input.mode === 'target_rate') {
      const pct = clamp(Number(input.futureAttendancePercentage ?? 80), 0, 100)
      simulatedFutureAttended = Math.round((pct / 100) * remaining)
      scenarioLabel = `Attend ${pct}% of remaining classes`
      scenarioAssumptions.push(`Assumes attending ${pct}% (${simulatedFutureAttended}/${remaining}) of remaining classes.`)
    }

    const projectedAttendance =
      conducted + remaining > 0
        ? computeProjectedPercentage(attended, conducted, remaining, simulatedFutureAttended)
        : 0

    const req = computeClassesRequiredForTarget(attended, conducted, threshold)
    const afterMissTotalConducted = conducted + remaining
    const meetsRequirement = projectedAttendance >= threshold

    return {
      isSimulation: true,
      disclaimer: 'Mathematical scenario simulation only — not a guaranteed prediction.',
      scenarioLabel,
      mode: input.mode,
      studentId: base.studentId,
      studentName: base.studentName,
      conductedClasses: conducted,
      attendedClasses: attended,
      remainingClasses: remaining,
      simulatedFutureAttended,
      simulatedFutureMissed: Math.max(0, remaining - simulatedFutureAttended),
      currentAttendance: base.currentAttendance,
      projectedAttendance,
      deltaFromCurrent: base.currentAttendance !== null ? round1(projectedAttendance - base.currentAttendance) : null,
      requiredThreshold: threshold,
      meetsRequirement,
      classesRequiredToReachThreshold: req.classesNeeded,
      isRecoveryPossible: req.achievableWithRemaining(remaining),
      safeSkipsAllowed: Math.max(
        0,
        Math.floor(attended + remaining - (threshold / 100) * afterMissTotalConducted)
      ),
      assumptions: [...scenarioAssumptions, ...base.assumptions],
    }
  },
}
