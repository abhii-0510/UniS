import { Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { userService } from '../services/userService'
import { AuthenticatedRequest } from '../middleware/auth.middleware'
import { auditService, extractRequestIp } from '../modules/audit/audit.service'

const BCRYPT_ROUNDS = Math.min(12, Math.max(8, parseInt(process.env.BCRYPT_ROUNDS || '10', 10)))

export const usersController = {
  async listUsers(req: Request, res: Response) {
    try {
      const { search, role, department, status, page, limit } = req.query
      const result = await userService.listUsers({
        search: search as string,
        role: role as string,
        department: department as string,
        status: status as string,
        page: page ? parseInt(page as string, 10) : 1,
        limit: limit ? parseInt(limit as string, 10) : 10,
      })
      return res.json({ success: true, ...result })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },

  async getUserById(req: AuthenticatedRequest, res: Response) {
    try {
      // Security hardening: prevent horizontal IDOR — only admins or the user themselves can read user profile
      if (!req.user || (req.user.role !== 'admin' && req.user.userId !== req.params.id)) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You are not authorized to inspect another user profile.',
        })
      }
      const user = await userService.findById(req.params.id)
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' })
      }
      const sanitized = { ...user }
      delete sanitized.passwordHash
      return res.json({ success: true, user: sanitized })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },

  async createUser(req: Request, res: Response) {
    try {
      const { name, erpId, email, password = 'Password@123', role, department, semester, phone, status } =
        req.body

      if (!name || !erpId || !email || !role) {
        return res.status(400).json({
          success: false,
          message: 'Name, ERP ID, Email and Role are required.',
        })
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS)
      const created = await userService.createUser({
        name,
        erpId,
        email,
        passwordHash,
        role,
        department,
        semester: Number(semester) || 1,
        phone,
        status: status || 'active',
      })

      const authReq = req as AuthenticatedRequest
      if (authReq.user) {
        await auditService.log({
          actorId: authReq.user.userId,
          actorRole: authReq.user.role,
          actorName: authReq.user.name,
          action: role === 'faculty' ? 'FACULTY_CHANGED' : 'USER_CREATED',
          targetEntity: 'User',
          targetId: created._id?.toString() || created.id,
          ipAddress: extractRequestIp(req),
          afterValue: { name: created.name, role: created.role, erpId: created.erpId, department: created.department },
          outcome: 'success',
          reason: `Created ${role} user ${created.erpId}`,
        })
      }

      return res.status(201).json({
        success: true,
        message: 'User created successfully',
        user: created,
      })
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message })
    }
  },

  async updateUser(req: Request, res: Response) {
    try {
      const { id } = req.params
      const { name, department, semester, phone, role, status } = req.body

      const beforeUser = await userService.findById(id)
      const updated = await userService.updateUser(id, {
        name,
        department,
        semester: semester ? Number(semester) : undefined,
        phone,
        role,
        status,
      })

      if (!updated) {
        return res.status(404).json({ success: false, message: 'User not found' })
      }

      const authReq = req as AuthenticatedRequest
      if (authReq.user) {
        await auditService.log({
          actorId: authReq.user.userId,
          actorRole: authReq.user.role,
          actorName: authReq.user.name,
          action: updated.role === 'faculty' || beforeUser?.role === 'faculty' ? 'FACULTY_CHANGED' : 'USER_UPDATED',
          targetEntity: 'User',
          targetId: id,
          ipAddress: extractRequestIp(req),
          beforeValue: beforeUser ? { name: beforeUser.name, role: beforeUser.role, department: beforeUser.department, status: beforeUser.status } : null,
          afterValue: { name: updated.name, role: updated.role, department: updated.department, status: updated.status },
          outcome: 'success',
          reason: 'Administrative user profile update',
        })
      }

      return res.json({ success: true, message: 'User updated successfully', user: updated })
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message })
    }
  },

  async toggleStatus(req: Request, res: Response) {
    try {
      const { id } = req.params
      const updated = await userService.toggleStatus(id)
      if (!updated) {
        return res.status(404).json({ success: false, message: 'User not found' })
      }
      return res.json({
        success: true,
        message: `User status changed to ${updated.status}`,
        user: updated,
      })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },

  async deleteUser(req: Request, res: Response) {
    try {
      const { id } = req.params
      const success = await userService.deleteUser(id)
      if (!success) {
        return res.status(404).json({ success: false, message: 'User not found or already deleted' })
      }
      return res.json({ success: true, message: 'User deleted successfully' })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },

  async updateProfile(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' })
      const { name, phone, department } = req.body
      const updated = await userService.updateUser(req.user.userId, { name, phone, department })
      return res.json({ success: true, message: 'Profile updated successfully', user: updated })
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message })
    }
  },

  async changePassword(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' })
      const { currentPassword, newPassword } = req.body

      if (!currentPassword || !newPassword) {
        return res.status(400).json({
          success: false,
          message: 'Both current password and new password are required.',
        })
      }

      const user = await userService.findById(req.user.userId)
      if (!user) return res.status(404).json({ success: false, message: 'User not found' })

      const isMatch = await bcrypt.compare(currentPassword, user.passwordHash)
      if (!isMatch) {
        return res.status(400).json({ success: false, message: 'Current password does not match.' })
      }

      if (newPassword.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'New password must be at least 6 characters.',
        })
      }

      const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
      await userService.updateUser(req.user.userId, { passwordHash } as any)

      await auditService.log({
        actorId: req.user.userId,
        actorRole: req.user.role,
        actorName: req.user.name,
        action: 'PASSWORD_CHANGED',
        targetEntity: 'User',
        targetId: req.user.userId,
        ipAddress: extractRequestIp(req),
        outcome: 'success',
        reason: 'Authenticated user updated password',
      })

      return res.json({ success: true, message: 'Password changed successfully.' })
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message })
    }
  },
}
