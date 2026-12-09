import { v4 as uuidv4 } from 'uuid'
import { academicService, AppValidationError, refId } from '../../services/academicService'
import { attendanceEngine } from '../../services/attendanceEngine.service'
import { userService } from '../../services/userService'
import { phase5Store } from './notification.store'
import { notificationService } from './notification.service'
import { sanitizePlainText } from './notification.types'
import { auditService } from '../audit/audit.service'

export const correctionRequestService = {
  async submitRequest(params: {
    studentId: string
    sessionId: string
    requestedStatus?: 'present' | 'late' | 'excused'
    reason: string
  }) {
    const cleanReason = sanitizePlainText(params.reason, 500)
    if (!params.sessionId || !cleanReason) {
      throw new AppValidationError('sessionId and reason are required for a correction request.', 400)
    }

    const session = await attendanceEngine.getSessionById(params.sessionId)
    if (!session) throw new AppValidationError('Attendance session not found.', 404)

    // Verify student enrollment in that section
    const enrollments = await academicService.listEnrollments({
      student: params.studentId,
      program: refId(session.programId),
      semester: refId(session.semesterId),
      section: session.section,
      status: 'active',
    })
    if (enrollments.length === 0) {
      throw new AppValidationError('Forbidden: Not enrolled in this class section.', 403)
    }

    const existingPending = phase5Store.correctionRequests.find(
      (r) => r.studentId === params.studentId && r.sessionId === params.sessionId && r.status === 'pending'
    )
    if (existingPending) {
      throw new AppValidationError('A pending correction request already exists for this session.', 409)
    }

    const student = await userService.findById(params.studentId)
    const facId = refId(session.facultyId)
    const subName = session.subjectId?.name || session.sessionCode
    const reqObj = {
      id: `creq-${uuidv4().slice(0, 8)}`,
      studentId: params.studentId,
      studentName: student?.name || 'Student',
      studentErpId: student?.erpId || '',
      sessionId: params.sessionId,
      sessionCode: session.sessionCode,
      subjectName: subName,
      facultyId: facId,
      requestedStatus: params.requestedStatus || 'present',
      reason: cleanReason,
      status: 'pending' as 'pending' | 'approved' | 'rejected',
      resolutionNote: '',
      resolvedBy: null as string | null,
      resolvedAt: null as Date | null,
      createdAt: new Date(),
    }

    phase5Store.correctionRequests.unshift(reqObj)

    await attendanceEngine.recordAudit({
      actorId: params.studentId,
      studentId: params.studentId,
      sessionId: params.sessionId,
      action: 'CORRECTION_REQUEST_SUBMITTED',
      newValue: { requestedStatus: reqObj.requestedStatus },
      reason: cleanReason,
    })

    // Notify assigned faculty immediately (never leak sensitive PII)
    await auditService.log({
      actorId: params.studentId,
      actorRole: 'student',
      action: 'CORRECTION_REQUESTED',
      targetEntity: 'CorrectionRequest',
      targetId: reqObj.id,
      afterValue: { sessionId: params.sessionId, requestedStatus: reqObj.requestedStatus },
      outcome: 'success',
      reason: cleanReason,
    })

    await notificationService.createAndDispatch({
      recipientId: facId,
      title: `Pending Attendance Correction Request (${session.sessionCode})`,
      message: `${reqObj.studentName} (${reqObj.studentErpId}) requested correction to "${reqObj.requestedStatus}" for ${subName}. Reason: ${cleanReason}`,
      category: 'correction_requested',
      priority: 'high',
      relatedEntity: { type: 'correction_request', id: reqObj.id, name: session.sessionCode },
      actionUrl: '/faculty/notifications',
      dedupeKey: `creq:${reqObj.id}`,
    })

    return reqObj
  },

  async listRequests(actor: { userId: string; role: string }) {
    const norm = actor.role === 'employee' ? 'faculty' : actor.role
    if (norm === 'student') {
      return phase5Store.correctionRequests.filter((r) => r.studentId === actor.userId)
    }
    if (norm === 'faculty') {
      return phase5Store.correctionRequests.filter((r) => r.facultyId === actor.userId)
    }
    return phase5Store.correctionRequests
  },

  async resolveRequest(params: {
    requestId: string
    decision: 'approved' | 'rejected'
    resolutionNote?: string
    actor: { userId: string; role: string }
  }) {
    const reqObj = phase5Store.correctionRequests.find((r) => r.id === params.requestId)
    if (!reqObj) throw new AppValidationError('Correction request not found.', 404)

    const norm = params.actor.role === 'employee' ? 'faculty' : params.actor.role
    if (norm !== 'admin' && reqObj.facultyId !== params.actor.userId) {
      throw new AppValidationError('Forbidden: Only assigned faculty or admins can resolve this request.', 403)
    }
    if (reqObj.status !== 'pending') {
      throw new AppValidationError(`Correction request has already been ${reqObj.status}.`, 400)
    }

    reqObj.status = params.decision
    reqObj.resolutionNote = sanitizePlainText(params.resolutionNote || '', 300)
    reqObj.resolvedBy = params.actor.userId
    reqObj.resolvedAt = new Date()

    if (params.decision === 'approved') {
      await attendanceEngine.manualMarkAttendance({
        sessionId: reqObj.sessionId,
        studentId: reqObj.studentId,
        status: reqObj.requestedStatus,
        reason: `Correction request approved: ${reqObj.reason}`,
        actor: params.actor,
      })
    } else {
      await attendanceEngine.recordAudit({
        actorId: params.actor.userId,
        studentId: reqObj.studentId,
        sessionId: reqObj.sessionId,
        action: 'CORRECTION_REQUEST_REJECTED',
        reason: reqObj.resolutionNote || 'Correction request declined by faculty',
      })
    }

    await auditService.log({
      actorId: params.actor.userId,
      actorRole: params.actor.role,
      action: params.decision === 'approved' ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED',
      targetEntity: 'CorrectionRequest',
      targetId: reqObj.id,
      afterValue: { decision: params.decision, studentId: reqObj.studentId, requestedStatus: reqObj.requestedStatus },
      outcome: 'success',
      reason: reqObj.resolutionNote || reqObj.reason,
    })

    await notificationService.createAndDispatch({
      recipientId: reqObj.studentId,
      title: `Attendance Correction ${params.decision === 'approved' ? 'Approved' : 'Rejected'}`,
      message:
        params.decision === 'approved'
          ? `Your attendance correction request for ${reqObj.subjectName} (${reqObj.sessionCode}) has been approved and updated to ${reqObj.requestedStatus}.`
          : `Your attendance correction request for ${reqObj.subjectName} (${reqObj.sessionCode}) was rejected.${reqObj.resolutionNote ? ` Note: ${reqObj.resolutionNote}` : ''}`,
      category: 'correction_resolved',
      priority: 'high',
      relatedEntity: { type: 'session', id: reqObj.sessionId, name: reqObj.sessionCode },
      actionUrl: '/student/history',
      dedupeKey: `creq_resolved:${reqObj.id}`,
    })

    return reqObj
  },
}
