import { Request, Response } from 'express'
import { AuthenticatedRequest } from '../../middleware/auth.middleware'
import { sendControllerError } from '../../controllers/phase2.helpers'
import { systemConfigService } from './systemConfig.service'
import { systemHealthService } from './systemHealth.service'
import { backgroundJobsService } from './backgroundJobs.service'
import { backupService } from './backup.service'
import { extractRequestIp } from '../audit/audit.service'
import { getUniversityDirectory } from './universityDirectory'

export const adminOpsController = {
  async getPublicConfig(_req: Request, res: Response) {
    try {
      const data = await systemConfigService.getPublicConfig()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getUniversities(_req: Request, res: Response) {
    try {
      const data = await getUniversityDirectory()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getSystemConfig(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await systemConfigService.getConfig()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async updateSystemConfig(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await systemConfigService.updateConfig(req.body || {}, req.user!, extractRequestIp(req))
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getSystemHealth(req: AuthenticatedRequest, res: Response) {
    try {
      const persist = req.query.snapshot === 'true'
      const data = await systemHealthService.getLiveHealthSnapshot(persist)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async listJobs(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await backgroundJobsService.listJobs()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async runJobNow(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await backgroundJobsService.runJobNow(req.params.jobKey as any, req.user!)
      if (!out) return res.status(404).json({ success: false, message: 'Background job not found' })
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async updateJob(req: AuthenticatedRequest, res: Response) {
    try {
      const out = await backgroundJobsService.updateJobConfig(req.params.jobKey as any, req.body || {}, req.user!)
      if (!out) return res.status(404).json({ success: false, message: 'Background job not found' })
      return res.json({ success: true, data: out })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async listBackups(_req: AuthenticatedRequest, res: Response) {
    try {
      const [backups, storage] = await Promise.all([
        backupService.listBackups(),
        Promise.resolve(backupService.getStorageStats()),
      ])
      return res.json({ success: true, data: { backups, storage } })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async createBackup(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await backupService.createBackup(req.body || {}, req.user!, extractRequestIp(req))
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async verifyBackup(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await backupService.verifyBackup(req.params.id, req.user!)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async restoreBackup(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await backupService.restoreBackup(req.params.id, req.body || {}, req.user!, extractRequestIp(req))
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async consistencyCheck(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await backupService.runConsistencyCheck()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async archiveAcademicYear(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await backupService.archiveAcademicYear(
        req.params.yearId,
        req.body || {},
        req.user!,
        extractRequestIp(req)
      )
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async exportCleanData(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await backupService.exportCleanDataPackage(req.user!, extractRequestIp(req))
      const dateStamp = new Date().toISOString().slice(0, 10)
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Content-Disposition', `attachment; filename="unis_sanitized_data_export_${dateStamp}.json"`)
      return res.send(JSON.stringify(data, null, 2))
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
