import { Response } from 'express'
import { AuthenticatedRequest } from '../../middleware/auth.middleware'
import { sendControllerError } from '../../controllers/phase2.helpers'
import { reportingService } from './reporting.service'
import { reportExportService } from './reportExport.service'
import { extractRequestIp } from '../audit/audit.service'

function extractFilters(query: any) {
  return {
    academicYearId: query.academicYearId || undefined,
    semesterId: query.semesterId || undefined,
    departmentId: query.departmentId || undefined,
    programId: query.programId || undefined,
    section: query.section || undefined,
    subjectId: query.subjectId || undefined,
    facultyId: query.facultyId || undefined,
    studentId: query.studentId || undefined,
    from: query.from || undefined,
    to: query.to || undefined,
    status: query.status || undefined,
    search: query.search || undefined,
    sortBy: query.sortBy || undefined,
    sortOrder: query.sortOrder || undefined,
    page: query.page ? Number(query.page) : 1,
    limit: query.limit ? Number(query.limit) : 15,
  }
}

export const reportingController = {
  async getAttendance(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await reportingService.getAttendanceReport(req.user!, extractFilters(req.query))
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getStudentReport(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await reportingService.getStudentReportCard(req.params.studentId, req.user!)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getFacultyReport(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await reportingService.getAttendanceReport(req.user!, {
        ...extractFilters(req.query),
        facultyId: req.params.facultyId,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getDepartmentReport(req: AuthenticatedRequest, res: Response) {
    try {
      if (req.user!.role !== 'admin') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Department-wide reports are restricted to administrators.',
        })
      }
      const data = await reportingService.getAttendanceReport(req.user!, {
        ...extractFilters(req.query),
        departmentId: req.params.departmentId,
      })
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getUniversityReport(req: AuthenticatedRequest, res: Response) {
    try {
      if (req.user!.role !== 'admin') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: University-wide analytics reports are restricted to administrators.',
        })
      }
      const data = await reportingService.getAttendanceReport(req.user!, extractFilters(req.query))
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async exportReport(req: AuthenticatedRequest, res: Response) {
    try {
      const { scope = 'university', format = 'pdf', filters = {}, title, studentId } = req.body || {}
      const report = await reportingService.generateAndPersistReport(
        req.user!,
        { scope, format, filters, title, studentId },
        extractRequestIp(req)
      )
      return res.status(201).json({ success: true, data: report })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async listHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await reportingService.listHistory(req.user!)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getReport(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await reportingService.getReportById(req.params.id, req.user!)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async downloadReport(req: AuthenticatedRequest, res: Response) {
    try {
      const format = (req.query.format as any) || 'pdf'
      const allowed = ['pdf', 'xlsx', 'csv', 'html', 'json']
      if (!allowed.includes(format)) {
        return res.status(400).json({ success: false, message: `Unsupported format: ${format}` })
      }
      const out = await reportExportService.renderReportOutput(req.params.id, format, req.user!)
      res.setHeader('Content-Type', out.mimeType)
      res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`)
      return res.send(out.buffer)
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async listConfigs(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await reportingService.listConfigs(req.user!)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async createConfig(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await reportingService.createConfig(req.user!, req.body)
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async deleteConfig(req: AuthenticatedRequest, res: Response) {
    try {
      await reportingService.deleteConfig(req.params.id, req.user!)
      return res.json({ success: true, message: 'Report configuration deleted' })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
