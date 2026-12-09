import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { AuthenticatedRequest } from '../middleware/auth.middleware'
import { sendControllerError } from './phase2.helpers'
import { auditService, extractRequestIp } from '../modules/audit/audit.service'

export const subjectsController = {
  async list(req: Request, res: Response) {
    try {
      const { department, program, semester, subjectType, assignedFaculty, status, search } = req.query as any
      const data = await academicService.listSubjects({
        department,
        program,
        semester,
        subjectType,
        assignedFaculty,
        status,
        search,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getMy(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' })
      const data = await academicService.listSubjects({ assignedFaculty: req.user.userId })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const data = await academicService.getSubjectById(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Subject not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: Request, res: Response) {
    try {
      const data = await academicService.createSubject(req.body)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: Request, res: Response) {
    try {
      const data = await academicService.updateSubject(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Subject not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async assignFaculty(req: AuthenticatedRequest, res: Response) {
    try {
      const { facultyId } = req.body
      const beforeSub = await academicService.getSubjectById(req.params.id)
      const data = await academicService.assignSubjectFaculty(req.params.id, facultyId || null)
      if (!data) return res.status(404).json({ success: false, message: 'Subject not found' })
      if (req.user) {
        await auditService.log({
          actorId: req.user.userId,
          actorRole: req.user.role,
          actorName: req.user.name,
          action: 'FACULTY_CHANGED',
          targetEntity: 'Subject',
          targetId: req.params.id,
          ipAddress: extractRequestIp(req),
          beforeValue: { assignedFaculty: beforeSub?.assignedFaculty || null },
          afterValue: { assignedFaculty: facultyId || null },
          outcome: 'success',
          reason: `Updated faculty assignment for subject ${data.code || req.params.id}`,
        })
      }
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const ok = await academicService.deleteSubject(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Subject not found' })
      return res.json({ success: true, message: 'Subject deleted successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
