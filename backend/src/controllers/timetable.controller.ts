import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { AuthenticatedRequest } from '../middleware/auth.middleware'
import { sendControllerError } from './phase2.helpers'
import { auditService, extractRequestIp } from '../modules/audit/audit.service'

export const timetableController = {
  async list(req: Request, res: Response) {
    try {
      const { academicYear, program, semester, section, subject, faculty, classroom, weekday, status } = req.query as any
      const data = await academicService.listTimetable({
        academicYear,
        program,
        semester,
        section,
        subject,
        faculty,
        classroom,
        weekday,
        status,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getMy(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' })
      const data = await academicService.getMyTimetable(req.user.userId, req.user.role)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async scanConflicts(_req: Request, res: Response) {
    try {
      const result = await academicService.scanAllConflicts()
      return res.json({ success: true, data: result })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async checkConflicts(req: Request, res: Response) {
    try {
      const result = await academicService.checkTimetableConflicts(req.body)
      return res.json({ success: true, data: result })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await academicService.createTimetableEntry(req.body)
      if (req.user) {
        await auditService.log({
          actorId: req.user.userId,
          actorRole: req.user.role,
          actorName: req.user.name,
          action: 'TIMETABLE_MODIFIED',
          targetEntity: 'TimetableEntry',
          targetId: data._id?.toString() || data.id,
          ipAddress: extractRequestIp(req),
          afterValue: { weekday: req.body.weekday, startTime: req.body.startTime, section: req.body.section },
          outcome: 'success',
          reason: 'Timetable slot created',
        })
      }
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await academicService.updateTimetableEntry(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Timetable entry not found' })
      if (req.user) {
        await auditService.log({
          actorId: req.user.userId,
          actorRole: req.user.role,
          actorName: req.user.name,
          action: 'TIMETABLE_MODIFIED',
          targetEntity: 'TimetableEntry',
          targetId: req.params.id,
          ipAddress: extractRequestIp(req),
          afterValue: req.body,
          outcome: 'success',
          reason: 'Timetable slot updated',
        })
      }
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: AuthenticatedRequest, res: Response) {
    try {
      const ok = await academicService.deleteTimetableEntry(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Timetable entry not found' })
      if (req.user) {
        await auditService.log({
          actorId: req.user.userId,
          actorRole: req.user.role,
          actorName: req.user.name,
          action: 'TIMETABLE_MODIFIED',
          targetEntity: 'TimetableEntry',
          targetId: req.params.id,
          ipAddress: extractRequestIp(req),
          outcome: 'success',
          reason: 'Timetable slot removed',
        })
      }
      return res.json({ success: true, message: 'Timetable entry deleted successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
