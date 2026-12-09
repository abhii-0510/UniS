import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { userService } from '../services/userService'
import { AuthenticatedRequest } from '../middleware/auth.middleware'
import { sendControllerError } from './phase2.helpers'
import { auditService, extractRequestIp } from '../modules/audit/audit.service'

export const enrollmentsController = {
  async list(req: Request, res: Response) {
    try {
      const { program, academicYear, semester, section, status, search } = req.query as any
      const data = await academicService.listEnrollments({
        program,
        academicYear,
        semester,
        section,
        status,
        search,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async listStudents(_req: Request, res: Response) {
    try {
      const allUsers = await userService.getAllUsersRaw()
      const students = allUsers.filter((u) => u.role === 'student')
      return res.json({ success: true, data: students })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getMy(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' })
      const data = await academicService.listEnrollments({ student: req.user.userId })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await academicService.createEnrollment(req.body)
      if (req.user) {
        await auditService.log({
          actorId: req.user.userId,
          actorRole: req.user.role,
          actorName: req.user.name,
          action: 'ENROLLMENT_CHANGED',
          targetEntity: 'Enrollment',
          targetId: data._id?.toString() || data.id,
          ipAddress: extractRequestIp(req),
          afterValue: { student: req.body.student, program: req.body.program, section: req.body.section },
          outcome: 'success',
          reason: 'Student enrolled in program/section',
        })
      }
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await academicService.updateEnrollment(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Enrollment not found' })
      if (req.user) {
        await auditService.log({
          actorId: req.user.userId,
          actorRole: req.user.role,
          actorName: req.user.name,
          action: 'ENROLLMENT_CHANGED',
          targetEntity: 'Enrollment',
          targetId: req.params.id,
          ipAddress: extractRequestIp(req),
          afterValue: req.body,
          outcome: 'success',
          reason: 'Enrollment updated',
        })
      }
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async transferSection(req: AuthenticatedRequest, res: Response) {
    try {
      const { newSection, section, reason } = req.body
      const target = newSection || section
      const data = await academicService.transferEnrollmentSection(req.params.id, target, reason || '')
      if (!data) return res.status(404).json({ success: false, message: 'Enrollment not found' })
      if (req.user) {
        await auditService.log({
          actorId: req.user.userId,
          actorRole: req.user.role,
          actorName: req.user.name,
          action: 'ENROLLMENT_CHANGED',
          targetEntity: 'Enrollment',
          targetId: req.params.id,
          ipAddress: extractRequestIp(req),
          afterValue: { newSection: target },
          outcome: 'success',
          reason: reason || `Transferred section to ${target}`,
        })
      }
      return res.json({ success: true, message: `Transferred student to section ${target}`, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const ok = await academicService.deleteEnrollment(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Enrollment not found' })
      return res.json({ success: true, message: 'Enrollment removed successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
