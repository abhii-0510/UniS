import { academicService, refId } from '../../services/academicService'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { analyticsAggregationService } from '../ai/analyticsAggregation.service'
import { riskPredictionService } from '../ai/riskPrediction.service'
import { absenteeismDetectionService } from '../ai/absenteeismDetection.service'
import { computeClassesRequiredForTarget } from '../ai/forecasting.service'
import { notificationService } from './notification.service'
import { NotificationModel } from '../../models/Notification.model'
import { isDbConnected } from '../../config/db'
import { phase5Store } from './notification.store'

const TODAY_STAMP = () => new Date().toISOString().slice(0, 10)

export const smartReminderService = {
  /**
   * Executes rule-driven attendance & AI analytics reminders using genuine DB telemetry.
   * Built with strict per-day deduplication so users are never repeatedly spammed.
   */
  async runSmartReminders(actor: { userId: string; role: string }) {
    const adminActor = { userId: actor.userId, role: 'admin' }
    const thresholds = analyticsAggregationService.getThresholds()
    const dayKey = TODAY_STAMP()

    const [riskRes, patRes, sessions] = await Promise.all([
      riskPredictionService.listRiskStudents(adminActor, {}),
      absenteeismDetectionService.detectPatterns(adminActor, {}),
      attendanceEngine.listSessionsRaw({ statusIn: ['scheduled', 'active'] }),
    ])

    let sentCount = 0
    let skippedDuplicates = 0
    const pending: Array<Parameters<typeof notificationService.createAndDispatch>[0]> = []

    // 1. Student Low Attendance Warnings & Approach-Threshold Shortage Predictions (Verified Numbers Only)
    for (const stu of riskRes.students) {
      if (stu.hasInsufficientData || stu.currentAttendance === null) continue

      if (stu.currentAttendance < thresholds.requiredPercentage) {
        const req = computeClassesRequiredForTarget(
          stu.attendedClasses,
          stu.conductedClasses,
          thresholds.requiredPercentage
        )
        const weakSub = stu.subjectBreakdown.find(
          (s) => s.conductedClasses > 0 && (s.attendancePercentage ?? 100) < thresholds.requiredPercentage
        )
        pending.push({
          recipientId: stu.studentId,
          title: `Low Attendance Warning (${stu.currentAttendance}%)`,
          message: `Your verified attendance (${stu.attendedClasses}/${stu.conductedClasses} classes = ${stu.currentAttendance}%) is below the ${thresholds.requiredPercentage}% university requirement${weakSub ? ` (notably ${weakSub.subjectName} at ${weakSub.attendancePercentage}%)` : ''}. Attend the next ${req.classesNeeded} consecutive class(es) to recover.`,
          category: 'low_attendance_warning',
          priority: 'high',
          isMandatory: true,
          relatedEntity: { type: 'student', id: stu.studentId, name: stu.studentName },
          actionUrl: '/student/analytics',
          dedupeKey: `smart:low_att:${stu.studentId}:${dayKey}`,
        })
      } else if (
        stu.riskCategory === 'MODERATE' ||
        stu.riskCategory === 'HIGH' ||
        (stu.predictedAttendance !== null && stu.predictedAttendance < thresholds.requiredPercentage)
      ) {
        pending.push({
          recipientId: stu.studentId,
          title: `AI Attendance Shortage Projection (${stu.predictedAttendance}%)`,
          message: `AI Baseline Forecaster estimates your semester turnout may dip toward ${stu.predictedAttendance}% (current: ${stu.currentAttendance}%). Factor: ${stu.contributingFactors[0] || 'Narrow buffer above 75%'}.`,
          category: 'shortage_prediction',
          priority: 'normal',
          relatedEntity: { type: 'student', id: stu.studentId, name: stu.studentName },
          actionUrl: '/student/analytics',
          dedupeKey: `smart:shortage_proj:${stu.studentId}:${dayKey}`,
        })
      }
    }

    // 2. Repeated Absenteeism Pattern Student Notifications (Non-disciplinary observation)
    for (const pat of patRes.patterns) {
      if (pat.patternType === 'CONSECUTIVE_ABSENCES') {
        pending.push({
          recipientId: pat.studentId,
          title: `Attendance Continuity Reminder`,
          message: `System observation: ${pat.detectedPattern} (${pat.frequency}) recorded over ${pat.timePeriod}. Please review your timetable and contact your course faculty if support is needed.`,
          category: 'shortage_prediction',
          priority: pat.severity === 'critical' ? 'high' : 'normal',
          relatedEntity: { type: 'student', id: pat.studentId, name: pat.studentName },
          actionUrl: '/student/history',
          dedupeKey: `smart:pattern_consec:${pat.studentId}:${dayKey}`,
        })
      }
    }

    // 3. Faculty & Class Subject High-Absenteeism Alerts
    const agg = await analyticsAggregationService.computeAggregates(adminActor, {})
    const allSubs = await academicService.listSubjects({})
    const subMap = new Map(allSubs.map((s: any) => [refId(s), s]))

    for (const sub of agg.subjects) {
      if (sub.conductedInstances > 0 && (sub.atRiskStudents > 0 || (sub.averageAttendance ?? 100) < thresholds.requiredPercentage)) {
        const subMeta = subMap.get(sub.subjectId)
        const facId = refId(subMeta?.assignedFaculty)
        if (!facId) continue

        pending.push({
          recipientId: facId,
          title: `Student Attendance Shortage Alert: ${sub.code}`,
          message: `${sub.atRiskStudents} student(s) in ${sub.code} (${sub.name}) are below the ${thresholds.requiredPercentage}% requirement (subject avg: ${sub.averageAttendance}%).`,
          category: 'shortage_prediction',
          priority: 'high',
          relatedEntity: { type: 'subject', id: sub.subjectId, name: sub.name },
          actionUrl: '/faculty/analytics',
          dedupeKey: `smart:fac_sub_shortage:${facId}:${sub.subjectId}:${dayKey}`,
        })
      }
    }

    // 4. Upcoming Class / Scheduled Attendance Session Reminders
    const nowMs = Date.now()
    for (const sess of sessions) {
      const startMs = new Date(sess.startTime).getTime()
      const diffMin = Math.round((startMs - nowMs) / 60000)
      if (diffMin >= -15 && diffMin <= 60) {
        const facId = refId(sess.facultyId)
        const subMeta = subMap.get(refId(sess.subjectId))
        const sessId = refId(sess)

        pending.push({
          recipientId: facId,
          title: `Attendance Session Reminder: ${subMeta?.code || sess.sessionCode}`,
          message: `Your scheduled attendance session ${sess.sessionCode} (${sess.section}) is ready to open.`,
          category: 'class_starting_soon',
          priority: 'high',
          relatedEntity: { type: 'session', id: sessId, name: sess.sessionCode },
          actionUrl: '/faculty/live-session',
          dedupeKey: `smart:sess_fac:${facId}:${sessId}:${dayKey}`,
        })

        // Remind actively enrolled students in that section
        const enrollments = await academicService.listEnrollments({
          program: refId(sess.programId),
          semester: refId(sess.semesterId),
          section: sess.section,
          status: 'active',
        })
        for (const enr of enrollments) {
          const sid = refId(enr.student)
          pending.push({
            recipientId: sid,
            title: `Upcoming Class Session: ${subMeta?.name || sess.section}`,
            message: `${subMeta?.code || ''} (${sess.section}) session ${sess.sessionCode} is scheduled/active. Prepare your browser GPS & QR check-in.`,
            category: 'class_starting_soon',
            priority: 'normal',
            relatedEntity: { type: 'session', id: sessId, name: sess.sessionCode },
            actionUrl: '/student/mark-attendance',
            dedupeKey: `smart:sess_stu:${sid}:${sessId}:${dayKey}`,
          })
        }
      }
    }

    // Pre-filter already-dispatched notifications in one query so repeated runs cost zero per-student roundtrips
    const dedupeKeys = pending.map((p) => p.dedupeKey).filter((k): k is string => Boolean(k))
    const existingKeySet = new Set<string>()
    if (dedupeKeys.length > 0) {
      if (isDbConnected()) {
        const existingDocs = await NotificationModel.find({ dedupeKey: { $in: dedupeKeys } })
          .select('recipientId dedupeKey')
          .lean()
        for (const d of existingDocs) {
          if (d.dedupeKey) existingKeySet.add(`${String(d.recipientId)}|${d.dedupeKey}`)
        }
      } else {
        for (const n of phase5Store.notifications) {
          if (n.dedupeKey) existingKeySet.add(`${String(n.recipientId)}|${n.dedupeKey}`)
        }
      }
    }

    const toDispatch = pending.filter((p) => {
      if (p.dedupeKey && existingKeySet.has(`${String(p.recipientId)}|${p.dedupeKey}`)) {
        skippedDuplicates++
        return false
      }
      return true
    })

    for (let i = 0; i < toDispatch.length; i += 10) {
      const chunk = toDispatch.slice(i, i + 10)
      const results = await Promise.all(chunk.map((item) => notificationService.createAndDispatch(item)))
      for (const out of results) {
        if (out?.notification) sentCount++
        else if (out?.skippedDuplicate) skippedDuplicates++
      }
    }

    return {
      evaluatedStudents: riskRes.students.length,
      detectedPatterns: patRes.patterns.length,
      notificationsCreated: sentCount,
      skippedDuplicates,
      evaluatedAt: new Date().toISOString(),
    }
  },

  /**
   * Computes rule-driven smart message suggestions & optimal send-hour insights
   * strictly from real attendance telemetry & historical notification readAt timestamps.
   */
  async getSmartSuggestions(actor: { userId: string; role: string }) {
    const adminActor = { userId: actor.userId, role: 'admin' }
    const thresholds = analyticsAggregationService.getThresholds()
    const [riskRes, agg, analytics] = await Promise.all([
      riskPredictionService.listRiskStudents(adminActor, {}),
      analyticsAggregationService.computeAggregates(adminActor, {}),
      notificationService.getAdminAnalytics(),
    ])

    // Compute peak read hour from real read notifications
    const readHourCounts = new Map<number, number>()
    const recentDeliveries = analytics.recentDeliveries || []
    void recentDeliveries
    const { isDbConnected } = await import('../../config/db')
    const { NotificationModel } = await import('../../models/Notification.model')
    const { phase5Store } = await import('./notification.store')

    const allNotifs = isDbConnected()
      ? await NotificationModel.find({ readAt: { $ne: null } }).select('readAt').lean()
      : phase5Store.notifications.filter((n) => Boolean(n.readAt))

    for (const n of allNotifs) {
      const hr = new Date(n.readAt).getHours()
      readHourCounts.set(hr, (readHourCounts.get(hr) || 0) + 1)
    }

    let suggestedHourLabel = 'Insufficient historical read data (< 3 read receipts) — using institutional morning default 09:00'
    let peakHour: number | null = null
    if (allNotifs.length >= 3) {
      let bestCount = -1
      for (const [hr, cnt] of readHourCounts.entries()) {
        if (cnt > bestCount) {
          bestCount = cnt
          peakHour = hr
        }
      }
      if (peakHour !== null) {
        const hh = String(peakHour).padStart(2, '0')
        suggestedHourLabel = `${hh}:00 (highest observed read engagement: ${bestCount} of ${allNotifs.length} reads)`
      }
    }

    const suggestions: Array<{
      id: string
      title: string
      message: string
      targetType: 'department' | 'subject' | 'university'
      targetIds: string[]
      priority: 'normal' | 'high'
      reason: string
      requiresHumanApproval: true
    }> = []

    const atRiskCse = riskRes.students.filter(
      (s) => !s.hasInsufficientData && (s.riskCategory === 'HIGH' || s.riskCategory === 'CRITICAL')
    )
    if (atRiskCse.length > 0) {
      const targetDeptId = atRiskCse[0].departmentId
      suggestions.push({
        id: 'sug-risk-nudge',
        title: `Attendance Recovery Support Notice (${thresholds.requiredPercentage}% Requirement)`,
        message: `Friendly reminder: ${atRiskCse.length} student(s) currently require regular upcoming attendance to stay on track for the ${thresholds.requiredPercentage}% criterion. Check your UniS Student Intelligence calculator for personalized class recovery counts.`,
        targetType: 'department',
        targetIds: targetDeptId ? [targetDeptId] : [],
        priority: 'high',
        reason: `Derived from ${atRiskCse.length} student(s) currently flagged HIGH/CRITICAL risk in real attendance records.`,
        requiresHumanApproval: true,
      })
    }

    const lowSub = agg.subjects.find(
      (s) => s.conductedInstances > 0 && (s.averageAttendance ?? 100) < thresholds.requiredPercentage
    )
    if (lowSub) {
      suggestions.push({
        id: `sug-sub-${lowSub.subjectId}`,
        title: `${lowSub.code} Class Turnout Reminder`,
        message: `Course update for ${lowSub.code} (${lowSub.name}): recorded average turnout is ${lowSub.averageAttendance}%. Please attend upcoming scheduled lectures and reach out to course faculty if experiencing scheduling conflicts.`,
        targetType: 'subject',
        targetIds: [lowSub.subjectId],
        priority: 'normal',
        reason: `Verified average turnout in ${lowSub.code} is ${lowSub.averageAttendance}% across ${lowSub.conductedInstances} checks.`,
        requiresHumanApproval: true,
      })
    }

    return {
      readSamplesAnalyzed: allNotifs.length,
      peakReadHour: peakHour,
      suggestedTimingNote: suggestedHourLabel,
      suggestions,
    }
  },
}
