import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { sendControllerError } from './phase2.helpers'

export const semestersController = {
  async list(req: Request, res: Response) {
    try {
      const { academicYear, program, status } = req.query as any
      const data = await academicService.listSemesters({ academicYear, program, status })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const data = await academicService.getSemesterById(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Semester not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: Request, res: Response) {
    try {
      const data = await academicService.createSemester(req.body)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: Request, res: Response) {
    try {
      const data = await academicService.updateSemester(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Semester not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const ok = await academicService.deleteSemester(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Semester not found' })
      return res.json({ success: true, message: 'Semester deleted successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
