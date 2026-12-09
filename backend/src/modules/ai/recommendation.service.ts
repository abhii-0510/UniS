import { AIInsightModel, AIInsightSeverity } from '../../models/AIInsight.model'
import { isDbConnected } from '../../config/db'
import { ActorContext, AnalyticsFilters } from './ai.types'
import { analyticsAggregationService, normalizeRole, phase4Store } from './analyticsAggregation.service'
import { riskPredictionService } from './riskPrediction.service'
import { computeClassesRequiredForTarget } from './forecasting.service'
import { absenteeismDetectionService } from './absenteeismDetection.service'

export interface SmartInsight {
  id: string
  title: string
  description: string
  category: 'risk' | 'decline' | 'threshold' | 'section' | 'improvement' | 'pattern' | 'data_status'
  severity: AIInsightSeverity
  relatedEntity: {
    type: 'university' | 'department' | 'program' | 'subject' | 'section' | 'student'
    id: string
    name: string
  }
  supportingMetrics: Record<string, any>
  recommendation: string
  reason: string
  generatedAt: string
}

export const recommendationService = {
  async generateInsightsAndRecommendations(actor: ActorContext, filters: AnalyticsFilters = {}) {
    const role = normalizeRole(actor.role)
    const [aggregates, riskRes, patternsRes] = await Promise.all([
      analyticsAggregationService.computeAggregates(actor, filters),
      riskPredictionService.listRiskStudents(actor, filters),
      absenteeismDetectionService.detectPatterns(actor, filters),
    ])

    const thresholds = analyticsAggregationService.getThresholds()
    const nowIso = new Date().toISOString()
    const insights: SmartInsight[] = []

    if (aggregates.studentsWithDataCount === 0) {
      insights.push({
        id: 'ins-empty-data',
        title: 'Insufficient Attendance Sessions for Trend Insights',
        description:
          'No completed attendance sessions match the current scope and filter criteria. Recommendations require conducted class history.',
        category: 'data_status',
        severity: 'info',
        relatedEntity: { type: 'university', id: 'unis', name: 'UniS Analytics Scope' },
        supportingMetrics: {
          conductedSessions: aggregates.totalConductedSessions,
          studentsAnalyzed: aggregates.totalStudentsAnalyzed,
        },
        recommendation:
          'Complete scheduled attendance sessions with geofencing/QR verification before running automated risk reviews.',
        reason: 'Zero conducted attendance records exist in current filter selection.',
        generatedAt: nowIso,
      })

      return {
        insights,
        recommendations: insights,
        summary: {
          total: insights.length,
          critical: 0,
          high: 0,
          warning: 0,
          positive: 0,
        },
        dataSource: aggregates.dataSource,
        includesSeedData: aggregates.includesSeedData,
      }
    }

    // 1. Students currently below institutional threshold
    const belowReq = riskRes.students.filter(
      (s) => !s.hasInsufficientData && (s.currentAttendance ?? 100) < thresholds.requiredPercentage
    )
    for (const s of belowReq) {
      const req = computeClassesRequiredForTarget(
        s.attendedClasses,
        s.conductedClasses,
        thresholds.requiredPercentage
      )
      const rem = s.subjectBreakdown.reduce((sum, x) => sum + x.remainingClasses, 0)
      const affectedSubs = s.subjectBreakdown
        .filter((sub) => sub.conductedClasses > 0 && (sub.attendancePercentage ?? 100) < thresholds.requiredPercentage)
        .map((sub) => `${sub.subjectCode} (${sub.attendancePercentage}%)`)

      insights.push({
        id: `ins-below-${s.studentId}`,
        title: `${role === 'student' ? 'Personal' : s.studentName + ' (' + s.erpId + ')'} Below ${thresholds.requiredPercentage}% Requirement`,
        description: `Recorded attendance is ${s.currentAttendance}% (${s.attendedClasses}/${s.conductedClasses} classes).${affectedSubs.length ? ` Weak subjects: ${affectedSubs.join(', ')}.` : ''}`,
        category: 'threshold',
        severity: (s.currentAttendance ?? 100) < 65 ? 'critical' : 'high',
        relatedEntity: { type: 'student', id: s.studentId, name: s.studentName },
        supportingMetrics: {
          currentAttendance: s.currentAttendance,
          attended: s.attendedClasses,
          conducted: s.conductedClasses,
          classesNeededToRecover: req.classesNeeded,
          estimatedRemainingClasses: rem,
          riskCategory: s.riskCategory,
        },
        recommendation:
          req.classesNeeded > 0
            ? req.achievableWithRemaining(rem)
              ? `Review attendance history and ensure attendance in at least ${req.classesNeeded} upcoming classes (out of ${rem} estimated remaining) to recover to ${thresholds.requiredPercentage}%.`
              : `Attending all ${rem} remaining classes reaches below ${thresholds.requiredPercentage}%; schedule faculty review and verify any missed-session records.`
            : 'Maintain consistent attendance in upcoming sessions.',
        reason: `Observed attendance (${s.currentAttendance}%) is below the configured ${thresholds.requiredPercentage}% institutional threshold.`,
        generatedAt: nowIso,
      })
    }

    // 2. Declining attendance trajectory
    const decliningSubjects = aggregates.subjects.filter(
      (sub) => sub.conductedInstances > 0 && sub.trendDelta <= -5
    )
    for (const sub of decliningSubjects) {
      insights.push({
        id: `ins-sub-decline-${sub.subjectId}`,
        title: `Declining Attendance Trend in ${sub.code} – ${sub.name}`,
        description: `Average subject turnout is ${sub.averageAttendance}% with a recent trajectory change of ${sub.trendDelta} percentage points (${sub.atRiskStudents} students below ${thresholds.requiredPercentage}%).`,
        category: 'decline',
        severity: sub.trendDelta <= -15 || (sub.averageAttendance ?? 100) < 75 ? 'high' : 'warning',
        relatedEntity: { type: 'subject', id: sub.subjectId, name: `${sub.code} ${sub.name}` },
        supportingMetrics: {
          averageAttendance: sub.averageAttendance,
          trendDelta: sub.trendDelta,
          atRiskStudents: sub.atRiskStudents,
          conductedInstances: sub.conductedInstances,
        },
        recommendation:
          role === 'student'
            ? `Prioritize attending upcoming ${sub.code} classes to stabilize subject percentage.`
            : `Recommend early student notification and subject faculty follow-up for ${sub.code} (${sub.name}).`,
        reason: `Measured ${sub.trendDelta}% negative delta between earlier and recent completed sessions.`,
        generatedAt: nowIso,
      })
    }

    // 3. Section-level low turnout (admin & faculty)
    if (role !== 'student') {
      const sectionGroups = new Map<string, typeof riskRes.students>()
      for (const s of riskRes.students) {
        if (s.hasInsufficientData) continue
        const key = `${s.programCode} • ${s.section}`
        if (!sectionGroups.has(key)) sectionGroups.set(key, [])
        sectionGroups.get(key)!.push(s)
      }

      for (const [secKey, members] of sectionGroups.entries()) {
        const secAvg = Number(
          (members.reduce((sum, x) => sum + (x.currentAttendance || 0), 0) / members.length).toFixed(1)
        )
        const lowCount = members.filter((x) => (x.currentAttendance || 0) < thresholds.requiredPercentage).length
        if (secAvg < 80 || lowCount > 0) {
          insights.push({
            id: `ins-section-${secKey.replace(/\s+/g, '-')}`,
            title: `Section Attention Needed: ${secKey}`,
            description: `Section average attendance is ${secAvg}% with ${lowCount} of ${members.length} analyzed students below ${thresholds.requiredPercentage}%.`,
            category: 'section',
            severity: secAvg < 75 ? 'high' : 'warning',
            relatedEntity: { type: 'section', id: secKey, name: secKey },
            supportingMetrics: {
              sectionAverage: secAvg,
              belowThresholdStudents: lowCount,
              totalStudents: members.length,
            },
            recommendation: `Recommend departmental section review for ${secKey} and targeted check-in on low-turnout subjects.`,
            reason: `Aggregated section attendance metrics indicate ${lowCount} students under threshold.`,
            generatedAt: nowIso,
          })
        }
      }

      // 4. Most improved departments (positive signal)
      const improvedDepts = aggregates.departments
        .filter((d) => d.conductedInstances > 0 && d.avgImprovementDelta > 0)
        .sort((a, b) => b.avgImprovementDelta - a.avgImprovementDelta)
      for (const dept of improvedDepts.slice(0, 2)) {
        insights.push({
          id: `ins-dept-improve-${dept.departmentId}`,
          title: `Positive Progress in ${dept.name} (${dept.code})`,
          description: `${dept.name} shows +${dept.avgImprovementDelta}% improvement in recent sessions with an average attendance of ${dept.averageAttendance}%.`,
          category: 'improvement',
          severity: 'positive',
          relatedEntity: { type: 'department', id: dept.departmentId, name: dept.name },
          supportingMetrics: {
            averageAttendance: dept.averageAttendance,
            improvementDelta: dept.avgImprovementDelta,
            studentsAnalyzed: dept.analyzedStudents,
          },
          recommendation: `Acknowledge positive attendance trajectory across ${dept.code} sections and sustain current check-in cadence.`,
          reason: `Measured +${dept.avgImprovementDelta}% positive gain in recent vs earlier classes.`,
          generatedAt: nowIso,
        })
      }
    }

    // 5. Improving individual progress (students / faculty / admin)
    for (const p of aggregates.ctx.profiles) {
      if (p.conductedClasses >= 3 && p.trendDelta !== null && p.trendDelta >= 8) {
        insights.push({
          id: `ins-stu-improve-${p.studentId}`,
          title:
            role === 'student'
              ? 'Your Recent Attendance Is Improving'
              : `Attendance Improvement: ${p.studentName} (${p.erpId})`,
          description: `Recent attendance rose to ${p.recentAttendance}% (+${p.trendDelta}% compared to earlier sessions).`,
          category: 'improvement',
          severity: 'positive',
          relatedEntity: { type: 'student', id: p.studentId, name: p.studentName },
          supportingMetrics: {
            priorAttendance: p.priorAttendance,
            recentAttendance: p.recentAttendance,
            improvementDelta: p.trendDelta,
          },
          recommendation: 'Highlight positive momentum and continue maintaining regular session check-ins.',
          reason: `Recent session window shows +${p.trendDelta}% higher attendance rate than prior baseline.`,
          generatedAt: nowIso,
        })
      }
    }

    // 6. Top absenteeism statistical pattern insights
    for (const pat of patternsRes.patterns.slice(0, 3)) {
      insights.push({
        id: `ins-pat-${pat.id}`,
        title: `${pat.detectedPattern} (${pat.studentName})`,
        description: `${pat.frequency} observed across ${pat.timePeriod}. ${pat.statisticalNote}`,
        category: 'pattern',
        severity: pat.severity === 'critical' ? 'critical' : pat.severity === 'high' ? 'high' : 'warning',
        relatedEntity: { type: 'student', id: pat.studentId, name: pat.studentName },
        supportingMetrics: {
          patternType: pat.patternType,
          frequency: pat.frequency,
          timePeriod: pat.timePeriod,
        },
        recommendation: pat.suggestedReviewAction,
        reason: `Statistical attendance observation (${pat.patternType}) over recorded classes.`,
        generatedAt: nowIso,
      })
    }

    // Deduplicate by id and persist top verified insights
    const uniqueInsights = Array.from(new Map(insights.map((i) => [i.id, i])).values())
    const sevOrder: Record<AIInsightSeverity, number> = {
      critical: 5,
      high: 4,
      warning: 3,
      positive: 2,
      info: 1,
    }
    uniqueInsights.sort((a, b) => sevOrder[b.severity] - sevOrder[a.severity])

    if (role === 'admin' && uniqueInsights.length > 0) {
      if (isDbConnected()) {
        try {
          await AIInsightModel.insertMany(
            uniqueInsights.slice(0, 8).map((ins) => ({
              title: ins.title,
              description: ins.description,
              category: ins.category,
              severity: ins.severity,
              relatedEntity: ins.relatedEntity,
              supportingMetrics: ins.supportingMetrics,
              recommendation: ins.recommendation,
              generatedAt: new Date(),
            }))
          )
        } catch (_e) {}
      } else {
        phase4Store.insights = uniqueInsights.slice(0, 20)
      }
    }

    return {
      insights: uniqueInsights,
      recommendations: uniqueInsights,
      summary: {
        total: uniqueInsights.length,
        critical: uniqueInsights.filter((x) => x.severity === 'critical').length,
        high: uniqueInsights.filter((x) => x.severity === 'high').length,
        warning: uniqueInsights.filter((x) => x.severity === 'warning').length,
        positive: uniqueInsights.filter((x) => x.severity === 'positive').length,
      },
      dataSource: aggregates.dataSource,
      includesSeedData: aggregates.includesSeedData,
    }
  },
}
