import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { sendControllerError } from './phase2.helpers'

export const academicYearsController = {
  async list(_req: Request, res: Response) {
    try {
      const data = await academicService.listAcademicYears()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const data = await academicService.getAcademicYearById(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Academic year not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: Request, res: Response) {
    try {
      const data = await academicService.createAcademicYear(req.body)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: Request, res: Response) {
    try {
      const data = await academicService.updateAcademicYear(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Academic year not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async activate(req: Request, res: Response) {
    try {
      const data = await academicService.activateAcademicYear(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Academic year not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const ok = await academicService.deleteAcademicYear(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Academic year not found' })
      return res.json({ success: true, message: 'Academic year deleted successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
