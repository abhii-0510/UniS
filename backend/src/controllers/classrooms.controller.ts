import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { sendControllerError } from './phase2.helpers'

export const classroomsController = {
  async list(req: Request, res: Response) {
    try {
      const { status, roomType, building, search } = req.query as any
      const data = await academicService.listClassrooms({ status, roomType, building, search })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const data = await academicService.getClassroomById(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Classroom not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: Request, res: Response) {
    try {
      const data = await academicService.createClassroom(req.body)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: Request, res: Response) {
    try {
      const data = await academicService.updateClassroom(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Classroom not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const ok = await academicService.deleteClassroom(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Classroom not found' })
      return res.json({ success: true, message: 'Classroom deleted successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
