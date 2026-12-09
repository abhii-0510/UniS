import { academicService, refId } from '../../services/academicService'
import { attendanceEngine, registerAttendanceEventHook } from '../../services/attendanceEngine.service'
import { registerTimetableEventHook } from '../../services/academicService'
import { analyticsAggregationService } from '../ai/analyticsAggregation.service'
import { notificationService } from './notification.service'

/**
 * Registers real-time notification event listeners onto Phase 2 Timetable & Phase 3 Attendance engines.
 * Uses a safe lazy hook pattern to prevent circular imports.
 */
export function wirePhase5EventBridges() {
  registerAttendanceEventHook(async (event) => {
    try {
      if (event.type === 'ATTENDANCE_MARKED') {
        const subName = event.subjectName || 'Class Session'
        await notificationService.createAndDispatch({
          recipientId: event.studentId,
          title: `Attendance Recorded (${event.status.toUpperCase()})`,
          message: `Your attendance for ${subName} (${event.sessionCode}) has been recorded successfully as ${event.status}.`,
          category: 'attendance_marked',
          priority: 'normal',
          relatedEntity: { type: 'session', id: event.sessionId, name: event.sessionCode },
          actionUrl: '/student/history',
          dedupeKey: `att_marked:${event.sessionId}:${event.studentId}`,
        })

        // Alert faculty if suspicious anti-proxy risk flags detected (no GPS coords leaked)
        if (event.verificationStatus === 'suspicious') {
          await notificationService.createAndDispatch({
            recipientId: event.facultyId,
            title: `Security Alert: Suspicious Verification (${event.sessionCode})`,
            message: `A student check-in triggered high risk verification flags (${(event.riskFlags || []).join(', ')}). Review recommended in live monitor.`,
            category: 'system_security_alert',
            priority: 'urgent',
            isMandatory: true,
            relatedEntity: { type: 'session', id: event.sessionId, name: event.sessionCode },
            actionUrl: `/faculty/sessions/${event.sessionId}`,
            dedupeKey: `suspicious:${event.sessionId}:${event.studentId}`,
          })
        }

        // Check actual attendance vs institutional threshold cleanly (never fabricated)
        const thresholds = analyticsAggregationService.getThresholds()
        const sum = await attendanceEngine.getStudentSummary(event.studentId)
        if (sum.total >= 2 && sum.overallPercentage < thresholds.requiredPercentage) {
          await notificationService.createAndDispatch({
            recipientId: event.studentId,
            title: `Low Attendance Warning (${sum.overallPercentage}%)`,
            message: `Your recorded attendance is ${sum.overallPercentage}% (${sum.attended}/${sum.total} classes), below the ${thresholds.requiredPercentage}% university requirement.`,
            category: 'low_attendance_warning',
            priority: 'high',
            isMandatory: true,
            relatedEntity: { type: 'student', id: event.studentId },
            actionUrl: '/student/analytics',
            dedupeKey: `low_warn:${event.studentId}:${new Date().toISOString().slice(0, 10)}`,
          })
        }
      } else if (event.type === 'VERIFICATION_FAILED') {
        await notificationService.createAndDispatch({
          recipientId: event.studentId,
          title: `Attendance Verification Failed`,
          message: `Your attendance verification could not be completed (${event.flag}). Move inside classroom geofence or scan the active QR code.`,
          category: 'attendance_failed',
          priority: 'high',
          relatedEntity: { type: 'session', id: event.sessionId },
          actionUrl: '/student/mark-attendance',
          dedupeKey: `att_fail:${event.sessionId}:${event.studentId}:${event.flag}`,
        })

        if (event.flag === 'QR_REPLAY_ATTEMPT' && event.facultyId) {
          await notificationService.createAndDispatch({
            recipientId: event.facultyId,
            title: `QR Replay Attempt Blocked`,
            message: `A duplicate/replayed QR token submission was blocked during live session (${event.sessionCode || event.sessionId}).`,
            category: 'system_security_alert',
            priority: 'urgent',
            isMandatory: true,
            relatedEntity: { type: 'session', id: event.sessionId },
            actionUrl: `/faculty/sessions/${event.sessionId}`,
            dedupeKey: `qr_replay:${event.sessionId}:${event.studentId}`,
          })
        }
      } else if (event.type === 'SESSION_STARTED') {
        const enrollments = await academicService.listEnrollments({
          program: event.programId,
          semester: event.semesterId,
          section: event.section,
          status: 'active',
        })
        for (const enr of enrollments) {
          const sid = refId(enr.student)
          await notificationService.createAndDispatch({
            recipientId: sid,
            title: `Class Attendance Open: ${event.subjectCode || event.sessionCode}`,
            message: `${event.subjectName || 'Live class'} (${event.section}) attendance session is now active. Check in before window closes.`,
            category: 'class_starting_soon',
            priority: 'high',
            relatedEntity: { type: 'session', id: event.sessionId, name: event.sessionCode },
            actionUrl: '/student/mark-attendance',
            dedupeKey: `sess_start:${event.sessionId}:${sid}`,
          })
        }
      } else if (event.type === 'CORRECTION_APPLIED') {
        await notificationService.createAndDispatch({
          recipientId: event.studentId,
          title: `Attendance Record Updated (${event.newStatus.toUpperCase()})`,
          message: `Your attendance record was updated from ${event.oldStatus} to ${event.newStatus}. Reason: ${event.reason}`,
          category: 'correction_resolved',
          priority: 'normal',
          relatedEntity: { type: 'session', id: event.sessionId },
          actionUrl: '/student/history',
          dedupeKey: `corr:${event.recordId}:${event.newStatus}:${Date.now()}`,
        })
      }
    } catch (_e) {
      // Never allow auxiliary notification failure to abort core attendance pipeline
    }
  })

  registerTimetableEventHook(async (event) => {
    try {
      const recipients = new Set<string>()
      if (event.facultyId) recipients.add(event.facultyId)

      if (event.programId && event.semesterId && event.section) {
        const enrollments = await academicService.listEnrollments({
          program: event.programId,
          semester: event.semesterId,
          section: event.section,
          status: 'active',
        })
        for (const enr of enrollments) recipients.add(refId(enr.student))
      }

      const isCancelOrRemoved = event.type === 'TIMETABLE_DELETED' || event.status === 'inactive'
      const title = isCancelOrRemoved
        ? `Class Cancelled / Slot Removed (${event.section || 'Timetable'})`
        : event.type === 'TIMETABLE_UPDATED'
        ? `Timetable Rescheduled (${event.section || ''})`
        : `New Timetable Slot Scheduled (${event.section || ''})`

      const message = `${event.subjectCode ? `${event.subjectCode} ` : ''}${event.weekday || ''} ${event.startTime || ''}-${event.endTime || ''} ${event.roomNumber ? `in ${event.roomNumber}` : ''}`.trim()

      for (const uid of Array.from(recipients)) {
        await notificationService.createAndDispatch({
          recipientId: uid,
          title,
          message,
          category: isCancelOrRemoved ? 'class_cancelled_rescheduled' : 'timetable_changed',
          priority: isCancelOrRemoved ? 'high' : 'normal',
          relatedEntity: { type: 'timetable', id: event.entryId },
          actionUrl: '/student/weekly-timetable',
          dedupeKey: `tt:${event.type}:${event.entryId}:${uid}:${Date.now()}`,
        })
      }
    } catch (_e) {}
  })
}
