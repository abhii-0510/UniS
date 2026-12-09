import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { sendControllerError } from './phase2.helpers'

export const programsController = {
  async list(req: Request, res: Response) {
    try {
      const { department, status, degreeType, search } = req.query as any
      const data = await academicService.listPrograms({ department, status, degreeType, search })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const data = await academicService.getProgramById(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Program not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: Request, res: Response) {
    try {
      const data = await academicService.createProgram(req.body)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: Request, res: Response) {
    try {
      const data = await academicService.updateProgram(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Program not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const ok = await academicService.deleteProgram(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Program not found' })
      return res.json({ success: true, message: 'Program deleted successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
