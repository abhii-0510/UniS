import { Response } from 'express'
import { AuthenticatedRequest } from '../../middleware/auth.middleware'
import { sendControllerError } from '../../controllers/phase2.helpers'
import { guardianService } from './guardian.service'
import { extractRequestIp } from '../audit/audit.service'

export const guardianController = {
  async listLinkedStudents(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.listLinkedStudents(req.user!)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async requestLink(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.requestLinkByExactStudentMatch(
        req.user!,
        req.body || {},
        extractRequestIp(req)
      )
      return res.status(201).json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getStudentAttendance(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.getLinkedStudentAttendance(
        req.user!,
        req.params.studentId,
        extractRequestIp(req)
      )
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getStudentTimetable(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.getLinkedStudentTimetable(
        req.user!,
        req.params.studentId,
        extractRequestIp(req)
      )
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async getAnnouncements(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.getGuardianAnnouncements(req.user!)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  // Student Consent Management
  async listStudentLinks(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.listStudentLinks(req.user!.userId)
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async studentConsentDecision(req: AuthenticatedRequest, res: Response) {
    try {
      const consent = req.body?.consent === 'revoked' ? 'revoked' : 'granted'
      const data = await guardianService.studentConsentDecision(
        req.params.id,
        req.user!.userId,
        consent,
        extractRequestIp(req)
      )
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  // Admin Guardian Management
  async adminOverview(_req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.adminOverview()
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async adminVerifyGuardian(req: AuthenticatedRequest, res: Response) {
    try {
      const status = req.body?.status === 'rejected' ? 'rejected' : 'verified'
      const data = await guardianService.adminVerifyGuardian(
        req.params.id,
        status,
        req.user!,
        extractRequestIp(req)
      )
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async adminAuthorizeLink(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.adminAuthorizeOrRevokeLink(
        req.params.id,
        'authorize',
        req.user!,
        req.body?.reason || '',
        extractRequestIp(req)
      )
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },

  async adminRevokeLink(req: AuthenticatedRequest, res: Response) {
    try {
      const data = await guardianService.adminAuthorizeOrRevokeLink(
        req.params.id,
        'revoke',
        req.user!,
        req.body?.reason || 'Revoked by administrator',
        extractRequestIp(req)
      )
      return res.json({ success: true, data })
    } catch (err) {
      return sendControllerError(res, err)
    }
  },
}
