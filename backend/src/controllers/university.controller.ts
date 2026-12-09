import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { AuthenticatedRequest } from '../middleware/auth.middleware'
import { sendControllerError } from './phase2.helpers'

export const universityController = {
  async getOverview(_req: Request, res: Response) {
    try {
      const data = await academicService.getUniversityOverview()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async listFaculty(req: Request, res: Response) {
    try {
      const { department } = req.query as any
      const data = await academicService.listFacultyDirectory(department || '')
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getMyWorkload(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' })
      const data = await academicService.getFacultyDetail(req.user.userId)
      if (!data) return res.status(404).json({ success: false, message: 'Faculty profile not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getFacultyDetail(req: Request, res: Response) {
    try {
      const data = await academicService.getFacultyDetail(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Faculty member not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
