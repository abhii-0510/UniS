import { ActorContext, AnalyticsFilters } from './ai.types'
import { analyticsAggregationService, normalizeRole } from './analyticsAggregation.service'

export type PatternSeverity = 'low' | 'moderate' | 'high' | 'critical'

export interface AbsenteeismPatternItem {
  id: string
  studentId: string
  studentName: string
  erpId: string
  departmentName: string
  section: string
  subjectId: string | null
  subjectCode: string
  subjectName: string
  patternType:
    | 'CONSECUTIVE_ABSENCES'
    | 'FREQUENT_MONDAY_ABSENCES'
    | 'FREQUENT_FRIDAY_ABSENCES'
    | 'SUBJECT_SPECIFIC_ABSENTEEISM'
    | 'SUDDEN_ATTENDANCE_DECLINE'
    | 'REPEATED_LATE_ARRIVALS'
    | 'IRREGULAR_ATTENDANCE'
  detectedPattern: string
  frequency: string
  timePeriod: string
  severity: PatternSeverity
  statisticalNote: string
  suggestedReviewAction: string
}

const OBSERVATION_DISCLAIMER =
  'Statistical observation from recorded class attendance only; does not infer personal reasons or constitute misconduct.'

export const absenteeismDetectionService = {
  async detectPatterns(actor: ActorContext, filters: AnalyticsFilters = {}) {
    const role = normalizeRole(actor.role)
    const ctx = await analyticsAggregationService.buildAuthorizedContext(actor, filters)
    const thresholds = analyticsAggregationService.getThresholds()
    const patterns: AbsenteeismPatternItem[] = []

    for (const p of ctx.profiles) {
      // Respect student isolation cleanly
      if (role === 'student' && p.studentId !== actor.userId) continue
      if (p.conductedClasses < 2) continue

      const firstDate = p.chronologicalTimeline[0]?.date.slice(0, 10) || ''
      const lastDate = p.chronologicalTimeline[p.chronologicalTimeline.length - 1]?.date.slice(0, 10) || ''
      const periodLabel = firstDate && lastDate ? `${firstDate} to ${lastDate}` : 'Current period'

      // 1. Consecutive absences (trailing >= 2 or maxStreak >= 3)
      if (p.maxConsecutiveAbsences >= thresholds.consecutiveAbsenceAlert) {
        const activeStreak = p.consecutiveAbsences >= thresholds.consecutiveAbsenceAlert
        const streakLen = activeStreak ? p.consecutiveAbsences : p.maxConsecutiveAbsences
        patterns.push({
          id: `pat-consec-${p.studentId}`,
          studentId: p.studentId,
          studentName: p.studentName,
          erpId: p.erpId,
          departmentName: p.departmentName,
          section: p.section,
          subjectId: null,
          subjectCode: 'ALL',
          subjectName: 'Multiple / Overall Subjects',
          patternType: 'CONSECUTIVE_ABSENCES',
          detectedPattern: activeStreak
            ? `Active streak of ${streakLen} consecutive absences`
            : `Recorded ${streakLen} consecutive absences`,
          frequency: `${streakLen} consecutive sessions`,
          timePeriod: periodLabel,
          severity: streakLen >= 4 ? 'critical' : streakLen >= 3 ? 'high' : 'moderate',
          statisticalNote: OBSERVATION_DISCLAIMER,
          suggestedReviewAction:
            'Recommend faculty advisor check-in and verify recent attendance history with student.',
        })
      }

      // 2. Frequent Monday or Friday absences
      for (const targetDay of ['Monday', 'Friday'] as const) {
        const daySessions = p.chronologicalTimeline.filter((t) => t.weekday === targetDay)
        if (daySessions.length >= 2) {
          const dayAbsent = daySessions.filter((t) => t.status === 'absent').length
          const dayAbsentRate = (dayAbsent / daySessions.length) * 100
          if (dayAbsent >= 2 && dayAbsentRate >= 50) {
            patterns.push({
              id: `pat-${targetDay.toLowerCase()}-${p.studentId}`,
              studentId: p.studentId,
              studentName: p.studentName,
              erpId: p.erpId,
              departmentName: p.departmentName,
              section: p.section,
              subjectId: null,
              subjectCode: targetDay.slice(0, 3).toUpperCase(),
              subjectName: `${targetDay} Sessions`,
              patternType: targetDay === 'Monday' ? 'FREQUENT_MONDAY_ABSENCES' : 'FREQUENT_FRIDAY_ABSENCES',
              detectedPattern: `Higher absence rate on ${targetDay} classes`,
              frequency: `${dayAbsent} of ${daySessions.length} ${targetDay} classes missed (${Math.round(dayAbsentRate)}%)`,
              timePeriod: periodLabel,
              severity: dayAbsentRate >= 75 ? 'high' : 'moderate',
              statisticalNote: OBSERVATION_DISCLAIMER,
              suggestedReviewAction: `Review ${targetDay} schedule alignment and notify student of pattern.`,
            })
          }
        }
      }

      // 3. Subject-specific absenteeism
      for (const sub of p.subjectBreakdown) {
        if (
          sub.conductedClasses >= 2 &&
          sub.attendancePercentage < thresholds.requiredPercentage &&
          (p.currentAttendance - sub.attendancePercentage >= 10 || sub.missedClasses >= 2)
        ) {
          patterns.push({
            id: `pat-sub-${p.studentId}-${sub.subjectId}`,
            studentId: p.studentId,
            studentName: p.studentName,
            erpId: p.erpId,
            departmentName: p.departmentName,
            section: p.section,
            subjectId: sub.subjectId,
            subjectCode: sub.subjectCode,
            subjectName: sub.subjectName,
            patternType: 'SUBJECT_SPECIFIC_ABSENTEEISM',
            detectedPattern: `Subject-concentrated low attendance in ${sub.subjectCode}`,
            frequency: `${sub.missedClasses} missed out of ${sub.conductedClasses} sessions (${sub.attendancePercentage}%)`,
            timePeriod: periodLabel,
            severity: sub.attendancePercentage < 60 ? 'high' : 'moderate',
            statisticalNote: OBSERVATION_DISCLAIMER,
            suggestedReviewAction: `Faculty follow-up in ${sub.subjectCode} regarding required 75% attendance target.`,
          })
        }
      }

      // 4. Sudden attendance decline (>= 15% drop from prior window to recent window)
      if (p.conductedClasses >= 4 && p.trendDelta !== null && p.trendDelta <= -15) {
        patterns.push({
          id: `pat-decline-${p.studentId}`,
          studentId: p.studentId,
          studentName: p.studentName,
          erpId: p.erpId,
          departmentName: p.departmentName,
          section: p.section,
          subjectId: null,
          subjectCode: 'TREND',
          subjectName: 'Recent Attendance Window',
          patternType: 'SUDDEN_ATTENDANCE_DECLINE',
          detectedPattern: `Sudden recent decline of ${Math.abs(p.trendDelta)}% vs prior sessions`,
          frequency: `Prior ${p.priorAttendance}% → Recent ${p.recentAttendance}%`,
          timePeriod: periodLabel,
          severity: Math.abs(p.trendDelta) >= 25 ? 'high' : 'moderate',
          statisticalNote: OBSERVATION_DISCLAIMER,
          suggestedReviewAction: 'Initiate supportive advisor outreach to check academic engagement.',
        })
      }

      // 5. Repeated late arrivals
      const latePct = (p.lateCount / p.conductedClasses) * 100
      if (p.lateCount >= 2 && latePct >= thresholds.lateRateAlertPercentage) {
        patterns.push({
          id: `pat-late-${p.studentId}`,
          studentId: p.studentId,
          studentName: p.studentName,
          erpId: p.erpId,
          departmentName: p.departmentName,
          section: p.section,
          subjectId: null,
          subjectCode: 'LATE',
          subjectName: 'Session Check-In Timing',
          patternType: 'REPEATED_LATE_ARRIVALS',
          detectedPattern: 'Repeated late check-ins across conducted sessions',
          frequency: `${p.lateCount} late arrivals in ${p.conductedClasses} sessions (${Math.round(latePct)}%)`,
          timePeriod: periodLabel,
          severity: latePct >= 40 ? 'moderate' : 'low',
          statisticalNote: OBSERVATION_DISCLAIMER,
          suggestedReviewAction: 'Remind student of punctuality grace window closing time.',
        })
      }

      // 6. Irregular attendance cadence (low consistency score + missed classes)
      if (p.conductedClasses >= 5 && p.consistencyScore < 55 && p.missedClasses >= 2) {
        patterns.push({
          id: `pat-irreg-${p.studentId}`,
          studentId: p.studentId,
          studentName: p.studentName,
          erpId: p.erpId,
          departmentName: p.departmentName,
          section: p.section,
          subjectId: null,
          subjectCode: 'CADENCE',
          subjectName: 'Session Regularity',
          patternType: 'IRREGULAR_ATTENDANCE',
          detectedPattern: 'Irregular alternating attendance pattern',
          frequency: `Consistency index ${p.consistencyScore}/100 across ${p.conductedClasses} classes`,
          timePeriod: periodLabel,
          severity: 'moderate',
          statisticalNote: OBSERVATION_DISCLAIMER,
          suggestedReviewAction: 'Monitor session-to-session attendance consistency over upcoming week.',
        })
      }
    }

    const severityRank: Record<PatternSeverity, number> = {
      critical: 4,
      high: 3,
      moderate: 2,
      low: 1,
    }
    patterns.sort((a, b) => severityRank[b.severity] - severityRank[a.severity])

    return {
      patterns,
      summary: {
        totalDetected: patterns.length,
        critical: patterns.filter((x) => x.severity === 'critical').length,
        high: patterns.filter((x) => x.severity === 'high').length,
        moderate: patterns.filter((x) => x.severity === 'moderate').length,
        low: patterns.filter((x) => x.severity === 'low').length,
      },
      disclaimer: OBSERVATION_DISCLAIMER,
      dataSource: ctx.dataset.dataSource,
      includesSeedData: ctx.dataset.includesSeedData,
    }
  },
}
