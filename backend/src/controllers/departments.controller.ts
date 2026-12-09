import { Request, Response } from 'express'
import { academicService } from '../services/academicService'
import { sendControllerError } from './phase2.helpers'

export const departmentsController = {
  async list(req: Request, res: Response) {
    try {
      const { search, status } = req.query as any
      const data = await academicService.listDepartments({ search, status })
      return res.json({ success: true, data, departments: data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getOne(req: Request, res: Response) {
    try {
      const data = await academicService.getDepartmentById(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Department not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async create(req: Request, res: Response) {
    try {
      const data = await academicService.createDepartment(req.body)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async update(req: Request, res: Response) {
    try {
      const data = await academicService.updateDepartment(req.params.id, req.body)
      if (!data) return res.status(404).json({ success: false, message: 'Department not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async toggleStatus(req: Request, res: Response) {
    try {
      const data = await academicService.toggleDepartmentStatus(req.params.id)
      if (!data) return res.status(404).json({ success: false, message: 'Department not found' })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async remove(req: Request, res: Response) {
    try {
      const ok = await academicService.deleteDepartment(req.params.id)
      if (!ok) return res.status(404).json({ success: false, message: 'Department not found' })
      return res.json({ success: true, message: 'Department deleted successfully' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
